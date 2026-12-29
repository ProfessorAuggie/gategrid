-- Run as the project database owner. All fixtures are rolled back.
begin;
do $$
declare
  pending_ticket uuid;
  owner_id uuid := gen_random_uuid();
  student_id uuid := gen_random_uuid();
  owner_session uuid := gen_random_uuid();
  student_session uuid := gen_random_uuid();
  report jsonb;
begin
  insert into auth.users (id, email, email_confirmed_at, created_at, is_anonymous)
    values (owner_id, owner_id::text || '@example.test', now(), now(), false),
           (student_id, student_id::text || '@example.test', now(), now(), false);
  insert into auth.sessions (id, user_id, created_at) values
    (owner_session, owner_id, now()), (student_session, student_id, now());
  insert into gategrid_private.admins(user_id) values (owner_id);
  insert into public.gategrid_progress(user_id, progress) values
    (student_id, '{"schema":1,"active":"revision","saved":{},"study":{}}');

  set local role anon;
  if has_function_privilege(current_user,'public.gategrid_admin_insights(uuid)','execute') then
    raise exception 'Anonymous access';
  end if;
  reset role;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',student_id,'session_id',student_session)::text,true);
  set local role authenticated;
  if has_table_privilege(current_user,'gategrid_private.study_history','select') then
    raise exception 'Direct history access';
  end if;
  begin
    perform public.gategrid_admin_insights();
    raise exception 'Student could view admin insights';
  exception when insufficient_privilege then null;
  end;
  insert into public.gategrid_profiles(user_id,full_name,onboarded,region,degree,stage,coverage,mock_marks,
      study_days,weak_subjects,strong_subjects,study_hours,start_time)
    values(student_id,'Example Student',true,'Goa','B.Tech','Intermediate',45,0,
      '{1,2,3,4,5,6}','{0,4}','{1,3}',4.5,'08:30');
  begin
    update public.gategrid_profiles set strong_subjects='{4}' where user_id=student_id;
    raise exception 'A subject cannot have two ratings';
  exception when check_violation then null;
  end;
  reset role;
  if (select count(*) from gategrid_private.study_history where user_id=student_id)<>2 or
     not exists(select 1 from gategrid_private.study_history where user_id=student_id and metric='mock' and amount=0)
     then raise exception 'Initial update or zero score missing'; end if;
  set local role authenticated;
  update public.gategrid_profiles set mock_marks=59.75 where user_id=student_id;
  update public.gategrid_profiles set degree='BCA' where user_id=student_id;
  reset role;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'session_id',owner_session)::text,true);
  set local role authenticated;
  report := public.gategrid_admin_insights(student_id);
  if report #>> '{student,degree}' is distinct from 'BCA'
     or jsonb_array_length(report->'series') is distinct from 2
     or not (report->'series' @> '[{"metric":"mock","value":59.75}]'::jsonb)
     then raise exception 'Unexpected individual report'; end if;
  report := public.gategrid_admin_insights();
  if report ? 'student' or not (report #> '{groups,weak}' @> '[{"label":"4"}]'::jsonb)
     or (report->>'mockCount')::int < 1 then raise exception 'Unexpected aggregate report'; end if;
  reset role;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',student_id,'session_id',student_session)::text,true);
  set local role authenticated;
  update public.gategrid_profiles set mock_marks=null where user_id=student_id;
  reset role;
  if exists(select 1 from gategrid_private.study_history where user_id=student_id and metric='mock')
    or not exists(select 1 from gategrid_private.study_history where user_id=student_id and metric='coverage')
    then raise exception 'Unexpected history after clearing marks'; end if;
  set local role authenticated;
  perform public.gategrid_request_deletion(student_id::text || '@example.test');
  reset role;
  update gategrid_private.deletion_requests set requested_at=now()-interval '720 hours' where user_id=student_id;
  select ticket into strict pending_ticket from gategrid_private.deletion_requests where user_id=student_id;
  perform gategrid_private.purge_due(pending_ticket);
  if exists(select 1 from gategrid_private.study_history where user_id=student_id)
    then raise exception 'History survived account deletion'; end if;
end;
$$;
select 'Onboarding and insights checks passed' as result;
rollback;

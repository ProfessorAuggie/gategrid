-- Run as the project database owner. All fixtures are rolled back.
begin;
do $$
declare
  owner_id uuid := gen_random_uuid();
  student_id uuid := gen_random_uuid();
  owner_session uuid := gen_random_uuid();
  student_session uuid := gen_random_uuid();
  report jsonb;
  deadline timestamptz;
  request_id uuid;
  another_session uuid := gen_random_uuid();
  expected_email text := student_id::text || '@example.test';
begin
  insert into auth.users (id, email, email_confirmed_at, created_at, is_anonymous)
    values (owner_id, owner_id::text || '@example.test', now(), now(), false),
           (student_id, student_id::text || '@example.test', now(), now(), false);
  insert into auth.sessions (id, user_id, created_at) values
    (owner_session, owner_id, now()), (student_session, student_id, now());
  insert into gategrid_private.admins(user_id) values (owner_id);
  insert into public.gategrid_progress(user_id, progress) values
    (student_id, '{"schema":1,"active":"revision","saved":{},"study":{}}');

  insert into auth.sessions (id,user_id,created_at) values(another_session,student_id,now());
  insert into public.gategrid_profiles(user_id,full_name,mock_marks) values(student_id,'Example Student',50);
  set local role anon;
  if has_function_privilege(current_user,'public.gategrid_request_deletion(text)','execute')
    or has_function_privilege(current_user,'public.gategrid_admin_deletions(text,integer)','execute')
    or has_function_privilege(current_user,'public.gategrid_admin_delete_now(uuid,text)','execute')
    then raise exception 'Anonymous access'; end if;
  reset role;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',student_id,'session_id',student_session)::text,true);
  set local role authenticated;
  if has_table_privilege(current_user,'gategrid_private.deletion_requests','select')
    or has_function_privilege(current_user,'gategrid_private.complete_deletion(uuid,text,boolean)','execute')
    or has_function_privilege(current_user,'gategrid_private.purge_due(uuid)','execute')
    then raise exception 'Direct access'; end if;
  begin
    perform public.gategrid_admin_deletions();
    raise exception 'Student saw deletion report';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.gategrid_admin_delete_now(gen_random_uuid(),expected_email);
    raise exception 'Student could delete early';
  exception when insufficient_privilege then null;
  end;
  if not gategrid_private.can_study() then raise exception 'Active access denied'; end if;
  deadline:=public.gategrid_request_deletion(upper(expected_email));
  if deadline is distinct from now()+interval '720 hours' then raise exception 'Wrong deadline'; end if;
  if gategrid_private.can_study() or exists(select from public.gategrid_profiles where user_id=student_id)
    or exists(select from public.gategrid_progress where user_id=student_id)
    then raise exception 'Revoked token still works'; end if;
  update public.gategrid_progress set progress='{}' where user_id=student_id;
  if found then raise exception 'Revoked token updated progress'; end if;
  reset role;
  select ticket into strict request_id from gategrid_private.deletion_requests where user_id=student_id;
  if exists (select from auth.sessions where user_id=student_id)
    or not exists (select from auth.users where id=student_id and banned_until>deadline)
    or not exists (select from gategrid_private.study_history where user_id=student_id)
    then raise exception 'Request state invalid'; end if;
  if gategrid_private.purge_due(request_id)<>0 then raise exception 'Premature deletion'; end if;

  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'session_id',owner_session)::text,true);
  set local role authenticated;
  report:=public.gategrid_admin_deletions(expected_email);
  if report->>'matched' is distinct from '1' or report#>>'{requests,0,ticket}' is distinct from request_id::text
    or (report#>'{requests,0}') ? 'progress' then raise exception 'Unexpected pending entry'; end if;
  if public.gategrid_admin_report(p_user=>student_id) is not null
    or public.gategrid_admin_report(expected_email)->>'matched' is distinct from '0'
    or public.gategrid_admin_insights(student_id) ? 'student'
    or public.gategrid_admin_insights(student_id)->'series' is distinct from '[]'::jsonb
    then raise exception 'Queued records visible in normal reports'; end if;
  if public.gategrid_admin_delete_now(owner_id,owner_id::text||'@example.test')
    or public.gategrid_admin_delete_now(request_id,'wrong@example.test')
    then raise exception 'Active account or incorrect confirmation'; end if;
  if public.gategrid_admin_delete_now(request_id,expected_email) is distinct from true
    then raise exception 'Admin purge failed'; end if;
  if public.gategrid_admin_delete_now(request_id,expected_email)
    then raise exception 'Ticket reuse'; end if;
  report:=public.gategrid_admin_deletions(expected_email);
  if report->>'matched' is distinct from '0' or report::text like '%'||expected_email||'%'
    or (report#>>'{history,0,manual}')::int<1 then raise exception 'Completed request still identified'; end if;
  reset role;
  if exists(select from auth.users where id=student_id) or exists(select from public.gategrid_progress where user_id=student_id)
    or exists(select from public.gategrid_profiles where user_id=student_id)
    or exists(select from gategrid_private.study_history where user_id=student_id)
    then raise exception 'Incomplete purge'; end if;

  -- Queue the synthetic admin separately and simulate the expiry boundary.
  set local role authenticated;
  perform public.gategrid_request_deletion(owner_id::text||'@example.test');
  if public.gategrid_admin_status() then raise exception 'Admin access survived'; end if;
  reset role;
  update gategrid_private.deletion_requests set requested_at=now()-interval '720 hours'+interval '1 second'
    where user_id=owner_id returning ticket into strict request_id;
  if gategrid_private.purge_due(request_id)<>0 then raise exception 'Too early'; end if;
  update gategrid_private.deletion_requests set requested_at=now()-interval '720 hours' where user_id=owner_id;
  if gategrid_private.purge_due(request_id)<>1 then raise exception 'Expiry purge failed'; end if;
  if exists(select from auth.users where id=owner_id) or exists(select from gategrid_private.deletion_requests where ticket=request_id)
    then raise exception 'Expired account survived'; end if;
end;
$$;
select 'Deletion checks passed' as result;
rollback;

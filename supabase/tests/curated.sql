-- Run as the project database owner. All fixtures are rolled back.
begin;
do $$
declare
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

  insert into gategrid_private.curated_plan(schedule)
    values('{"courses":[],"blocks":[],"rounds":[]}') on conflict do nothing;
  set local role anon;
  if has_function_privilege(current_user,'public.gategrid_curated_plan()','execute')
    or has_function_privilege(current_user,'public.gategrid_admin_curated_access(uuid,boolean)','execute')
    then raise exception 'Guest access'; end if;
  reset role;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',student_id,'session_id',student_session,
      'user_metadata',jsonb_build_object('paid',true,'admin',true))::text,true);
  set local role authenticated;
  if has_table_privilege(current_user,'gategrid_private.curated_plan','select')
    or has_table_privilege(current_user,'gategrid_private.curated_access','insert')
    or public.gategrid_curated_plan() is not null then raise exception 'Unapproved access'; end if;
  begin
    perform public.gategrid_admin_curated_access(student_id,true);
    raise exception 'Self approval';
  exception when insufficient_privilege then null;
  end;
  reset role;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'session_id',owner_session)::text,true);
  set local role authenticated;
  if public.gategrid_curated_plan() is null then raise exception 'Admin missing access'; end if;
  if public.gategrid_admin_curated_access(student_id)->>'grantedAt' is not null then
    raise exception 'Default should be locked'; end if;
  report:=public.gategrid_admin_curated_access(student_id,true);
  if report->>'grantedAt' is null then raise exception 'Failed grant'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',student_id,'session_id',student_session)::text,true);
  if public.gategrid_curated_plan() is null then raise exception 'Paid access missing'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',student_id,'session_id',owner_session)::text,true);
  if public.gategrid_curated_plan() is not null then raise exception 'Mismatched session'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'session_id',owner_session)::text,true);
  perform public.gategrid_admin_curated_access(student_id,false);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',student_id,'session_id',student_session)::text,true);
  if public.gategrid_curated_plan() is not null then raise exception 'Failed revocation'; end if;
  reset role;
end;
$$;
select 'Curated access checks passed' as result;
rollback;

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

  set local role anon;
  if has_function_privilege(current_user, 'public.gategrid_admin_report(text,integer,uuid)', 'execute')
     or has_function_privilege(current_user, 'public.gategrid_admin_status()', 'execute') then
    raise exception 'Guests should not have access';
  end if;
  reset role;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',student_id,
    'session_id',student_session,'user_metadata',jsonb_build_object('admin',true))::text,true);
  set local role authenticated;
  if public.gategrid_admin_status() or has_table_privilege(current_user, 'gategrid_private.admins', 'insert') then
    raise exception 'A student has admin privileges';
  end if;
  begin
    perform public.gategrid_admin_report();
    raise exception 'A student could read the directory';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.gategrid_admin_report(p_user => owner_id);
    raise exception 'A student could read a private report';
  exception when insufficient_privilege then null;
  end;
  reset role;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',owner_id,
    'session_id',owner_session)::text,true);
  set local role authenticated;
  if not public.gategrid_admin_status() then raise exception 'Admin was denied'; end if;
  report := public.gategrid_admin_report(student_id::text);
  if report ->> 'matched' is distinct from '1' or report #>> '{users,0,plan}' is distinct from 'revision'
     or (report #> '{users,0}') ? 'progress' then raise exception 'Unexpected directory'; end if;
  if jsonb_array_length(public.gategrid_admin_report(student_id::text,1) -> 'users') <> 0 then
    raise exception 'Unexpected page';
  end if;
  report := public.gategrid_admin_report(p_user => student_id);
  if report #>> '{progress,active}' is distinct from 'revision' or report ? 'encrypted_password' then
    raise exception 'Unexpected detail report';
  end if;
  if exists (select 1 from public.gategrid_progress where user_id = student_id) then
    raise exception 'Admin has direct access to another student';
  end if;
  update public.gategrid_progress set progress = '{}' where user_id = student_id;
  if found then raise exception 'Admin could edit another student'; end if;
  reset role;
  delete from gategrid_private.admins where user_id = owner_id;
  set local role authenticated;
  if public.gategrid_admin_status() then raise exception 'Revocation failed'; end if;
  reset role;
  insert into gategrid_private.admins(user_id) values (owner_id);
  delete from auth.sessions where id = owner_session;
  set local role authenticated;
  if public.gategrid_admin_status() then raise exception 'Signed out session accepted'; end if;
  reset role;
end;
$$;
select 'Access checks passed' as result;
rollback;

-- Run only as the database owner. Tests use unique synthetic users and roll back.
begin;
do $$
declare
  pending_ticket uuid;
  student uuid := gen_random_uuid();
  other_student uuid := gen_random_uuid();
  active_session uuid := gen_random_uuid();
  other_session uuid := gen_random_uuid();
  address text := student::text || '@example.test';
  test_name text := 'Example ' || left(student::text, 14);
  report jsonb;
begin
  insert into auth.users(id,email,email_confirmed_at,created_at,is_anonymous)
    values (student,address,now(),now(),false),
           (other_student,other_student::text || '@example.test',now(),now(),false);
  insert into auth.sessions(id,user_id,created_at) values
    (active_session,student,now()),(other_session,other_student,now());
  insert into public.gategrid_progress(user_id) values(student),(other_student);
  insert into gategrid_private.admins(user_id) values(other_student);
  insert into public.gategrid_profiles(user_id,full_name) values(other_student,'Other student');

  set local role anon;
  if has_function_privilege(current_user,'public.gategrid_request_deletion(text)','execute')
    or has_table_privilege(current_user,'public.gategrid_profiles','select') then
    raise exception 'Guest access must be denied';
  end if;
  reset role;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',student,'session_id',active_session)::text,true);
  set local role authenticated;
  insert into public.gategrid_profiles(user_id,full_name) values(student,test_name);
  insert into public.gategrid_profiles(user_id,full_name,college,target_year)
    values(student,test_name,'Test University',2028)
    on conflict (user_id) do update set user_id=excluded.user_id,
      full_name=excluded.full_name,college=excluded.college,target_year=excluded.target_year;
  if (select count(*) from public.gategrid_profiles) <> 1 then raise exception 'Profile visibility'; end if;
  update public.gategrid_profiles set full_name='Changed' where user_id=other_student;
  if found then raise exception 'Cross-account update'; end if;
  begin
    update public.gategrid_profiles set full_name='   ' where user_id=student;
    raise exception 'Blank name accepted';
  exception when check_violation then null;
  end;
  begin
    perform public.gategrid_request_deletion(other_student::text || '@example.test');
    raise exception 'Wrong confirmation accepted';
  exception when insufficient_privilege then null;
  end;
  reset role;

  perform set_config('request.jwt.claims',jsonb_build_object('sub',other_student,'session_id',other_session)::text,true);
  set local role authenticated;
  report := public.gategrid_admin_report(upper(test_name));
  if report #>> '{users,0,name}' is distinct from test_name or (report #> '{users,0}') ? 'college'
     then raise exception 'Unexpected profile search'; end if;
  report := public.gategrid_admin_report(p_user=>student);
  if report->>'college' is distinct from 'Test University' or report->>'year' is distinct from '2028'
     then raise exception 'Unexpected profile report'; end if;
  reset role;

  perform set_config('request.jwt.claims',jsonb_build_object('sub',student,'session_id',other_session)::text,true);
  set local role authenticated;
  begin
    perform public.gategrid_request_deletion(address);
    raise exception 'Session did not match';
  exception when sqlstate 'GG401' then null;
  end;
  reset role;
  update auth.sessions set created_at=now()-interval '1 hour' where id=active_session;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',student,'session_id',active_session)::text,true);
  set local role authenticated;
  begin
    perform public.gategrid_request_deletion(address);
    raise exception 'Old session accepted';
  exception when sqlstate 'GG401' then null;
  end;
  reset role;
  update auth.sessions set created_at=now() where id=active_session;
  insert into gategrid_private.admins(user_id) values(student);
  set local role authenticated;
  if public.gategrid_request_deletion(upper(address)) is distinct from now()+interval '720 hours'
    then raise exception 'Request failed'; end if;
  reset role;
  if exists(select from gategrid_private.admins where user_id=student)
    then raise exception 'Admin access survived request'; end if;
  update gategrid_private.deletion_requests set requested_at=now()-interval '720 hours' where user_id=student;
  select ticket into strict pending_ticket from gategrid_private.deletion_requests where user_id=student;
  perform gategrid_private.purge_due(pending_ticket);
  if exists(select 1 from auth.users where id=student)
     or exists(select 1 from auth.sessions where user_id=student)
     or exists(select 1 from public.gategrid_profiles where user_id=student)
     or exists(select 1 from public.gategrid_progress where user_id=student)
     or exists(select 1 from gategrid_private.admins where user_id=student)
     or not exists(select 1 from public.gategrid_profiles where user_id=other_student and full_name='Other student')
     or not exists(select 1 from public.gategrid_progress where user_id=other_student)
     then raise exception 'Unexpected deletion scope'; end if;
end;
$$;
select 'Profile and account checks passed' as result;
rollback;

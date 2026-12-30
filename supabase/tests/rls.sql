-- Run the whole file as the project database owner. Only synthetic users are
-- involved. Switch to the browser roles for all application queries.
begin;
do $$
declare
  student uuid := gen_random_uuid();
  other_student uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  active_session uuid := gen_random_uuid();
  expired_session uuid := gen_random_uuid();
  wrong_session uuid := gen_random_uuid();
  sid uuid;
  account uuid;
  saved_timetable jsonb := jsonb_build_object(
    'schema',1, 'study','{}'::jsonb, 'active','intensive',
    'saved',jsonb_build_object('intensive',jsonb_build_object(
      'plan','intensive','version',2,'mode','start','start','2028-01-01',
      'week','[1,3,5]'::jsonb,'time','07:00','hours',4,'checked','{"0-learn":true}'::jsonb)));
  original_revision uuid;
  new_revision uuid;
  tab record;
begin
  -- Include future GateGrid tables, even if no application test uses them yet.
  for tab in
    select c.oid, c.oid::regclass as name, c.relrowsecurity as rls, n.nspname as schema_name
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where c.relkind in ('r','p') and (n.nspname='gategrid_private' or
      (n.nspname='public' and starts_with(c.relname,'gategrid_')))
  loop
    if not tab.rls then raise exception 'RLS disabled on %',tab.name; end if;
    if has_any_column_privilege('anon',tab.oid,'INSERT,UPDATE,REFERENCES')
      or has_table_privilege('anon',tab.oid,'DELETE,TRUNCATE,TRIGGER')
      then raise exception 'Guest write privileges on %',tab.name; end if;
    if tab.oid='public.gategrid_free_templates'::regclass then
      if not has_column_privilege('anon',tab.oid,'plan','SELECT')
        or not has_column_privilege('anon',tab.oid,'schedule','SELECT')
        or exists(select from pg_attribute a where a.attrelid=tab.oid and a.attnum>0
          and not a.attisdropped and a.attname not in ('plan','schedule')
          and has_column_privilege('anon',tab.oid,a.attnum,'SELECT'))
        then raise exception 'Unexpected free template grants'; end if;
    elsif has_any_column_privilege('anon',tab.oid,'SELECT') then
      raise exception 'Guest read privileges on %',tab.name;
    end if;
    if has_table_privilege('authenticated',tab.oid,'DELETE,TRUNCATE,TRIGGER')
      or (tab.schema_name='gategrid_private' and
          has_any_column_privilege('authenticated',tab.oid,'SELECT,INSERT,UPDATE,REFERENCES'))
      then raise exception 'Unexpected direct access on %',tab.name; end if;
  end loop;

  -- Table policies do not cover function calls. Check guest rights separately.
  set local role anon;
  if exists (
    select from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where (n.nspname='gategrid_private' or
      (n.nspname='public' and starts_with(p.proname,'gategrid_')))
      and has_function_privilege(current_user,p.oid,'EXECUTE')
  ) then raise exception 'Guest can execute a GateGrid function'; end if;
  reset role;

  foreach account in array array[student,other_student,admin_id] loop
    insert into auth.users(id,email,email_confirmed_at,created_at,is_anonymous)
      values(account,account::text||'@example.test',now(),now(),false);
  end loop;
  insert into auth.sessions(id,user_id,created_at,not_after) values
    (active_session,student,now(),null),
    (expired_session,student,now()-interval '1 day',now()-interval '1 hour'),
    (wrong_session,other_student,now(),null),
    (admin_id,admin_id,now(),null);
  insert into gategrid_private.admins(user_id) values(admin_id);
  insert into public.gategrid_profiles(user_id,full_name) values(other_student,'Other');
  insert into public.gategrid_progress(user_id,progress) values(other_student,'{"schema":1}');

  set local role authenticated;
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub',student,'session_id',active_session)::text,true);
  insert into public.gategrid_profiles(user_id,full_name) values(student,'Test');
  insert into public.gategrid_profiles(user_id,full_name) values(student,'Updated')
    on conflict(user_id) do update set full_name=excluded.full_name,user_id=excluded.user_id;
  insert into public.gategrid_progress(user_id,progress) values(student,'{"schema":1}')
    returning revision into original_revision;
  update public.gategrid_progress set progress=saved_timetable
    where user_id=student and revision=original_revision returning revision into new_revision;
  if new_revision is null or new_revision=original_revision
    or not exists(select from public.gategrid_progress where user_id=student and progress=saved_timetable)
    or not exists(select from public.gategrid_profiles where user_id=student and full_name='Updated')
    then raise exception 'Saving own profile or progress failed'; end if;

  if exists(select from public.gategrid_profiles where user_id=other_student)
    or exists(select from public.gategrid_progress where user_id=other_student)
    then raise exception 'Cross-account read'; end if;
  update public.gategrid_profiles set full_name='Unexpected' where user_id=other_student;
  if found then raise exception 'Cross-account profile update'; end if;
  update public.gategrid_progress set progress='{}' where user_id=other_student;
  if found then raise exception 'Cross-account progress update'; end if;
  -- Use an ID without existing rows so a uniqueness error cannot mask a missing policy.
  begin
    insert into public.gategrid_profiles(user_id,full_name) values(admin_id,'Unexpected');
    raise exception 'Cross-account profile insert';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.gategrid_progress(user_id,progress) values(admin_id,'{}');
    raise exception 'Cross-account progress insert';
  exception when insufficient_privilege then null; end;
  begin
    update public.gategrid_profiles set user_id=admin_id where user_id=student;
    raise exception 'Profile ownership change';
  exception when insufficient_privilege then null; end;
  if has_column_privilege(current_user,'public.gategrid_progress','user_id','UPDATE')
    or has_column_privilege(current_user,'public.gategrid_progress','revision','UPDATE')
    then raise exception 'Progress ownership or revision editable'; end if;
  begin
    perform public.gategrid_admin_report(p_user=>other_student);
    raise exception 'Student could access admin reports';
  exception when insufficient_privilege then null; end;

  if public.gategrid_curated_plan() is not null or public.gategrid_revision_plan() is not null
    then raise exception 'Student without payment could read a paid plan'; end if;
  begin
    perform public.gategrid_payment_qr();
    raise exception 'Student without approval could read the payment QR';
  exception when insufficient_privilege then null; end;
  begin
    perform public.gategrid_admin_plan_requests();
    raise exception 'Student could read the admin payment queue';
  exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claims',
    jsonb_build_object('sub',admin_id,'session_id',admin_id)::text,true);
  if exists(select from public.gategrid_profiles where user_id=student)
    or exists(select from public.gategrid_progress where user_id=student)
    or public.gategrid_admin_report(p_user=>student)->>'name' is distinct from 'Updated'
    then raise exception 'Admin access must go through the authorized report'; end if;

  reset role;
  -- Isolate the deletion policy by keeping a valid session for the pending user.
  foreach sid in array array[wrong_session,expired_session,active_session] loop
    if sid=active_session then
      insert into gategrid_private.deletion_requests(user_id) values(student);
    end if;
    perform set_config('request.jwt.claims',
      jsonb_build_object('sub',student,'session_id',sid)::text,true);
    set local role authenticated;
    if exists(select from public.gategrid_profiles where user_id=student)
      or exists(select from public.gategrid_progress where user_id=student)
      then raise exception 'Inactive session could read student data'; end if;
    update public.gategrid_progress set progress='{}' where user_id=student;
    if found then raise exception 'Inactive session could write progress'; end if;
    update public.gategrid_profiles set full_name='Unexpected' where user_id=student;
    if found then raise exception 'Inactive session could write profile'; end if;
    reset role;
  end loop;
end;
$$;
select 'GateGrid RLS checks passed' as result;
rollback;

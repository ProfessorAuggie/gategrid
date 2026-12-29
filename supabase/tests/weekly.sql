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

  perform set_config('request.jwt.claims',jsonb_build_object('sub',student_id,'session_id',student_session)::text,true);
  set local role authenticated;
  insert into public.gategrid_profiles(user_id,full_name,study_days,weekly_slots)
    values(student_id,'Weekly sample','{1,6}','[[],[[370,445],[1110,1200]],[],[],[],[],[[1230,1440]]]');
  if (select weekly_slots#>>'{1,0,0}' from public.gategrid_profiles where user_id=student_id)
      is distinct from '370' then raise exception 'Time round trip'; end if;
  update public.gategrid_progress set progress=jsonb_set(progress,'{saved,revision}',
    '{"plan":"revision","version":2,"start":"2027-01-04","time":"06:10","week":[1,6],
      "hours":3.125,"slots":[[],[[370,445],[1110,1200]],[],[],[],[],[[1230,1440]]],
      "specialWeeks":{"2027-01-11":[[],[],[[510,605]],[],[],[],[]]},"checked":{"0-learn":true}}')
    where user_id=student_id;
  if (select progress#>>'{saved,revision,specialWeeks,2027-01-11,2,0,1}'
        from public.gategrid_progress where user_id=student_id)
      is distinct from '605' then raise exception 'Custom week round trip'; end if;
  begin
    update public.gategrid_profiles set weekly_slots='[[],[[480,600],[550,615]],[],[],[],[],[]]' where user_id=student_id;
    raise exception 'Overlapping slots accepted';
  exception when check_violation then null;
  end;
  if gategrid_private.valid_weekly_slots('[[],[],[],[],[],[],[]]') or
     gategrid_private.valid_weekly_slots('[[],[[60,1600]],[],[],[],[],[]]') or
     gategrid_private.valid_weekly_slots('[[],[[60,50]],[],[],[],[],[]]') or
     gategrid_private.valid_weekly_slots('[[],[["60",120]],[],[],[],[],[]]')
     then raise exception 'Invalid time accepted'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'session_id',owner_session)::text,true);
  if exists(select from public.gategrid_profiles where user_id=student_id)
    then raise exception 'Direct cross-account visibility'; end if;
  report:=public.gategrid_admin_insights(student_id);
  if report#>>'{student,weekly_slots,1,1,0}' is distinct from '1110'
    then raise exception 'Missing admin detail'; end if;
  reset role;
end;
$$;
select 'Weekly timing tests passed' as result;
rollback;

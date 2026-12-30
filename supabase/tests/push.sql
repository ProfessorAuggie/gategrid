-- Disposable session, no external delivery. pg_net only runs on commit.
begin;
do $$
declare
 uid uuid := gen_random_uuid();
 sid uuid := gen_random_uuid();
 other_sid uuid := gen_random_uuid();
 rev uuid;
 local_now timestamp := timezone('Asia/Kolkata',now());
 minute int := extract(hour from local_now)::int*60 + extract(minute from local_now)::int;
 payload jsonb;
 result jsonb;
begin
 insert into auth.users(id,email,email_confirmed_at,created_at,is_anonymous)
   values(uid,uid::text||'@example.test',now(),now(),false);
 insert into auth.sessions(id,user_id,created_at) values(sid,uid,now()),(other_sid,uid,now());
 insert into public.gategrid_progress(user_id,progress) values(uid,
   '{"schema":1,"active":"annual","saved":{"annual":{"plan":"annual","checked":{}}},"study":{}}') returning revision into rev;
 payload := jsonb_build_object('zone','Asia/Kolkata','revision',rev,
   'settings','{"daily":null,"study":true,"breaks":true,"timers":true}'::jsonb,
   'subscription',jsonb_build_object('endpoint','https://fcm.googleapis.com/fcm/send/'||sid::text,
      'keys',jsonb_build_object('p256dh','B'||repeat('a',86),'auth',repeat('a',22))),
   'days',jsonb_build_object(local_now::date::text,jsonb_build_object(minute::text,jsonb_build_array('study','t1'))));
 if has_function_privilege('anon','public.gategrid_alerts(text,jsonb)','execute') or
   has_function_privilege('authenticated','public.gategrid_push_worker(text,jsonb)','execute') or
   has_table_privilege('authenticated','gategrid_private.push_devices','select') then raise exception 'Unexpected privilege'; end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',uid,'session_id',sid)::text,true);
 set local role authenticated;
 result := public.gategrid_alerts('enable',payload);
 if result#>>'{settings,zone}' is distinct from 'Asia/Kolkata' then raise exception 'Registration failed'; end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',uid,'session_id',other_sid)::text,true);
 if public.gategrid_alerts('status')->>'settings' is not null then raise exception 'Wrong session'; end if;
 perform public.gategrid_alerts('disable');
 reset role;
 perform gategrid_private.push_tick();
 if (select pending from gategrid_private.push_devices where session_id=sid) is distinct from 'study' then raise exception 'No study reminder'; end if;
 update gategrid_private.push_devices set pending=null where session_id=sid;
 perform gategrid_private.push_tick();
 if exists(select from gategrid_private.push_devices where session_id=sid and pending is not null) then raise exception 'Duplicate'; end if;
 update gategrid_private.push_devices set last_slot=null,last_sent=null where session_id=sid;
 update public.gategrid_progress set progress=jsonb_set(progress,'{saved,annual,checked,t1}','true') where user_id=uid;
 perform gategrid_private.push_tick();
 if exists(select from gategrid_private.push_devices where session_id=sid and pending is not null) then raise exception 'Already checked'; end if;
 if not exists(select from gategrid_private.push_days where student=uid) then raise exception 'Check cleared schedule'; end if;
 update public.gategrid_progress set progress=jsonb_set(progress,'{saved,annual,hours}','5') where user_id=uid;
 if exists(select from gategrid_private.push_days where student=uid) then raise exception 'Plan retained stale date'; end if;
 delete from auth.sessions where id=sid;
 if exists(select from gategrid_private.push_devices where student=uid) then raise exception 'Device retained after sign-out'; end if;
end $$;
select 'All reminder tests passed' as result;
rollback;

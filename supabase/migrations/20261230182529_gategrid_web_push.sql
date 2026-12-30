-- Only the browser's own authenticated session can enroll or change its device.
create extension if not exists pg_net with schema extensions;
create table gategrid_private.push_devices (
  session_id uuid primary key references auth.sessions(id) on delete cascade,
  student uuid not null references auth.users(id) on delete cascade,
  endpoint text unique not null,
  keys jsonb not null,
  zone text not null,
  daily integer check (daily between 0 and 1439),
  study boolean not null,
  breaks boolean not null,
  timers boolean not null,
  deadline timestamptz, resting boolean,
  test_at timestamptz, last_slot timestamp, last_sent timestamptz,
  pending text, expires timestamptz,
  receipt uuid, failures int default 0 not null
);
create index push_student_idx on gategrid_private.push_devices(student);
create table gategrid_private.push_days (
  student uuid not null references auth.users(id) on delete cascade,
  day date not null, slots jsonb not null,
  primary key(student,day)
);
create table gategrid_private.push_runtime (
  singleton boolean primary key default true check(singleton),
  public_key text, ticket uuid, issued timestamptz,
  last_run timestamptz, accepted bigint default 0, rejected bigint default 0
);
insert into gategrid_private.push_runtime default values;
alter table gategrid_private.push_devices enable row level security;
alter table gategrid_private.push_days enable row level security;
alter table gategrid_private.push_runtime enable row level security;
revoke all on gategrid_private.push_devices,gategrid_private.push_days,gategrid_private.push_runtime
  from public,anon,authenticated;
create policy "Private device registry" on gategrid_private.push_devices as restrictive using(false) with check(false);
create policy "Private schedule times" on gategrid_private.push_days as restrictive using(false) with check(false);
create policy "Private worker state" on gategrid_private.push_runtime as restrictive using(false) with check(false);

-- Invalidate times immediately if another tab or device changes the active plan.
create function gategrid_private.clear_push_days() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if ((old.progress->'saved'->(old.progress->>'active'))-'checked') is distinct from
     ((new.progress->'saved'->(new.progress->>'active'))-'checked') then
    delete from gategrid_private.push_days where student=new.user_id;
    update gategrid_private.push_devices set pending=null where student=new.user_id and pending in ('daily','study','resume','break');
  end if;
  return new;
end $$;
revoke all on function gategrid_private.clear_push_days() from public,anon,authenticated;
create trigger gategrid_push_schedule_change after update of progress on public.gategrid_progress
  for each row execute function gategrid_private.clear_push_days();

create function gategrid_private.forget_push() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select from gategrid_private.push_devices where student=old.student) then
    delete from gategrid_private.push_days where student=old.student;
  end if;
  return old;
end $$;
revoke all on function gategrid_private.forget_push() from public,anon,authenticated;
create trigger gategrid_forget_push after delete on gategrid_private.push_devices
  for each row execute function gategrid_private.forget_push();

create function gategrid_private.manage_push(action text, data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  uid uuid := auth.uid();
  sid uuid := nullif(auth.jwt()->>'session_id','')::uuid;
  sub jsonb := data->'subscription';
  prefs jsonb := data->'settings';
  endpoint_in text := sub->>'endpoint';
  prefs_out jsonb;
  rev uuid;
  plan text;
  needs boolean;
  pk text;
begin
  if not gategrid_private.can_study() then raise exception 'Sign in required'; end if;
  select public_key into pk from gategrid_private.push_runtime;
  if action='disable' then
    delete from gategrid_private.push_devices where student=uid and session_id=sid;
  elsif action='enable' then
    if pk is null or endpoint_in is null or length(endpoint_in)>1800 or
       endpoint_in !~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)?push\.services\.mozilla\.com|([a-z0-9-]+\.)?web\.push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)/[^[:space:]]+$' or
       coalesce(sub#>>'{keys,p256dh}','') !~ '^B[A-Za-z0-9_-]{86}$' or
       coalesce(sub#>>'{keys,auth}','') !~ '^[A-Za-z0-9_-]{22}$' or
       octet_length(sub::text)>2800 or
       not exists(select from pg_timezone_names where name=data->>'zone') then
      raise exception 'Unsupported subscription';
    end if;
    perform pg_advisory_xact_lock(hashtext(uid::text));
    delete from gategrid_private.push_devices where student=uid and endpoint=endpoint_in and session_id<>sid;
    if (select count(*) from gategrid_private.push_devices where student=uid and session_id<>sid)>=5 then
      raise exception 'Device limit reached';
    end if;
    insert into gategrid_private.push_devices(session_id,student,endpoint,keys,zone,daily,study,breaks,timers)
    values (sid,uid,endpoint_in,sub->'keys',data->>'zone',(prefs->>'daily')::integer,
      (prefs->>'study')::boolean,(prefs->>'breaks')::boolean,(prefs->>'timers')::boolean)
    on conflict (session_id) do update set endpoint=excluded.endpoint, keys=excluded.keys,
      zone=excluded.zone,daily=excluded.daily,study=excluded.study,breaks=excluded.breaks,
      timers=excluded.timers,deadline=case when excluded.timers then push_devices.deadline end,
      pending=null,failures=0,receipt=null;
  elsif action='test' then
    update gategrid_private.push_devices set test_at=now(), pending='test', expires=now()+interval '150 seconds'
    where session_id=sid and student=uid and (test_at is null or test_at<now()-interval '60 seconds');
    if not found then raise exception 'Wait one minute between tests'; end if;
    return 'true'::jsonb;
  elsif action='timer' then
    update gategrid_private.push_devices set deadline=to_timestamp((data->>'deadline')::double precision/1000),
      resting=(data->>'rest')::boolean, pending=case when pending in ('focusEnd','breakEnd') then null else pending end
    where session_id=sid and student=uid and timers;
    return 'true'::jsonb;
  elsif action not in ('status','calendar') or action is null then
    raise exception 'Invalid action';
  end if;
  select jsonb_build_object('daily',daily,'study',study,'breaks',breaks,'timers',timers,'zone',zone)
    into prefs_out from gategrid_private.push_devices where student=uid and session_id=sid;
  needs := exists(select from gategrid_private.push_devices where student=uid)
    and not exists(select from gategrid_private.push_days where student=uid);
  if action in ('calendar','enable') and data?'days' then
    select revision,progress->>'active' into rev,plan from public.gategrid_progress where user_id=uid for share;
    if plan is null or rev is distinct from (data->>'revision')::uuid or
        not exists(select from gategrid_private.push_devices where student=uid)
        or octet_length((data->'days')::text)>750000 or
        (select count(*) from jsonb_object_keys(data->'days'))>380 then
      raise exception 'Save the current plan first';
    end if;
    delete from gategrid_private.push_days where student=uid;
    insert into gategrid_private.push_days(student,day,slots)
    select uid,k::date,v from jsonb_each(data->'days') e(k,v)
    where k ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' and jsonb_typeof(v)='object';
    needs := false;
  end if;
  return jsonb_build_object('key',pk,'settings',prefs_out,'needs',needs);
end $$;
create function public.gategrid_alerts(p_action text,p_data jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$
  select gategrid_private.manage_push(p_action,p_data);
$$;
revoke all on function public.gategrid_alerts(text,jsonb),gategrid_private.manage_push(text,jsonb) from public,anon,authenticated;
grant execute on function public.gategrid_alerts(text,jsonb),gategrid_private.manage_push(text,jsonb) to authenticated;

-- A one-use ticket authorizes one worker invocation. No service keys in pg_net.
create function gategrid_private.push_tick(bootstrap boolean default false) returns bigint
language plpgsql security definer set search_path='' as $$
declare
  stamp timestamptz := date_trunc('minute',now());
  token uuid := gen_random_uuid();
  request_id bigint;
begin
  if not bootstrap and not exists(select from gategrid_private.push_devices) then return null; end if;
  with local_time as (
    select d.*,timezone(d.zone,stamp) as slot,p.progress->>'active' as plan,p.progress
    from gategrid_private.push_devices d join auth.sessions s on s.id=d.session_id and s.user_id=d.student
    join auth.users u on u.id=d.student
    left join public.gategrid_progress p on p.user_id=d.student
    where (s.not_after is null or s.not_after>now()) and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=now())
      and not exists(select from gategrid_private.deletion_requests r where r.user_id=d.student)
  ), planned as (
    select t.*, extract(hour from slot)::int*60 + extract(minute from slot)::int as minute,
      f.slots, t.progress->'saved'->t.plan->'checked' as checked
    from local_time t left join gategrid_private.push_days f on f.student=t.student and f.day=t.slot::date
  ), due as (
    select p.*,p.slots->(p.minute::text) as event from planned p
    where (p.last_slot is distinct from p.slot and (p.last_sent is null or p.last_sent<stamp))
      and (p.deadline<=now() or p.daily=p.minute or p.slots ? (p.minute::text))
  ), messages as (
    select session_id,slot,case
      when timers and deadline between now()-interval '2 minutes' and now()
        then case when resting then 'breakEnd' else 'focusEnd' end
      when plan is null then case when daily=minute then 'daily' end
      when slots is null then null
      when plan in ('original','revision') and not (
        exists(select from gategrid_private.admins a where a.user_id=d.student)
        or (plan='revision' and exists(select from gategrid_private.plan_requests r
          where r.student=d.student and r.plan='revision' and r.status='paid'))
        or (plan='original' and exists(select from gategrid_private.curated_access a
          left join gategrid_private.plan_requests r on r.student=a.user_id and r.plan='original'
          where a.user_id=d.student and (r.id is null or r.status='paid')))
      ) then null
      when coalesce(checked->>(event->>1),'')<>'true' and (
        (event->>0='study' and study) or (event->>0='break' and breaks)
        or (event->>0='resume' and (study or breaks))) then event->>0
      when daily=minute and exists (
        select from jsonb_each(slots) a where coalesce(checked->>(a.value->>1),'')<>'true'
      ) then 'daily'
    end as kind from due d
  )
  update gategrid_private.push_devices d set pending=m.kind, expires=now()+interval '140 seconds',
    last_slot=m.slot,last_sent=stamp,
    deadline=case when d.deadline>now() then d.deadline end
  from messages m where d.session_id=m.session_id and m.kind is not null;

  if not bootstrap and not exists(select from gategrid_private.push_devices
    where pending is not null and expires>now()) then return null; end if;
  update gategrid_private.push_runtime set ticket=token,issued=now();
  select net.http_post(
    url:='https://whkekeieqacfiudkovrv.supabase.co/functions/v1/gategrid-push',
    headers:='{"Content-Type":"application/json"}'::jsonb,
    body:=jsonb_build_object('ticket',token),timeout_milliseconds:=30000
  ) into request_id;
  return request_id;
end $$;
revoke all on function gategrid_private.push_tick(boolean) from public,anon,authenticated;

-- The only entrypoint that can read the VAPID private key requires the server role
-- and an unused, fresh job ticket. The browser RPC only sees the public key.
create function gategrid_private.dispatch_push(action text, data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  pk text;
  sk text;
  batch jsonb;
  receipt_in uuid;
begin
  if action='claim' then
    update gategrid_private.push_runtime set ticket=null,last_run=now()
      where ticket=(data->>'ticket')::uuid and issued>now()-interval '90 seconds'
      returning public_key into pk;
    if not found then raise exception 'Invalid ticket'; end if;
    if pk is null then
      pk := data->>'publicKey';
      sk := data->>'privateKey';
      if pk is null or length(pk)<>87 or sk is null or length(sk)<>43 then
        raise exception 'Missing keys';
      end if;
      perform vault.create_secret(sk,'gategrid_webpush_v1');
      update gategrid_private.push_runtime set public_key=pk;
    else
      select decrypted_secret into strict sk from vault.decrypted_secrets where name='gategrid_webpush_v1';
    end if;
    with claimed as (
      update gategrid_private.push_devices set receipt=gen_random_uuid()
        where pending is not null and expires>now()
        returning receipt,pending,endpoint,keys
    ) select coalesce(jsonb_agg(to_jsonb(c)),'[]') into batch from claimed c;
    return jsonb_build_object('publicKey',pk,'privateKey',sk,'batch',batch);
  elsif action='result' then
    for receipt_in in select value::uuid from jsonb_array_elements_text(data->'gone') loop
      delete from gategrid_private.push_devices where receipt=receipt_in;
    end loop;
    update gategrid_private.push_devices set pending=null,failures=0,receipt=null
      where receipt::text in (select jsonb_array_elements_text(data->'sent'));
    update gategrid_private.push_devices set failures=failures+1,receipt=null
      where receipt::text in (select jsonb_array_elements_text(data->'retry'));
    update gategrid_private.push_runtime set
      accepted=accepted+jsonb_array_length(data->'sent'),
      rejected=rejected+jsonb_array_length(data->'retry')+jsonb_array_length(data->'gone');
    return 'true'::jsonb;
  end if;
  raise exception 'Invalid worker action';
end $$;
create function public.gategrid_push_worker(p_action text,p_data jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select gategrid_private.dispatch_push(p_action,p_data);
$$;
revoke all on function public.gategrid_push_worker(text,jsonb),gategrid_private.dispatch_push(text,jsonb)
  from public,anon,authenticated;
grant usage on schema gategrid_private to service_role;
grant execute on function public.gategrid_push_worker(text,jsonb),gategrid_private.dispatch_push(text,jsonb) to service_role;
select cron.schedule('gategrid-push-reminders','* * * * *','select gategrid_private.push_tick()');

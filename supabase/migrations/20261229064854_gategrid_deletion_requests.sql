-- Keep a pending request separate from the student's profile. The user ID is
-- the only link to personal data, and is removed by the Auth deletion cascade.
create table gategrid_private.deletion_requests (
  ticket uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  requested_at timestamptz not null default now()
);
create index deletion_requests_by_age on gategrid_private.deletion_requests(requested_at,ticket);

-- Completed counts are anonymous. No historical student IDs or emails.
create table gategrid_private.deletion_totals (
  day date primary key,
  automatic bigint not null default 0,
  manual bigint not null default 0
);
alter table gategrid_private.deletion_requests enable row level security;
alter table gategrid_private.deletion_totals enable row level security;
revoke all on gategrid_private.deletion_requests, gategrid_private.deletion_totals
  from public, anon, authenticated;
create policy "Private pending deletions" on gategrid_private.deletion_requests
  as restrictive for all to public using (false) with check (false);
create policy "Private deletion counts" on gategrid_private.deletion_totals
  as restrictive for all to public using (false) with check (false);

-- Access tokens can outlive sign-out. Enforce revocation on every student query
-- in addition to the existing policies that check row ownership.
create function gategrid_private.can_study() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from auth.users u join auth.sessions s on s.user_id=u.id
    where u.id=auth.uid() and s.id=nullif(auth.jwt()->>'session_id','')::uuid
      and s.oauth_client_id is null and (s.not_after is null or s.not_after > now())
      and u.deleted_at is null and not u.is_anonymous
      and (u.banned_until is null or u.banned_until <= now())
      and not exists (select from gategrid_private.deletion_requests d where d.user_id=u.id)
  );
$$;
revoke all on function gategrid_private.can_study() from public,anon,authenticated;
grant execute on function gategrid_private.can_study() to authenticated;
create policy "Only active students access profiles" on public.gategrid_profiles
  as restrictive for all to authenticated using ((select gategrid_private.can_study()))
  with check ((select gategrid_private.can_study()));
create policy "Only active students access progress" on public.gategrid_progress
  as restrictive for all to authenticated using ((select gategrid_private.can_study()))
  with check ((select gategrid_private.can_study()));

-- Replace the previous instant-delete endpoint. A stale client must never
-- claim data was already erased or bypass the new confirmation flow.
drop function public.gategrid_delete_my_account(text);
drop function gategrid_private.delete_my_account(text);

create function gategrid_private.request_deletion(p_confirmation text) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  student uuid := auth.uid();
  requested timestamptz;
begin
  if not exists (
    select from auth.sessions s
    where s.user_id=student and s.id=nullif(auth.jwt()->>'session_id','')::uuid
      and s.oauth_client_id is null and (s.not_after is null or s.not_after > now())
      and s.created_at >= now()-interval '15 minutes'
  ) then
    raise exception 'Recent sign-in required' using errcode='GG401';
  end if;

  -- Block both password and federated sign-in until permanent removal.
  update auth.users u set banned_until=timestamptz '9999-12-31 00:00:00+00',updated_at=now()
    where u.id=student and u.deleted_at is null and not u.is_anonymous
      and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
      and nullif(lower(btrim(p_confirmation)),'')=lower(u.email);
  if not found then raise exception 'Confirmation failed' using errcode='42501'; end if;

  insert into gategrid_private.deletion_requests(user_id) values(student)
    returning requested_at into requested;
  delete from gategrid_private.admins where user_id=student;
  delete from auth.sessions where user_id=student;
  return requested + interval '720 hours';
end;
$$;
create function public.gategrid_request_deletion(p_confirmation text) returns timestamptz
language sql security invoker set search_path = '' as $$
  select gategrid_private.request_deletion(p_confirmation);
$$;

-- Only the queue is addressable. An active account can never be a target.
-- Lock the ticket so a racing admin action and Cron can complete only once.
create function gategrid_private.complete_deletion(p_ticket uuid, p_confirmation text, p_automatic boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
begin
  if p_automatic is null then raise exception 'Deletion mode required'; end if;
  if not p_automatic and not gategrid_private.is_admin() then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  select d.user_id into target from gategrid_private.deletion_requests d
    where d.ticket=p_ticket and (not p_automatic or d.requested_at<=now()-interval '720 hours')
    for update;
  if not found then return false; end if;

  -- The foreign keys remove profile, marks history, progress, identities and ticket.
  delete from auth.users u where u.id=target
    and (p_automatic or nullif(lower(btrim(p_confirmation)),'')=lower(u.email));
  if not found then return false; end if;
  insert into gategrid_private.deletion_totals as totals(day,automatic,manual)
    values ((now() at time zone 'Asia/Kolkata')::date,p_automatic::int,(not p_automatic)::int)
    on conflict(day) do update set automatic=totals.automatic+excluded.automatic,
      manual=totals.manual+excluded.manual;
  return true;
end;
$$;
revoke all on function gategrid_private.complete_deletion(uuid,text,boolean) from public,anon,authenticated;

create function gategrid_private.admin_delete_now(p_ticket uuid, p_confirmation text) returns boolean
language sql security definer set search_path = '' as $$
  select gategrid_private.complete_deletion(p_ticket,p_confirmation,false);
$$;
create function public.gategrid_admin_delete_now(p_ticket uuid, p_confirmation text) returns boolean
language sql security invoker set search_path = '' as $$
  select gategrid_private.admin_delete_now(p_ticket,p_confirmation);
$$;

-- Optional ticket restricts transaction tests to their own synthetic user.
create function gategrid_private.purge_due(p_only uuid default null) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  target uuid;
  removed integer := 0;
begin
  for target in
    select ticket from gategrid_private.deletion_requests
    where requested_at<=now()-interval '720 hours' and (p_only is null or ticket=p_only)
    order by requested_at,ticket limit 250 for update skip locked
  loop
    begin
      if gategrid_private.complete_deletion(target,null,true) then removed:=removed+1; end if;
    exception when others then
      -- Keep the request for the next run. Avoid exposing any personal data in logs.
      raise warning 'Account deletion deferred (SQLSTATE %)', SQLSTATE;
    end;
  end loop;
  return removed;
end;
$$;
revoke all on function gategrid_private.purge_due(uuid) from public,anon,authenticated;

create function gategrid_private.deletion_report(p_search text,p_page integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  term text := lower(left(trim(coalesce(p_search,'')),254));
  page_size constant integer := 15;
  result jsonb;
begin
  if not gategrid_private.is_admin() then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  with queue as materialized (
    select r.ticket,p.full_name as name,u.email,r.requested_at as "requestedAt",
      r.requested_at+interval '720 hours' as "purgeAt",
      (term='' or strpos(lower(u.email),term)>0 or strpos(lower(p.full_name),term)>0) as matched
    from gategrid_private.deletion_requests r join auth.users u on u.id=r.user_id
    left join public.gategrid_profiles p on p.user_id=r.user_id
  ), batch as (
    select ticket,name,email,"requestedAt","purgeAt" from queue where matched
    order by "requestedAt",ticket limit page_size offset greatest(coalesce(p_page,0),0)::bigint*page_size
  ), history as (
    select day,manual,automatic from gategrid_private.deletion_totals
    where day>=(now() at time zone 'Asia/Kolkata')::date-29
  )
  select jsonb_build_object('pending',count(*),'matched',count(*) filter(where matched),
    'pageSize',page_size,'overdue',count(*) filter(where "purgeAt"<now()-interval '2 minutes'),
    'requests',coalesce((select jsonb_agg(b order by b."requestedAt",b.ticket) from batch b),'[]'::jsonb),
    'history',coalesce((select jsonb_agg(h order by h.day desc) from history h),'[]'::jsonb))
  into result from queue;
  return result;
end;
$$;
create function public.gategrid_admin_deletions(p_search text default '',p_page integer default 0) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select gategrid_private.deletion_report(p_search,p_page);
$$;
revoke all on function gategrid_private.request_deletion(text),public.gategrid_request_deletion(text),
  gategrid_private.admin_delete_now(uuid,text),public.gategrid_admin_delete_now(uuid,text),
  gategrid_private.deletion_report(text,integer),public.gategrid_admin_deletions(text,integer)
  from public,anon,authenticated;
grant execute on function gategrid_private.request_deletion(text),public.gategrid_request_deletion(text),
  gategrid_private.admin_delete_now(uuid,text),public.gategrid_admin_delete_now(uuid,text),
  gategrid_private.deletion_report(text,integer),public.gategrid_admin_deletions(text,integer)
  to authenticated;

-- Exclude pending deletions from both directory and individual/aggregate reports.
CREATE OR REPLACE FUNCTION gategrid_private.report(p_search text, p_page integer, p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  term text := lower(left(trim(coalesce(p_search, '')), 254));
  page_number integer := greatest(coalesce(p_page, 0), 0);
  page_size constant integer := 15;
  result jsonb;
begin
  if not gategrid_private.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  if p_user is not null then
    select jsonb_build_object('id', u.id, 'email', u.email, 'joined', u.created_at,
      'verified', u.email_confirmed_at is not null, 'lastLogin', u.last_sign_in_at,
      'name', p.full_name, 'college', p.college, 'year', p.target_year,
      'updated', g.updated_at, 'progress', g.progress)
    into result from auth.users u
    left join public.gategrid_profiles p on p.user_id = u.id
    left join public.gategrid_progress g on g.user_id = u.id
    where u.id = p_user and u.deleted_at is null and not u.is_anonymous
      and not exists (select from gategrid_private.deletion_requests d where d.user_id=u.id);
    return result;
  end if;

  with directory as materialized (
    select u.id, u.email, p.full_name as name, u.created_at as joined, u.email_confirmed_at is not null as verified,
      u.last_sign_in_at as "lastLogin", g.updated_at as updated,
      left(g.progress ->> 'active', 32) as plan,
      (term = '' or strpos(lower(u.email), term) > 0 or strpos(lower(p.full_name), term) > 0) as matched
    from auth.users u
    left join public.gategrid_profiles p on p.user_id = u.id
    left join public.gategrid_progress g on g.user_id = u.id
    where u.deleted_at is null and not u.is_anonymous
      and not exists (select from gategrid_private.deletion_requests d where d.user_id=u.id)
  ), rows as (
    select id, email, name, joined, verified, "lastLogin", updated, plan
    from directory where matched order by joined desc, id
    limit page_size offset page_number::bigint * page_size
  )
  select jsonb_build_object(
    'total', count(*), 'verified', count(*) filter (where verified),
    'planned', count(*) filter (where plan in ('original','annual','structured','intensive','revision')),
    'recent', count(*) filter (where "lastLogin" >= now() - interval '7 days'),
    'matched', count(*) filter (where matched), 'pageSize', page_size,
    'users', coalesce((select jsonb_agg(r order by r.joined desc, r.id) from rows r), '[]'::jsonb)
  ) into result from directory;
  return result;
end;
$function$;

CREATE OR REPLACE FUNCTION gategrid_private.insights(p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  result jsonb;
  series jsonb;
begin
  if not gategrid_private.is_admin() then
    raise exception 'Administrator access required' using errcode='42501';
  end if;

  with points as (
    select h.metric, h.recorded, round(avg(h.amount),2) as value, count(*) as samples,
      row_number() over(partition by h.metric order by h.recorded desc) as position
    from gategrid_private.study_history h join auth.users u on u.id=h.user_id
    where (p_user is null or h.user_id=p_user) and u.deleted_at is null and not u.is_anonymous
      and not exists (select from gategrid_private.deletion_requests d where d.user_id=u.id)
    group by h.metric,h.recorded
  )
  select coalesce(jsonb_agg(jsonb_build_object('metric',metric,'date',recorded,
    'value',value,'samples',samples) order by recorded),'[]'::jsonb)
    into series from points where position<=30;

  if p_user is not null then
    select jsonb_build_object('student',jsonb_build_object(
      'region',p.region,'student_status',p.student_status,'degree',p.degree,
      'academic_year',p.academic_year,'branch',p.branch,'attempt',p.attempt,
      'rank_goal',p.rank_goal,'goal',p.goal,'exam_date',p.exam_date,'gate_marks',p.gate_marks,
      'stage',p.stage,'coverage',p.coverage,'mock_marks',p.mock_marks,
      'strong_subjects',p.strong_subjects,'weak_subjects',p.weak_subjects,
      'study_hours',p.study_hours,'start_time',p.start_time,'study_days',p.study_days,
      'study_language',p.study_language,'learning_style',p.learning_style,
      'pause_from',p.pause_from,'pause_to',p.pause_to))
      into result from public.gategrid_profiles p join auth.users u on u.id=p.user_id
      where p.user_id=p_user and u.deleted_at is null and not u.is_anonymous
      and not exists (select from gategrid_private.deletion_requests d where d.user_id=u.id);
  else
    with students as materialized (
      select p.college,p.region,p.target_year,p.stage,p.weak_subjects,p.coverage,p.mock_marks,
        g.progress->>'active' as plan,
        greatest(u.last_sign_in_at,g.updated_at) >= now()-interval '7 days' as active
      from auth.users u left join public.gategrid_profiles p on p.user_id=u.id
        left join public.gategrid_progress g on g.user_id=u.id
      where u.deleted_at is null and not u.is_anonymous
      and not exists (select from gategrid_private.deletion_requests d where d.user_id=u.id)
    ), categories as (
      select k,v from students cross join lateral (values
        ('region',region), ('year',target_year::text),('stage',stage),('college',btrim(college)),('plan',plan)
      ) f(k,v) where nullif(v,'') is not null
      union all
      select 'weak',subject::text from students cross join lateral
        (select distinct unnest(weak_subjects) as subject) w
    ), totals as (
      select k,min(v) as label,count(*) as amount from categories group by k,lower(v)
    ), ranked as (
      select *,row_number() over (partition by k order by amount desc,label) as pos from totals
    ), groups as (
      select k,jsonb_agg(jsonb_build_object('label',label,'count',amount) order by pos) as items
      from ranked where pos<=50 group by k
    )
    select jsonb_build_object('total',count(*),'active',count(*) filter(where active),
      'coverage',round(avg(coverage),1),'coverageCount',count(coverage),
      'mock',round(avg(mock_marks),2),'mockCount',count(mock_marks),
      'groups',coalesce((select jsonb_object_agg(k,items) from groups),'{}'::jsonb))
    into result from students;
  end if;
  return coalesce(result,'{}'::jsonb) || jsonb_build_object('series',series);
end;
$function$;

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('gategrid-purge-accounts','* * * * *','select gategrid_private.purge_due();');

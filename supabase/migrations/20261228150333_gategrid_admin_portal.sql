-- Keep role assignments and privileged reads outside the Data API schemas.
-- No client can assign a role. Only the project owner provisions verified IDs.
create schema gategrid_private;
revoke all on schema gategrid_private from public, anon, authenticated;
grant usage on schema gategrid_private to authenticated;

create table gategrid_private.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now()
);
alter table gategrid_private.admins enable row level security;
revoke all on gategrid_private.admins from public, anon, authenticated;
create policy "No direct membership access" on gategrid_private.admins
  as restrictive for all to public using (false) with check (false);

-- Check membership and a still-valid first-party session on every read.
create function gategrid_private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from gategrid_private.admins a
    join auth.users u on u.id = a.user_id
    join auth.sessions s on s.user_id = u.id
    where a.user_id = auth.uid()
      and s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
      and s.oauth_client_id is null
      and (s.not_after is null or s.not_after > now())
      and not u.is_anonymous and u.email_confirmed_at is not null
      and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now())
  );
$$;

-- Return one selected study snapshot or a bounded directory. Never select
-- passwords, tokens, identity metadata or session details for the caller.
create function gategrid_private.report(p_search text, p_page integer, p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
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
      'updated', g.updated_at, 'progress', g.progress)
    into result from auth.users u
    left join public.gategrid_progress g on g.user_id = u.id
    where u.id = p_user and u.deleted_at is null and not u.is_anonymous;
    return result;
  end if;

  with directory as materialized (
    select u.id, u.email, u.created_at as joined, u.email_confirmed_at is not null as verified,
      u.last_sign_in_at as "lastLogin", g.updated_at as updated,
      left(g.progress ->> 'active', 32) as plan,
      (term = '' or strpos(lower(u.email), term) > 0) as matched
    from auth.users u
    left join public.gategrid_progress g on g.user_id = u.id
    where u.deleted_at is null and not u.is_anonymous
  ), rows as (
    select id, email, joined, verified, "lastLogin", updated, plan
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
$$;

create function public.gategrid_admin_status() returns boolean
language sql stable security invoker set search_path = '' as $$
  select gategrid_private.is_admin();
$$;

create function public.gategrid_admin_report(
  p_search text default '', p_page integer default 0, p_user uuid default null
) returns jsonb language sql stable security invoker set search_path = '' as $$
  select gategrid_private.report(p_search, p_page, p_user);
$$;

revoke all on function gategrid_private.is_admin(), gategrid_private.report(text, integer, uuid),
  public.gategrid_admin_status(), public.gategrid_admin_report(text, integer, uuid)
  from public, anon, authenticated;
grant execute on function gategrid_private.is_admin(), gategrid_private.report(text, integer, uuid),
  public.gategrid_admin_status(), public.gategrid_admin_report(text, integer, uuid)
  to authenticated;

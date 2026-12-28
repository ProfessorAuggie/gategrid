-- Profile edits are separate from the versioned timetable and never grant privileges.
create table public.gategrid_profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 80 and full_name ~ '[^[:space:]]'),
  college text check (char_length(college) between 1 and 120 and college ~ '[^[:space:]]'),
  target_year smallint check (target_year between 2000 and 9999)
);
alter table public.gategrid_profiles enable row level security;
revoke all on public.gategrid_profiles from anon, authenticated, public;
grant select, insert, update on public.gategrid_profiles to authenticated;
create policy "Read own student profile" on public.gategrid_profiles
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own student profile" on public.gategrid_profiles
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Edit own student profile" on public.gategrid_profiles
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- The only deletion target is the caller, established by Supabase Auth.
-- The email is a confirmation, never an account selector. Token refresh does
-- not extend the window since we check the creation time of the live session.
create function gategrid_private.delete_my_account(p_confirmation text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  student uuid := auth.uid();
  issued timestamptz;
begin
  select s.created_at into issued
  from auth.sessions s
  where s.user_id = student
    and s.id = nullif(auth.jwt() ->> 'session_id','')::uuid
    and s.oauth_client_id is null and (s.not_after is null or s.not_after > now())
  for update;
  if issued is null or issued < now() - interval '15 minutes' then
    raise exception 'Recent sign-in required' using errcode = 'GG401';
  end if;

  delete from auth.users u
  where u.id = student and u.deleted_at is null and not u.is_anonymous
    and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until <= now())
    and nullif(lower(btrim(p_confirmation)), '') = lower(u.email);
  if not found then
    raise exception 'Account confirmation failed' using errcode = '42501';
  end if;
  return true;
end;
$$;

create function public.gategrid_delete_my_account(p_confirmation text)
returns boolean language sql security invoker set search_path = '' as $$
  select gategrid_private.delete_my_account(p_confirmation);
$$;
revoke all on function gategrid_private.delete_my_account(text),
  public.gategrid_delete_my_account(text) from public, anon, authenticated, service_role;
grant execute on function gategrid_private.delete_my_account(text),
  public.gategrid_delete_my_account(text) to authenticated;

-- Preserve the existing, read-only admin boundary. Only the selected account
-- includes college and GATE year. The directory can search by name or email.
create or replace function gategrid_private.report(p_search text, p_page integer, p_user uuid)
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
      'name', p.full_name, 'college', p.college, 'year', p.target_year,
      'updated', g.updated_at, 'progress', g.progress)
    into result from auth.users u
    left join public.gategrid_profiles p on p.user_id = u.id
    left join public.gategrid_progress g on g.user_id = u.id
    where u.id = p_user and u.deleted_at is null and not u.is_anonymous;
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
$$;

-- Keep the schedule out of static assets and migrations. Only the database
-- owner can supply the content. Entitlements never come from profile metadata.
create table gategrid_private.curated_plan (
  singleton boolean primary key default true check (singleton),
  schedule jsonb not null check (
    jsonb_typeof(schedule)='object' and schedule ?& array['courses','blocks','rounds']
    and jsonb_typeof(schedule->'courses')='array'
    and jsonb_typeof(schedule->'blocks')='array'
    and jsonb_typeof(schedule->'rounds')='array'
  )
);
create table gategrid_private.curated_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now()
);
alter table gategrid_private.curated_plan enable row level security;
alter table gategrid_private.curated_access enable row level security;
revoke all on gategrid_private.curated_plan,gategrid_private.curated_access from public,anon,authenticated;
create policy "Private schedule" on gategrid_private.curated_plan
  as restrictive for all to public using(false) with check(false);
create policy "Private approvals" on gategrid_private.curated_access
  as restrictive for all to public using(false) with check(false);

create function gategrid_private.curated_for_student() returns jsonb
language sql stable security definer set search_path = '' as $$
  select c.schedule from gategrid_private.curated_plan c
  where gategrid_private.can_study()
    and (gategrid_private.is_admin() or exists (
      select 1 from gategrid_private.curated_access a where a.user_id=auth.uid()
    ));
$$;
create function public.gategrid_curated_plan() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select gategrid_private.curated_for_student();
$$;

-- Omit p_allowed for a read. Only verified, active students can be approved.
create function gategrid_private.manage_curated(p_user uuid,p_allowed boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  owner_access boolean;
  eligible boolean;
  since timestamptz;
begin
  if not gategrid_private.is_admin() then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  select exists (select from gategrid_private.admins a where a.user_id=u.id),
         u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
    into owner_access,eligible
    from auth.users u where u.id=p_user and u.deleted_at is null and not u.is_anonymous
      and not exists (select from gategrid_private.deletion_requests d where d.user_id=u.id)
    for update of u;
  if not found then raise exception 'Account unavailable'; end if;
  if p_allowed is not null then
    if owner_access then raise exception 'Admin access is automatic'; end if;
    if p_allowed then
      if not eligible then raise exception 'Verify the account before granting access'; end if;
      insert into gategrid_private.curated_access(user_id) values(p_user) on conflict do nothing;
    else
      delete from gategrid_private.curated_access where user_id=p_user;
    end if;
  end if;
  select granted_at into since from gategrid_private.curated_access where user_id=p_user;
  return jsonb_build_object('admin',owner_access,'eligible',eligible,'grantedAt',since);
end;
$$;
create function public.gategrid_admin_curated_access(p_user uuid,p_allowed boolean default null) returns jsonb
language sql security invoker set search_path = '' as $$
  select gategrid_private.manage_curated(p_user,p_allowed);
$$;

revoke all on function public.gategrid_curated_plan(),gategrid_private.curated_for_student(),
  public.gategrid_admin_curated_access(uuid,boolean),gategrid_private.manage_curated(uuid,boolean)
  from public,anon,authenticated;
grant execute on function public.gategrid_curated_plan(),gategrid_private.curated_for_student(),
  public.gategrid_admin_curated_access(uuid,boolean),gategrid_private.manage_curated(uuid,boolean)
  to authenticated;

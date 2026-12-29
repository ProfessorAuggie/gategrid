-- Preserve every annual request and its ID. A student may own either or both plans.
alter table gategrid_private.plan_requests
  add column plan text not null default 'original',
  drop constraint plan_requests_pkey,
  drop constraint plan_requests_price_check,
  add primary key(student,plan),
  add constraint plan_requests_price_check check (
    (plan='revision' and price=299) or (plan='original' and price in (599,999,1599))
  );

-- Seed the source rows separately. Never return the timetable in a request or notice.
create table gategrid_private.revision_plan (
  singleton boolean primary key default true check (singleton),
  schedule jsonb not null check (
    jsonb_typeof(schedule)='array' and jsonb_array_length(schedule)=31
  )
);
alter table gategrid_private.revision_plan enable row level security;
revoke all on gategrid_private.revision_plan from public,anon,authenticated;
create policy "Private revision schedule" on gategrid_private.revision_plan
  as restrictive for all to public using(false) with check(false);

create function gategrid_private.revision_for_student() returns jsonb
language sql stable security definer set search_path = '' as $$
  select c.schedule from gategrid_private.revision_plan c
  where gategrid_private.can_study() and (gategrid_private.is_admin() or exists (
    select from gategrid_private.plan_requests r
    where r.student=auth.uid() and r.plan='revision' and r.status='paid'
  ));
$$;
create function public.gategrid_revision_plan() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select gategrid_private.revision_for_student();
$$;

create or replace function gategrid_private.curated_for_student() returns jsonb
language sql stable security definer set search_path = '' as $$
  select c.schedule from gategrid_private.curated_plan c
  where gategrid_private.can_study()
    and (gategrid_private.is_admin() or exists (
      select from gategrid_private.curated_access a
      left join gategrid_private.plan_requests r on r.student=a.user_id and r.plan='original'
      where a.user_id=auth.uid() and (r.id is null or r.status='paid')
    ));
$$;

create or replace function gategrid_private.revoke_plan_order() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update gategrid_private.plan_requests set status='revoked',updated_at=now(),
    books=null,notes=null,reference=null,instructions=null
    where student=old.user_id and plan='original' and status='paid';
  return old;
end;
$$;
revoke all on function gategrid_private.revoke_plan_order() from public,anon,authenticated;

create function gategrid_private.request_for_plan(plan_in text,action text,price_in integer,order_id uuid,ref text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r gategrid_private.plan_requests;
begin
  if not gategrid_private.can_study() then
    raise exception 'Sign in again' using errcode='42501';
  end if;
  if plan_in is null or plan_in not in ('revision','original') then raise exception 'Invalid plan'; end if;
  if action='apply' then
    perform 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null for update;
    if not found or gategrid_private.is_admin() or
      (plan_in='original' and exists(select from gategrid_private.curated_access where user_id=uid)) then
      raise exception 'An active verified student account without access is required';
    end if;
    if price_in is null or (plan_in='original' and price_in not in (599,999,1599))
      or (plan_in='revision' and price_in<>299) then raise exception 'Invalid package'; end if;
    insert into gategrid_private.plan_requests as previous(student,plan,price) values(uid,plan_in,price_in)
      on conflict(student,plan) do update set id=excluded.id,price=excluded.price,status='pending',
        requested_at=now(),updated_at=now(),instructions=null,reference=null,books=null,notes=null
      where previous.status in ('declined','revoked');
  elsif action='report' then
    update gategrid_private.plan_requests set status='reported',reference=nullif(btrim(ref),''),
      updated_at=now() where student=uid and plan=plan_in and id=order_id and status='approved';
    if not found then raise exception 'Refresh your request'; end if;
  elsif action is distinct from 'read' then
    raise exception 'Invalid action';
  end if;
  select * into r from gategrid_private.plan_requests where student=uid and plan=plan_in;
  if not found then return null; end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'id',r.id,'status',r.status,'price',r.price,'updatedAt',r.updated_at,
    'instructions',case when r.status in ('approved','reported') then r.instructions end,
    'books',case when r.status='paid' and r.price>=999 then r.books end,
    'notes',case when r.status='paid' and r.price=1599 then r.notes end));
end;
$$;

-- Keep the existing annual RPC signature unambiguous for older clients.
create or replace function gategrid_private.student_order(action text,price_in integer,order_id uuid,ref text)
returns jsonb language sql security invoker set search_path = '' as $$
  select gategrid_private.request_for_plan('original',action,price_in,order_id,ref);
$$;
create function public.gategrid_revision_request(p_action text default 'read',p_price integer default null,
  p_id uuid default null,p_reference text default null)
returns jsonb language sql security invoker set search_path = '' as $$
  select gategrid_private.request_for_plan('revision',p_action,p_price,p_id,p_reference);
$$;

create or replace function gategrid_private.review_order(order_id uuid,action text,message text,reading text,material text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  r gategrid_private.plan_requests;
  target uuid;
begin
  if not gategrid_private.is_admin() or not gategrid_private.can_study() then
    raise exception 'Admin only' using errcode='42501';
  end if;
  -- Lock the account first, in the same order as access and deletion checks.
  select u.id into target from auth.users u join gategrid_private.plan_requests o on o.student=u.id
    where o.id=order_id and u.email_confirmed_at is not null and u.deleted_at is null and not u.is_anonymous
    and (u.banned_until is null or u.banned_until<=now())
    and not exists (select from gategrid_private.deletion_requests d where d.user_id=u.id)
    for update of u;
  if not found then raise exception 'Account unavailable'; end if;
  select * into strict r from gategrid_private.plan_requests where id=order_id and student=target for update;
  if action='approve' and r.status='pending' then
    if message is null or message !~ '[^[:space:]]' then raise exception 'Payment instructions required'; end if;
    update gategrid_private.plan_requests set status='approved',instructions=btrim(message),updated_at=now()
      where id=order_id;
    return 'approved';
  elsif action='decline' and r.status in ('pending','approved','reported') then
    update gategrid_private.plan_requests set status='declined',instructions=null,reference=null,
      updated_at=now() where id=order_id;
    return 'declined';
  elsif action='confirm' and r.status in ('approved','reported') then
    if (r.price>=999 and coalesce(reading,'') !~ '[^[:space:]]')
       or (r.price=1599 and coalesce(material,'') !~ '[^[:space:]]') then
      raise exception 'Complete the materials for this package';
    end if;
    if r.plan='original' then
      perform gategrid_private.manage_curated(target,true);
    end if;
    update gategrid_private.plan_requests set status='paid',updated_at=now(),
      instructions=null,reference=null,books=case when r.price>=999 then btrim(reading) end,
      notes=case when r.price=1599 then btrim(material) end where id=order_id;
    return 'paid';
  elsif action='revoke' and r.status='paid' then
    if r.plan='original' then
      perform gategrid_private.manage_curated(target,false);
    else
      update gategrid_private.plan_requests set status='revoked',updated_at=now(),
        instructions=null,reference=null where id=order_id;
    end if;
    return 'revoked';
  end if;
  raise exception 'Refresh to view the latest request';
end;
$$;

create or replace function gategrid_private.plan_notice() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not gategrid_private.can_study() then raise exception 'Sign in again' using errcode='42501'; end if;
  if gategrid_private.is_admin() then
    return (select jsonb_build_object(
        'pending',count(*) filter(where r.status='pending'),
        'reported',count(*) filter(where r.status='reported'),
        'updatedAt',max(r.updated_at))
      from gategrid_private.plan_requests r join auth.users u on u.id=r.student
      where u.deleted_at is null and not u.is_anonymous and not exists(
        select from gategrid_private.deletion_requests d where d.user_id=r.student));
  end if;
  -- Retain the existing top-level fields for annual orders and older clients.
  return (select nullif(
    coalesce(jsonb_object_agg(plan,detail)->'original','{}'::jsonb) ||
    jsonb_strip_nulls(jsonb_build_object('revision',jsonb_object_agg(plan,detail)->'revision')),
    '{}'::jsonb)
    from (select plan,jsonb_build_object('status',status,'updatedAt',updated_at) as detail
      from gategrid_private.plan_requests where student=auth.uid()) as mine);
end;
$$;

revoke all on function public.gategrid_revision_plan(),gategrid_private.revision_for_student(),
  gategrid_private.request_for_plan(text,text,integer,uuid,text),
  public.gategrid_revision_request(text,integer,uuid,text) from public,anon,authenticated;
grant execute on function public.gategrid_revision_plan(),gategrid_private.revision_for_student(),
  gategrid_private.request_for_plan(text,text,integer,uuid,text),
  public.gategrid_revision_request(text,integer,uuid,text) to authenticated;

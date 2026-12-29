-- One current request per student. Every new application has its own ID
-- so a stale admin form cannot act on a later application.
create table gategrid_private.plan_requests (
  student uuid primary key references auth.users(id) on delete cascade,
  id uuid unique not null default gen_random_uuid(),
  price integer not null check (price in (599,999,1599)),
  status text not null default 'pending' check (status in
    ('pending','approved','reported','paid','declined','revoked')),
  requested_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  instructions text check (length(instructions) between 1 and 1500),
  reference text check (length(reference) between 1 and 80),
  books text check (books is null or (price>=999 and length(books) between 1 and 6000)),
  notes text check (notes is null or (price=1599 and length(notes) between 1 and 6000)),
  check (status not in ('approved','reported') or instructions is not null),
  check (status<>'paid' or ((price<999 or books is not null) and (price<1599 or notes is not null)))
);
alter table gategrid_private.plan_requests enable row level security;
revoke all on gategrid_private.plan_requests from public,anon,authenticated;
create policy "Only through plan functions" on gategrid_private.plan_requests
  as restrictive for all to public using(false) with check(false);

-- Keep previously granted timetables. For a portal order, both a receipt
-- confirmation and the existing approval record must be present.
create or replace function gategrid_private.curated_for_student() returns jsonb
language sql stable security definer set search_path = '' as $$
  select c.schedule from gategrid_private.curated_plan c
  where gategrid_private.can_study()
    and (gategrid_private.is_admin() or exists (
      select from gategrid_private.curated_access a
      left join gategrid_private.plan_requests r on r.student=a.user_id
      where a.user_id=auth.uid() and (r.id is null or r.status='paid')
    ));
$$;

create function gategrid_private.revoke_plan_order() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update gategrid_private.plan_requests set status='revoked',updated_at=now(),
    books=null,notes=null,reference=null,instructions=null
    where student=old.user_id and status='paid';
  return old;
end;
$$;
revoke all on function gategrid_private.revoke_plan_order() from public,anon,authenticated;
create trigger revoke_order after delete on gategrid_private.curated_access
  for each row execute function gategrid_private.revoke_plan_order();

-- No student ID parameter. The authenticated session determines ownership.
create function gategrid_private.student_order(action text,price_in integer,order_id uuid,ref text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r gategrid_private.plan_requests;
begin
  if not gategrid_private.can_study() then
    raise exception 'Sign in again' using errcode='42501';
  end if;
  if action='apply' then
    perform 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null for update;
    if not found or gategrid_private.is_admin() or
      exists(select from gategrid_private.curated_access where user_id=uid) then
      raise exception 'An active verified student account without access is required';
    end if;
    if price_in is null or price_in not in (599,999,1599) then raise exception 'Invalid package'; end if;
    insert into gategrid_private.plan_requests as previous(student,price) values(uid,price_in)
      on conflict(student) do update set id=excluded.id,price=excluded.price,status='pending',
        requested_at=now(),updated_at=now(),instructions=null,reference=null,books=null,notes=null
      where previous.status in ('declined','revoked');
  elsif action='report' then
    update gategrid_private.plan_requests set status='reported',reference=nullif(btrim(ref),''),
      updated_at=now() where student=uid and id=order_id and status='approved';
    if not found then raise exception 'Refresh your request'; end if;
  elsif action is distinct from 'read' then
    raise exception 'Invalid action';
  end if;
  select * into r from gategrid_private.plan_requests where student=uid;
  if not found then return null; end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'id',r.id,'status',r.status,'price',r.price,'updatedAt',r.updated_at,
    'instructions',case when r.status in ('approved','reported') then r.instructions end,
    'books',case when r.status='paid' and r.price>=999 then r.books end,
    'notes',case when r.status='paid' and r.price=1599 then r.notes end));
end;
$$;
create function public.gategrid_plan_request(p_action text default 'read',p_price integer default null,
  p_id uuid default null,p_reference text default null)
returns jsonb language sql security invoker set search_path = '' as $$
  select gategrid_private.student_order(p_action,p_price,p_id,p_reference);
$$;

create function gategrid_private.admin_orders(filter_status text,page_num integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not gategrid_private.is_admin() or not gategrid_private.can_study() then
    raise exception 'Admin only' using errcode='42501';
  end if;
  with visible as (
    select r.*,u.email,p.full_name
    from gategrid_private.plan_requests r join auth.users u on u.id=r.student
    left join public.gategrid_profiles p on p.user_id=r.student
    where u.deleted_at is null and not u.is_anonymous and not exists(
      select from gategrid_private.deletion_requests d where d.user_id=r.student)
  ), filtered as (
    select * from visible where filter_status='all' or status=filter_status
  ), batch as (
    select * from filtered order by updated_at desc,id limit 20 offset greatest(page_num,0)::bigint*20
  )
  select jsonb_build_object(
    'pending',(select count(*) from visible where status='pending'),
    'reported',(select count(*) from visible where status='reported'),
    'total',(select count(*) from filtered),
    'orders',coalesce((select jsonb_agg(jsonb_build_object(
      'id',id,'price',price,'status',status,'name',full_name,'email',email,'student',student,
      'requestedAt',requested_at,'updatedAt',updated_at,'reference',reference,'instructions',instructions
    ) order by updated_at desc,id) from batch),'[]'::jsonb)
  ) into result;
  return result;
end;
$$;
create function public.gategrid_admin_plan_requests(p_status text default 'all',p_page integer default 0)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select gategrid_private.admin_orders(p_status,p_page);
$$;

create function gategrid_private.review_order(order_id uuid,action text,message text,reading text,material text)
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
    perform gategrid_private.manage_curated(target,true);
    update gategrid_private.plan_requests set status='paid',updated_at=now(),
      instructions=null,reference=null,books=case when r.price>=999 then btrim(reading) end,
      notes=case when r.price=1599 then btrim(material) end where id=order_id;
    return 'paid';
  elsif action='revoke' and r.status='paid' then
    perform gategrid_private.manage_curated(target,false);
    return 'revoked';
  end if;
  raise exception 'Refresh to view the latest request';
end;
$$;
create function public.gategrid_admin_review_plan(p_id uuid,p_action text,p_instructions text default null,
  p_books text default null,p_notes text default null)
returns text language sql security invoker set search_path = '' as $$
  select gategrid_private.review_order(p_id,p_action,p_instructions,p_books,p_notes);
$$;

revoke all on function gategrid_private.student_order(text,integer,uuid,text),
 gategrid_private.admin_orders(text,integer),gategrid_private.review_order(uuid,text,text,text,text),
 public.gategrid_plan_request(text,integer,uuid,text),public.gategrid_admin_plan_requests(text,integer),
 public.gategrid_admin_review_plan(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function gategrid_private.student_order(text,integer,uuid,text),
 gategrid_private.admin_orders(text,integer),gategrid_private.review_order(uuid,text,text,text,text),
 public.gategrid_plan_request(text,integer,uuid,text),public.gategrid_admin_plan_requests(text,integer),
 public.gategrid_admin_review_plan(uuid,text,text,text,text) to authenticated;

-- Tiny polling response. Never include private payment instructions, student
-- identifiers, email addresses or materials in the site-wide notification.
create function gategrid_private.plan_notice() returns jsonb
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
  return (select jsonb_build_object('status',status,'updatedAt',updated_at)
    from gategrid_private.plan_requests where student=auth.uid());
end;
$$;
create function public.gategrid_plan_notice() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select gategrid_private.plan_notice();
$$;
revoke all on function public.gategrid_plan_notice(),gategrid_private.plan_notice() from public,anon,authenticated;
grant execute on function public.gategrid_plan_notice(),gategrid_private.plan_notice() to authenticated;

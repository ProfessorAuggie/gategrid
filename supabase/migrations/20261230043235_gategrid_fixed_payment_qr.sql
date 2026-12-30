-- The original image lives outside the public site. One insert, no replacement API.
create table gategrid_private.payment_qr (
  singleton boolean primary key default true check (singleton),
  mime text not null check (mime in ('image/png','image/jpeg')),
  image bytea not null check (octet_length(image) between 32 and 3145728),
  check (case mime
    when 'image/png' then substring(image from 1 for 8)=decode('89504e470d0a1a0a','hex')
    when 'image/jpeg' then substring(image from 1 for 3)=decode('ffd8ff','hex')
    else false end)
);
alter table gategrid_private.payment_qr enable row level security;
create policy payment_qr_rpc_only on gategrid_private.payment_qr
  as restrictive for all using (false) with check (false);
revoke all on gategrid_private.payment_qr from public,anon,authenticated;

create function gategrid_private.get_payment_qr(order_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
begin
  if not gategrid_private.can_study() or not (gategrid_private.is_admin() or exists (
    select 1 from gategrid_private.plan_requests r where r.student=auth.uid()
      and r.id=order_id and r.status='approved'
  )) then raise exception 'No access' using errcode='42501'; end if;
  select jsonb_build_object('mime',mime,'data',replace(encode(image,'base64'),E'\n',''))
    into result from gategrid_private.payment_qr;
  return coalesce(result,'{}'::jsonb) || jsonb_build_object('payee','auggie@ptyes');
end;
$$;

create function public.gategrid_payment_qr(p_order uuid default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select gategrid_private.get_payment_qr(p_order);
$$;

create function gategrid_private.set_payment_qr(file_type text,original text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not gategrid_private.can_study() or not gategrid_private.is_admin() then
    raise exception 'Admin only' using errcode='42501';
  end if;
  if octet_length(original)>4194304 then raise exception 'Image too large'; end if;
  insert into gategrid_private.payment_qr(mime,image) values(file_type,decode(original,'base64'))
    on conflict (singleton) do nothing;
  return found;
end;
$$;

create function public.gategrid_set_payment_qr(p_mime text,p_data text)
returns boolean language sql security invoker set search_path = '' as $$
  select gategrid_private.set_payment_qr(p_mime,p_data);
$$;

revoke execute on function gategrid_private.get_payment_qr(uuid),gategrid_private.set_payment_qr(text,text),
  public.gategrid_payment_qr(uuid),public.gategrid_set_payment_qr(text,text) from public,anon,authenticated;
grant execute on function gategrid_private.get_payment_qr(uuid),gategrid_private.set_payment_qr(text,text),
  public.gategrid_payment_qr(uuid),public.gategrid_set_payment_qr(text,text) to authenticated;

-- Keep the established RPC signature for older clients, but never accept
-- free-form payment destinations. Derive the amount from the locked order.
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
    if not exists (select 1 from gategrid_private.payment_qr) then
      raise exception 'Set up the payment QR first';
    end if;
    update gategrid_private.plan_requests set status='approved',
      instructions='Scan the Paytm QR in GateGrid and enter ₹'||r.price||'.',updated_at=now()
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

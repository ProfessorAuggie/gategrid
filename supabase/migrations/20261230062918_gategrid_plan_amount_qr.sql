-- Keep the original Paytm file private and unchanged. No uploads are needed
-- to approve requests. The existing invoker RPC accepts only an order ID.
revoke execute on function public.gategrid_set_payment_qr(text,text),
  gategrid_private.set_payment_qr(text,text) from public,anon,authenticated;

create or replace function gategrid_private.get_payment_qr(order_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  recipient constant jsonb := jsonb_build_object('payee','auggie@ptyes','payeeName','Vaibhav Kushwaha');
  admin_session boolean := gategrid_private.is_admin();
  result jsonb;
begin
  if not gategrid_private.can_study() then
    raise exception 'Sign in again' using errcode='42501';
  end if;
  if admin_session and order_id is null then
    -- Only the admin gallery can retrieve the original as a backup.
    select jsonb_build_object('mime',mime,'data',replace(encode(image,'base64'),E'\n',''))
      into result from gategrid_private.payment_qr;
    return recipient || coalesce(result,'{}'::jsonb);
  end if;

  select jsonb_build_object('orderId',r.id,'price',r.price)
    into result from gategrid_private.plan_requests r
    where r.id=order_id and (
      (admin_session and r.status in ('pending','approved')) or
      (r.student=auth.uid() and r.status='approved')
    );
  if not found then raise exception 'No access' using errcode='42501'; end if;
  return recipient || result;
end;
$$;

-- Preserve the existing locks, receipt verification, materials and revocation.
-- On approval, use the order price regardless of any legacy free-text message.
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
    update gategrid_private.plan_requests set status='approved',
      instructions='Scan the UPI QR in GateGrid and verify ₹'||r.price||'.',updated_at=now()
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

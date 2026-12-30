-- All accounts, approvals, and synthetic materials roll back.
begin;
do $$
declare
  owner uuid:=gen_random_uuid();
  student uuid:=gen_random_uuid();
  outsider uuid:=gen_random_uuid();
  account uuid;
  req uuid;
  original text := encode(decode('89504e470d0a1a0a'||repeat('00',24),'hex'),'base64');
  snapshot jsonb;
begin
  foreach account in array array[owner,student,outsider] loop
    insert into auth.users(id,email,email_confirmed_at,created_at,is_anonymous)
      values(account,account::text||'@example.test',now(),now(),false);
    insert into auth.sessions(id,user_id,created_at) values(account,account,now());
  end loop;
  insert into gategrid_private.admins(user_id) values(owner);
  if has_function_privilege('anon','public.gategrid_payment_qr(uuid)','execute')
    or has_function_privilege('anon','public.gategrid_set_payment_qr(text,text)','execute')
    or has_table_privilege('authenticated','gategrid_private.payment_qr','select,insert,update,delete')
    then raise exception 'Excess QR privileges'; end if;
  set local role authenticated;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',student,'session_id',student)::text,true);
  req := (public.gategrid_revision_request('apply',299)->>'id')::uuid;
  begin
    perform public.gategrid_set_payment_qr('image/png',original);
    raise exception 'Student upload';
  exception when insufficient_privilege then null; end;
  begin
    perform public.gategrid_payment_qr(req);
    raise exception 'QR before approval';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner,'session_id',owner)::text,true);
  if not (public.gategrid_payment_qr() ? 'data') then
    begin
      perform public.gategrid_admin_review_plan(req,'approve','Other destination');
      raise exception 'Missing image accepted';
    exception when raise_exception then if sqlerrm<>'Set up the payment QR first' then raise; end if; end;
    begin
      perform public.gategrid_set_payment_qr('image/jpeg',original);
      raise exception 'Wrong type accepted';
    exception when check_violation then null; end;
    if not public.gategrid_set_payment_qr('image/png',original) then raise exception 'Store failed'; end if;
    if public.gategrid_payment_qr()->>'data' is distinct from original
      then raise exception 'Original changed'; end if;
  end if;
  snapshot:=public.gategrid_payment_qr();
  if public.gategrid_set_payment_qr('image/png',original) or public.gategrid_payment_qr() is distinct from snapshot
    then raise exception 'QR replacement'; end if;
  perform public.gategrid_admin_review_plan(req,'approve','Other destination');
  perform set_config('request.jwt.claims',jsonb_build_object('sub',outsider,'session_id',outsider)::text,true);
  begin
    perform public.gategrid_payment_qr(req);
    raise exception 'Cross-account read';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',student,'session_id',student)::text,true);
  if public.gategrid_payment_qr(req) is distinct from snapshot
     or public.gategrid_revision_request()->>'instructions' is distinct from 'Scan the Paytm QR in GateGrid and enter ₹299.'
     then raise exception 'Unexpected payment details'; end if;
  perform public.gategrid_revision_request('report',null,req,'Example');
  begin
    perform public.gategrid_payment_qr(req);
    raise exception 'QR after report';
  exception when insufficient_privilege then null; end;
end;
$$;
rollback;

-- All accounts, approvals, and synthetic materials roll back.
begin;
do $$
declare
  owner uuid:=gen_random_uuid();
  student uuid:=gen_random_uuid();
  outsider uuid:=gen_random_uuid();
  account uuid;
  req uuid;
  preview jsonb;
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
    perform public.gategrid_set_payment_qr('image/png','');
    raise exception 'Student upload';
  exception when insufficient_privilege then null; end;
  begin
    perform public.gategrid_payment_qr(req);
    raise exception 'QR before approval';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner,'session_id',owner)::text,true);
  snapshot:=public.gategrid_payment_qr();
  preview:=public.gategrid_payment_qr(req);
  if preview is distinct from jsonb_build_object('payee','auggie@ptyes','payeeName','Vaibhav Kushwaha',
      'orderId',req,'price',299) or snapshot->>'payee' is distinct from preview->>'payee'
      then raise exception 'Wrong preview'; end if;
  if has_function_privilege(current_user,'public.gategrid_set_payment_qr(text,text)','execute')
    or has_function_privilege(current_user,'gategrid_private.set_payment_qr(text,text)','execute')
    then raise exception 'Original can be overwritten'; end if;
  perform public.gategrid_admin_review_plan(req,'approve','Other destination');
  perform set_config('request.jwt.claims',jsonb_build_object('sub',outsider,'session_id',outsider)::text,true);
  begin
    perform public.gategrid_payment_qr(req);
    raise exception 'Cross-account read';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',student,'session_id',student)::text,true);
  begin
    perform public.gategrid_payment_qr();
    raise exception 'Student accessed original QR';
  exception when insufficient_privilege then null; end;
  if public.gategrid_payment_qr(req) is distinct from preview
     or public.gategrid_revision_request()->>'instructions' is distinct from 'Scan the UPI QR in GateGrid and verify ₹299.'
     then raise exception 'Unexpected payment details'; end if;
  perform public.gategrid_revision_request('report',null,req,'Example');
  begin
    perform public.gategrid_payment_qr(req);
    raise exception 'QR after report';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner,'session_id',owner)::text,true);
  if public.gategrid_payment_qr() is distinct from snapshot then raise exception 'Backup changed'; end if;
end;
$$;
select 'QR access checks passed' as result;
rollback;

-- All accounts, approvals, and synthetic materials roll back.
begin;
do $$
declare
  owner uuid:=gen_random_uuid();
  student uuid:=gen_random_uuid();
  outsider uuid:=gen_random_uuid();
  account uuid;
  req uuid;
  result jsonb;
  amount int;
begin
  foreach account in array array[owner,student,outsider] loop
    insert into auth.users(id,email,email_confirmed_at,created_at,is_anonymous)
      values(account,account::text||'@example.test',now(),now(),false);
    insert into auth.sessions(id,user_id,created_at) values(account,account,now());
  end loop;
  insert into gategrid_private.admins(user_id) values(owner);
  insert into gategrid_private.curated_plan(schedule) values('{"courses":[],"blocks":[],"rounds":[]}')
    on conflict do nothing;
  if has_function_privilege('anon','public.gategrid_plan_request(text,integer,uuid,text)','execute') or
     has_table_privilege('authenticated','gategrid_private.plan_requests','select')
    then raise exception 'Excess privileges'; end if;
  -- Tiny non-payment fixture for a transaction that always rolls back.
  insert into gategrid_private.payment_qr(mime,image)
    values ('image/png',decode('89504e470d0a1a0a'||repeat('00',24),'hex')) on conflict do nothing;
  set local role authenticated;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',student,'session_id',student)::text,true);
  begin
    perform public.gategrid_plan_request('apply',1);
    raise exception 'Bad package accepted';
  exception when raise_exception then if sqlerrm<>'Invalid package' then raise; end if; end;
  foreach amount in array array[599,999,1599] loop
    perform set_config('request.jwt.claims',jsonb_build_object('sub',student,'session_id',student)::text,true);
    result:=public.gategrid_plan_request('apply',amount);
    req:=(result->>'id')::uuid;
    if result->>'status' is distinct from 'pending' or result ? 'instructions' or
       public.gategrid_plan_request('apply',1599) is distinct from result or public.gategrid_curated_plan() is not null
      then raise exception 'Bad application or duplicate'; end if;
    begin
      perform public.gategrid_admin_review_plan(req,'approve','Private instructions');
      raise exception 'Self approval';
    exception when insufficient_privilege then null; end;
    begin
      perform public.gategrid_admin_plan_requests();
      raise exception 'Exposed admin list';
    exception when insufficient_privilege then null; end;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',owner,'session_id',owner)::text,true);
    if (public.gategrid_plan_notice()->>'pending')::integer < 1 then raise exception 'No admin notification'; end if;
    if not (public.gategrid_admin_plan_requests('pending')->'orders' @>
      jsonb_build_array(jsonb_build_object('id',req,'price',amount))) then raise exception 'Missing request'; end if;
    begin
      perform public.gategrid_admin_review_plan(req,'confirm');
      raise exception 'Skipped approval';
    exception when raise_exception then if sqlerrm<>'Refresh to view the latest request' then raise; end if; end;
    perform public.gategrid_admin_review_plan(req,'approve','Private instructions');
    perform set_config('request.jwt.claims',jsonb_build_object('sub',outsider,'session_id',outsider)::text,true);
    if public.gategrid_plan_request() is not null then raise exception 'Cross-account data'; end if;
    begin
      perform public.gategrid_plan_request('report',null,req,'other user');
      raise exception 'Cross-account report';
    exception when raise_exception then if sqlerrm<>'Refresh your request' then raise; end if; end;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',student,'session_id',student)::text,true);
    if public.gategrid_plan_notice()->>'status' is distinct from 'approved' or
       public.gategrid_plan_notice() ? 'instructions' then raise exception 'Wrong notification'; end if;
    if public.gategrid_plan_request()->>'instructions' is distinct from ('Scan the Paytm QR in GateGrid and enter ₹'||amount||'.')
      or public.gategrid_curated_plan() is not null then raise exception 'Approval changed access'; end if;
    result:=public.gategrid_plan_request('report',null,req,'sample reference');
    if result->>'status' is distinct from 'reported' or public.gategrid_curated_plan() is not null
      then raise exception 'Self payment claim granted access'; end if;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',owner,'session_id',owner)::text,true);
    if amount>=999 then
      begin
        perform public.gategrid_admin_review_plan(req,'confirm');
        raise exception 'Missing material accepted';
      exception when raise_exception then if sqlerrm<>'Complete the materials for this package' then raise; end if; end;
    end if;
    perform public.gategrid_admin_review_plan(req,'confirm',null,'book list','private notes');
    perform set_config('request.jwt.claims',jsonb_build_object('sub',student,'session_id',student)::text,true);
    result:=public.gategrid_plan_request();
    if public.gategrid_curated_plan() is null or result->>'status' is distinct from 'paid' or
       (result ? 'books')<>(amount>=999) or (result ? 'notes')<>(amount=1599) or result ? 'instructions'
      then raise exception 'Incorrect paid package'; end if;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',owner,'session_id',owner)::text,true);
    perform public.gategrid_admin_review_plan(req,'revoke');
    perform set_config('request.jwt.claims',jsonb_build_object('sub',student,'session_id',student)::text,true);
    result:=public.gategrid_plan_request();
    if result->>'status' is distinct from 'revoked' or result ? 'notes' or result ? 'books' or
      public.gategrid_curated_plan() is not null then raise exception 'Revocation failed'; end if;
  end loop;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',student,'session_id',owner)::text,true);
  begin
    perform public.gategrid_plan_request();
    raise exception 'Session mismatch';
  exception when insufficient_privilege then null; end;
  reset role;
  account:=student;
  delete from auth.users where id=account;
  if exists(select from gategrid_private.plan_requests where plan_requests.student=account)
    then raise exception 'Deletion failed'; end if;
end;
$$;
select 'All three plan request flows passed' as result;
rollback;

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
  annual uuid;
begin
  foreach account in array array[owner,student,outsider] loop
    insert into auth.users(id,email,email_confirmed_at,created_at,is_anonymous)
      values(account,account::text||'@example.test',now(),now(),false);
    insert into auth.sessions(id,user_id,created_at) values(account,account,now());
  end loop;
  insert into gategrid_private.admins(user_id) values(owner);
  insert into gategrid_private.curated_plan(schedule) values('{"courses":[],"blocks":[],"rounds":[]}')
    on conflict do nothing;
  insert into gategrid_private.revision_plan(schedule)
    select jsonb_agg(jsonb_build_array(1,'Example topic','','')) from generate_series(1,31)
    on conflict do nothing;
  if has_function_privilege('anon','public.gategrid_revision_plan()','execute') or
     has_function_privilege('anon','public.gategrid_revision_request(text,integer,uuid,text)','execute') or
     has_table_privilege('authenticated','gategrid_private.revision_plan','select')
    then raise exception 'Excess privileges'; end if;
  -- Tiny non-payment fixture for a transaction that always rolls back.
  insert into gategrid_private.payment_qr(mime,image)
    values ('image/png',decode('89504e470d0a1a0a'||repeat('00',24),'hex')) on conflict do nothing;
  set local role authenticated;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',student,'session_id',student)::text,true);
  if public.gategrid_revision_plan() is not null then raise exception 'Free access'; end if;
  begin
    perform public.gategrid_revision_request('apply',599);
    raise exception 'Incorrect revision price accepted';
  exception when raise_exception then if sqlerrm<>'Invalid package' then raise; end if; end;
  begin
    perform public.gategrid_plan_request('apply',299);
    raise exception 'Incorrect annual price accepted';
  exception when raise_exception then if sqlerrm<>'Invalid package' then raise; end if; end;
  annual := (public.gategrid_plan_request('apply',599)->>'id')::uuid;
  result := public.gategrid_revision_request('apply',299);
  req := (result->>'id')::uuid;
  if req is null or req=annual or result->>'status' is distinct from 'pending'
     or public.gategrid_revision_request('apply',299) is distinct from result
     or (public.gategrid_plan_request()->>'id')::uuid is distinct from annual
    then raise exception 'Requests collided'; end if;
  begin
    perform public.gategrid_admin_review_plan(req,'confirm');
    raise exception 'Self confirmation';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner,'session_id',owner)::text,true);
  if public.gategrid_revision_plan() is null or (public.gategrid_plan_notice()->>'pending')::int < 2
     or not (public.gategrid_admin_plan_requests('pending')->'orders' @>
        jsonb_build_array(jsonb_build_object('id',req,'price',299)))
    then raise exception 'Missing admin notification'; end if;
  perform public.gategrid_admin_review_plan(req,'approve','Private instructions');
  perform set_config('request.jwt.claims',jsonb_build_object('sub',outsider,'session_id',outsider)::text,true);
  if public.gategrid_revision_request() is not null or public.gategrid_revision_plan() is not null
    then raise exception 'Cross-account access'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',student,'session_id',student)::text,true);
  if public.gategrid_plan_notice()#>>'{revision,status}' is distinct from 'approved'
      or public.gategrid_plan_notice()->>'status' is distinct from 'pending'
      or public.gategrid_plan_notice()->'revision' ? 'instructions'
      or public.gategrid_revision_request()->>'instructions' is distinct from ('Scan the Paytm QR in GateGrid and enter ₹'||299||'.')
      or public.gategrid_revision_plan() is not null then raise exception 'Bad approval'; end if;
  begin
    perform public.gategrid_plan_request('report',null,req,'wrong order');
    raise exception 'Cross-plan report';
  exception when raise_exception then if sqlerrm<>'Refresh your request' then raise; end if; end;
  perform public.gategrid_revision_request('report',null,req,'sample');
  if public.gategrid_revision_plan() is not null then raise exception 'Self report unlocked plan'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner,'session_id',owner)::text,true);
  perform public.gategrid_admin_review_plan(req,'confirm');
  perform set_config('request.jwt.claims',jsonb_build_object('sub',student,'session_id',student)::text,true);
  if jsonb_array_length(public.gategrid_revision_plan()) is distinct from 31 or public.gategrid_curated_plan() is not null
    then raise exception 'Revision purchase granted wrong plan'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner,'session_id',owner)::text,true);
  perform public.gategrid_admin_review_plan(annual,'approve','Annual details');
  perform public.gategrid_admin_review_plan(annual,'confirm');
  perform set_config('request.jwt.claims',jsonb_build_object('sub',student,'session_id',student)::text,true);
  if public.gategrid_revision_plan() is null or public.gategrid_curated_plan() is null
    then raise exception 'Dual purchase failed'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner,'session_id',owner)::text,true);
  perform public.gategrid_admin_review_plan(annual,'revoke');
  perform set_config('request.jwt.claims',jsonb_build_object('sub',student,'session_id',student)::text,true);
  if public.gategrid_revision_plan() is null or public.gategrid_curated_plan() is not null
    then raise exception 'Annual revocation affected revision'; end if;
  annual := (public.gategrid_plan_request('apply',999)->>'id')::uuid;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner,'session_id',owner)::text,true);
  perform public.gategrid_admin_review_plan(annual,'approve','Annual details');
  perform public.gategrid_admin_review_plan(annual,'confirm',null,'Books');
  perform public.gategrid_admin_review_plan(req,'revoke');
  perform set_config('request.jwt.claims',jsonb_build_object('sub',student,'session_id',student)::text,true);
  if public.gategrid_revision_plan() is not null or public.gategrid_curated_plan() is null
     or public.gategrid_plan_request()->>'books' is distinct from 'Books'
    then raise exception 'Revision revocation affected annual package'; end if;
  if public.gategrid_revision_request('apply',299)->>'status' is distinct from 'pending'
    then raise exception 'Existing annual customer cannot request revision'; end if;
  reset role;
end;
$$;
select 'Separate revision and annual requests, payments and revocation passed' as result;
rollback;

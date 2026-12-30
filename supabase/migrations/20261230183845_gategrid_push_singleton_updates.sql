-- Explicitly scope singleton writes for PostgREST safe updates.
create or replace function gategrid_private.dispatch_push(action text, data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  pk text;
  sk text;
  batch jsonb;
  receipt_in uuid;
begin
  if action='claim' then
    update gategrid_private.push_runtime set ticket=null,last_run=now()
      where ticket=(data->>'ticket')::uuid and issued>now()-interval '90 seconds'
      returning public_key into pk;
    if not found then raise exception 'Invalid ticket'; end if;
    if pk is null then
      pk := data->>'publicKey';
      sk := data->>'privateKey';
      if pk is null or length(pk)<>87 or sk is null or length(sk)<>43 then
        raise exception 'Missing keys';
      end if;
      perform vault.create_secret(sk,'gategrid_webpush_v1');
      update gategrid_private.push_runtime set public_key=pk where singleton;
    else
      select decrypted_secret into strict sk from vault.decrypted_secrets where name='gategrid_webpush_v1';
    end if;
    with claimed as (
      update gategrid_private.push_devices set receipt=gen_random_uuid()
        where pending is not null and expires>now()
        returning receipt,pending,endpoint,keys
    ) select coalesce(jsonb_agg(to_jsonb(c)),'[]') into batch from claimed c;
    return jsonb_build_object('publicKey',pk,'privateKey',sk,'batch',batch);
  elsif action='result' then
    for receipt_in in select value::uuid from jsonb_array_elements_text(data->'gone') loop
      delete from gategrid_private.push_devices where receipt=receipt_in;
    end loop;
    update gategrid_private.push_devices set pending=null,failures=0,receipt=null
      where receipt::text in (select jsonb_array_elements_text(data->'sent'));
    update gategrid_private.push_devices set failures=failures+1,receipt=null
      where receipt::text in (select jsonb_array_elements_text(data->'retry'));
    update gategrid_private.push_runtime set
      accepted=accepted+jsonb_array_length(data->'sent'),
      rejected=rejected+jsonb_array_length(data->'retry')+jsonb_array_length(data->'gone') where singleton;
    return 'true'::jsonb;
  end if;
  raise exception 'Invalid worker action';
end $$;

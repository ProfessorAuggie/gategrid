-- One private snapshot per student. Supabase Auth manages accounts and email verification.
begin;
create table public.gategrid_progress (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  progress jsonb not null default '{}'::jsonb,
  revision uuid not null default gen_random_uuid(),
  updated_at timestamptz not null default now(),
  constraint gategrid_valid_progress check (
    jsonb_typeof(progress) = 'object' and octet_length(progress::text) <= 524288
  )
);

alter table public.gategrid_progress enable row level security;
revoke all on public.gategrid_progress from anon, authenticated, public;
grant select on public.gategrid_progress to authenticated;
grant insert (user_id, progress), update (progress) on public.gategrid_progress to authenticated;

create policy "Students read their own progress" on public.gategrid_progress
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Students create their own progress" on public.gategrid_progress
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Students update their own progress" on public.gategrid_progress
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- The app filters updates by the last revision it read. The database owns the new revision.
create function public.gategrid_revision() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.revision := gen_random_uuid();
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.gategrid_revision() from public, anon, authenticated;
create trigger gategrid_progress_changed before update on public.gategrid_progress
  for each row execute function public.gategrid_revision();
commit;

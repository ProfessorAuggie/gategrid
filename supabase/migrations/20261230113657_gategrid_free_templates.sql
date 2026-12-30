-- Public course outlines only. Student records and paid plans have separate policies.
create table public.gategrid_free_templates (
  plan text primary key check (plan in ('intensive', 'structured', 'annual')),
  schedule jsonb not null check (
    jsonb_typeof(schedule) = 'array' and jsonb_array_length(schedule) between 1 and 365
    and octet_length(schedule::text) <= 65536
  )
);
alter table public.gategrid_free_templates enable row level security;
revoke all on table public.gategrid_free_templates from public, anon, authenticated;

-- Vercel reads exactly these columns using the publishable key and no user session.
grant select (plan, schedule) on public.gategrid_free_templates to anon;
create policy "Read free timetable templates" on public.gategrid_free_templates
  for select to anon using (plan in ('intensive', 'structured', 'annual'));

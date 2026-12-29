-- Existing profiles keep their data. An unanswered question is NULL, never a zero.
alter table public.gategrid_profiles
  add column onboarded boolean not null default false,
  add column region text check (length(region) between 1 and 48),
  add column student_status text check (student_status in ('Student','Working professional','Full-time aspirant')),
  add column degree text check (degree in ('B.Tech','B.E.','BCA','MCA','M.Tech','B.Sc.','M.Sc.','Other')),
  add column academic_year text check (academic_year in ('1st year','2nd year','3rd year','4th year','5th year','Graduated')),
  add column branch text check (branch in ('CSE','IT','ECE','EE','ME','Civil','AI & Data Science','Other')),
  add column attempt text check (attempt in ('First','Second','Third or more')),
  add column rank_goal text check (rank_goal in ('Top 100','Top 500','Top 1,000','Top 5,000','Qualify')),
  add column goal text check (goal in ('IIT','NIT','PSU','Research','Other')),
  add column exam_date date check (exam_date between date '2000-01-01' and date '9998-12-31'),
  add column gate_marks numeric(5,2) check (gate_marks between -34 and 100),
  add column stage text check (stage in ('Beginner','Intermediate','Revision')),
  add column coverage smallint check (coverage between 0 and 100),
  add column mock_marks numeric(5,2) check (mock_marks between -34 and 100),
  add column strong_subjects smallint[],
  add column weak_subjects smallint[],
  add column study_hours numeric(3,1) check (study_hours between 1 and 12 and mod(study_hours,0.5)=0),
  add column start_time text check (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  add column study_days smallint[],
  add column study_language text check (study_language in ('English','Hindi','Hinglish','Other')),
  add column learning_style text check (learning_style in ('Videos','Notes','Practice questions','Mixed')),
  add column pause_from date,
  add column pause_to date,
  add constraint profile_year_matches check (extract(year from exam_date) = target_year),
  add constraint profile_study_days check (cardinality(study_days) between 1 and 7 and array_ndims(study_days)=1
    and study_days <@ array[0,1,2,3,4,5,6]::smallint[]),
  add constraint profile_strengths check (cardinality(strong_subjects) between 1 and 11 and array_ndims(strong_subjects)=1
    and strong_subjects <@ array[0,1,2,3,4,5,6,7,8,9,10]::smallint[]),
  add constraint profile_focus check (cardinality(weak_subjects) between 1 and 11 and array_ndims(weak_subjects)=1
    and weak_subjects <@ array[0,1,2,3,4,5,6,7,8,9,10]::smallint[]),
  add constraint profile_distinct_subjects check (not (weak_subjects && strong_subjects)),
  add constraint profile_break check ((pause_from is null) = (pause_to is null)
    and pause_from <= pause_to and pause_from >= date '2000-01-01' and pause_to <= date '9999-12-31');

-- A daily point represents a student-entered update in India. Editing another
-- field must not add a measurement. Clearing a metric also clears its history.
create table gategrid_private.study_history (
  user_id uuid references public.gategrid_profiles(user_id) on delete cascade,
  recorded date not null,
  metric text not null check (metric in ('coverage','mock')),
  amount numeric(5,2) not null,
  primary key (user_id,recorded,metric)
);
alter table gategrid_private.study_history enable row level security;
revoke all on gategrid_private.study_history from public, anon, authenticated;
create policy "Private study history" on gategrid_private.study_history
  as restrictive for all to public using (false) with check (false);

create function gategrid_private.record_study_history() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reading record;
begin
  for reading in select * from (values ('coverage',new.coverage,old.coverage),
    ('mock',new.mock_marks,old.mock_marks)) items(metric,value,previous)
  loop
    if reading.value is not distinct from reading.previous then continue; end if;
    if reading.value is null then
      delete from gategrid_private.study_history where user_id=new.user_id and metric=reading.metric;
    else
      insert into gategrid_private.study_history(user_id,recorded,metric,amount)
        values (new.user_id,(now() at time zone 'Asia/Kolkata')::date,reading.metric,reading.value)
      on conflict(user_id,recorded,metric) do update set amount=excluded.amount;
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function gategrid_private.record_study_history() from public, anon, authenticated;
create trigger record_profile_measurements after insert or update of coverage, mock_marks
on public.gategrid_profiles for each row execute function gategrid_private.record_study_history();

-- Admin-only aggregate report. A single student can be selected for the
-- detail dialog. The cohort report returns counts, never a list of profiles.
create function gategrid_private.insights(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
  series jsonb;
begin
  if not gategrid_private.is_admin() then
    raise exception 'Administrator access required' using errcode='42501';
  end if;

  with points as (
    select h.metric, h.recorded, round(avg(h.amount),2) as value, count(*) as samples,
      row_number() over(partition by h.metric order by h.recorded desc) as position
    from gategrid_private.study_history h join auth.users u on u.id=h.user_id
    where (p_user is null or h.user_id=p_user) and u.deleted_at is null and not u.is_anonymous
    group by h.metric,h.recorded
  )
  select coalesce(jsonb_agg(jsonb_build_object('metric',metric,'date',recorded,
    'value',value,'samples',samples) order by recorded),'[]'::jsonb)
    into series from points where position<=30;

  if p_user is not null then
    select jsonb_build_object('student',jsonb_build_object(
      'region',p.region,'student_status',p.student_status,'degree',p.degree,
      'academic_year',p.academic_year,'branch',p.branch,'attempt',p.attempt,
      'rank_goal',p.rank_goal,'goal',p.goal,'exam_date',p.exam_date,'gate_marks',p.gate_marks,
      'stage',p.stage,'coverage',p.coverage,'mock_marks',p.mock_marks,
      'strong_subjects',p.strong_subjects,'weak_subjects',p.weak_subjects,
      'study_hours',p.study_hours,'start_time',p.start_time,'study_days',p.study_days,
      'study_language',p.study_language,'learning_style',p.learning_style,
      'pause_from',p.pause_from,'pause_to',p.pause_to))
      into result from public.gategrid_profiles p join auth.users u on u.id=p.user_id
      where p.user_id=p_user and u.deleted_at is null and not u.is_anonymous;
  else
    with students as materialized (
      select p.college,p.region,p.target_year,p.stage,p.weak_subjects,p.coverage,p.mock_marks,
        g.progress->>'active' as plan,
        greatest(u.last_sign_in_at,g.updated_at) >= now()-interval '7 days' as active
      from auth.users u left join public.gategrid_profiles p on p.user_id=u.id
        left join public.gategrid_progress g on g.user_id=u.id
      where u.deleted_at is null and not u.is_anonymous
    ), categories as (
      select k,v from students cross join lateral (values
        ('region',region), ('year',target_year::text),('stage',stage),('college',btrim(college)),('plan',plan)
      ) f(k,v) where nullif(v,'') is not null
      union all
      select 'weak',subject::text from students cross join lateral
        (select distinct unnest(weak_subjects) as subject) w
    ), totals as (
      select k,min(v) as label,count(*) as amount from categories group by k,lower(v)
    ), ranked as (
      select *,row_number() over (partition by k order by amount desc,label) as pos from totals
    ), groups as (
      select k,jsonb_agg(jsonb_build_object('label',label,'count',amount) order by pos) as items
      from ranked where pos<=50 group by k
    )
    select jsonb_build_object('total',count(*),'active',count(*) filter(where active),
      'coverage',round(avg(coverage),1),'coverageCount',count(coverage),
      'mock',round(avg(mock_marks),2),'mockCount',count(mock_marks),
      'groups',coalesce((select jsonb_object_agg(k,items) from groups),'{}'::jsonb))
    into result from students;
  end if;
  return coalesce(result,'{}'::jsonb) || jsonb_build_object('series',series);
end;
$$;
create function public.gategrid_admin_insights(p_user uuid default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select gategrid_private.insights(p_user);
$$;
revoke all on function gategrid_private.insights(uuid), public.gategrid_admin_insights(uuid)
  from public, anon, authenticated;
grant execute on function gategrid_private.insights(uuid), public.gategrid_admin_insights(uuid)
  to authenticated;

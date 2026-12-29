-- Seven arrays indexed Sunday (0) through Saturday (6). Each window holds
-- integer minutes from local midnight. 1440 means midnight at the end of the day.
create function gategrid_private.valid_weekly_slots(slots jsonb) returns boolean
language plpgsql immutable strict security invoker set search_path = '' as $$
declare
  weekday jsonb;
  span jsonb;
  previous_end int;
  opens int;
  closes int;
  has_time boolean := false;
begin
  if jsonb_typeof(slots)<>'array' or jsonb_array_length(slots)<>7 then return false; end if;
  for weekday in select value from jsonb_array_elements(slots) loop
    if jsonb_typeof(weekday)<>'array' then return false; end if;
    previous_end := 0;
    for span in select value from jsonb_array_elements(weekday) loop
      if jsonb_typeof(span)<>'array' or jsonb_array_length(span)<>2
        or jsonb_typeof(span->0)<>'number' or jsonb_typeof(span->1)<>'number'
        or (span->>0) !~ '^[0-9]{1,4}$' or (span->>1) !~ '^[0-9]{1,4}$'
        then return false; end if;
      opens := (span->>0)::int;
      closes := (span->>1)::int;
      if opens<previous_end or closes>1440 or closes-opens<5 then return false; end if;
      previous_end := closes;
      has_time := true;
    end loop;
  end loop;
  return has_time;
exception when invalid_parameter_value then return false;
end;
$$;
revoke all on function gategrid_private.valid_weekly_slots(jsonb) from public,anon,authenticated;
grant execute on function gategrid_private.valid_weekly_slots(jsonb) to authenticated;
alter table public.gategrid_profiles add column weekly_slots jsonb
  check (gategrid_private.valid_weekly_slots(weekly_slots));

-- Return the student's exact hours only within the existing admin-only report.
CREATE OR REPLACE FUNCTION gategrid_private.insights(p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      and not exists (select from gategrid_private.deletion_requests d where d.user_id=u.id)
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
      'weekly_slots',p.weekly_slots,
      'study_language',p.study_language,'learning_style',p.learning_style,
      'pause_from',p.pause_from,'pause_to',p.pause_to))
      into result from public.gategrid_profiles p join auth.users u on u.id=p.user_id
      where p.user_id=p_user and u.deleted_at is null and not u.is_anonymous
      and not exists (select from gategrid_private.deletion_requests d where d.user_id=u.id);
  else
    with students as materialized (
      select p.college,p.region,p.target_year,p.stage,p.weak_subjects,p.coverage,p.mock_marks,
        g.progress->>'active' as plan,
        greatest(u.last_sign_in_at,g.updated_at) >= now()-interval '7 days' as active
      from auth.users u left join public.gategrid_profiles p on p.user_id=u.id
        left join public.gategrid_progress g on g.user_id=u.id
      where u.deleted_at is null and not u.is_anonymous
      and not exists (select from gategrid_private.deletion_requests d where d.user_id=u.id)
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
$function$;

// Translate student choices into the same drafts used by the timetable editor.
const studyWeek = [1, 2, 3, 4, 5, 6, 0]

function stageFor(details) {
  if (details?.stage) return ({Beginner:'beginner', Intermediate:'basics', Revision:'revision'})[details.stage]
  if (details?.coverage >= 85) return 'revision'
  return details?.coverage >= 35 ? 'basics' : 'beginner'
}

function planningDeadline(details, today) {
  if (details?.exam_date) return details.exam_date
  if (!details?.target_year) return ''
  // A planning boundary only. Never save this as an official exam date.
  const tentative = details.target_year + '-02-01'
  return Date.parse(tentative) >= today + 3 * dayMs ? tentative : ''
}

function studyChoices(details) {
  if (!details) return {}
  return {
    hours: details.study_hours || undefined,
    time: details.start_time || undefined,
    week: details.study_days || undefined,
    ...(details.weekly_slots ? slotSettings(details.weekly_slots) : {}),
    pauseFrom: details.pause_from || '',
    pauseTo: details.pause_to || '',
    focus: details.weak_subjects || []
  }
}

function recommendProfile(details, today, guided = false) {
  if (guided && !hasCurated()) return null
  const stage = stageFor(details)
  const deadline = planningDeadline(details, today)
  const choices = studyChoices(details)
  const defaultHours = stage === 'revision' ? 8 : stage === 'basics' ? 5 : 4
  const remaining = Math.floor((1440 - timeInMinutes(choices.time || '08:00')) / 30) / 2
  const hours = choices.hours || Math.min(defaultHours,remaining)
  const pace = choices.slots ? weeklyPace(choices.slots) : hours
  let match
  if (deadline) {
    match = matchSchedule(today, deadline, guided ? 'guided' : stage, pace, choices.slots)
    if (!match) return null
  } else {
    const plan = guided ? 'original' : stage === 'revision' ? 'revision' :
      stage === 'beginner' || pace < 4 ? 'annual' : pace >= 7 ? 'intensive' : 'structured'
    match = { plan, settings: { mode:'start', start:iso(today) } }
  }
  const settings = { ...match.settings, ...choices, slots:choices.slots, hours,
    week: choices.week || studyWeek, time: choices.time || '08:00' }
  if (!hasPlanAccess(match.plan)) return {plan:match.plan,settings,locked:true}
  const days = personalizedPlan({ plan:match.plan, ...settings })
  if (!days.size) return null
  return { plan:match.plan, settings, start:days.keys().next().value,
    days:[...days.values()].filter(tasks => tasks.length).length,
    deadline, tentative:!!deadline && !details.exam_date }
}

function openRecommendation(choice) {
  recommendedSettings = choice
  modal.close()
  const hash = '#setup/' + choice.plan
  if (location.hash === hash) route()
  else location.hash = hash
}

// When the finder led to sign-in, reuse the settings shown on the setup form.
function plannerDefaults() {
  const form = $('#setup')
  if (!form) return config
  const fields = form.elements
  const availability = weeklyEditors.get(form)?.read()
  return {
    hours: Number(fields.hours.value), time: fields.time.value,
    exam: fields.mode.value === 'exam' ? fields.exam.value : '',
    week: Array.from(form.querySelectorAll('[name=week]:checked'), box => Number(box.value)),
    ...(availability?.slots ? availability : {}),
    pauseFrom: fields.pauseFrom.value, pauseTo: fields.pauseTo.value
  }
}

let recommendedSettings
function findPlan() {
  const current = todayUTC()
  const quickDates = [1, 3, 6, 12]
  show(
    'GATE CSE · Plan finder',
    'Find my plan',
    `
   <form id="finder">
    <fieldset>
     <legend>Target exam date</legend>
     <input type="date" aria-label="Exam date" name="deadline" min="${iso(current + 3 * dayMs)}" max="9998-12-31" required>
     <div class="quickDates">${quickDates.map((n) => `<button type="button" data-months="${n}">${n === 12 ? '1 year' : n + ' mo'}</button>`).join('')}</div>
    </fieldset>
    <fieldset>
     <legend>How far along are you?</legend>
     <div class="stageOptions">${[
       ['beginner', 'Starting fresh'],
       ['basics', 'Know the basics'],
       ['revision', 'Revision only']
     ]
       .map(
         ([key, title], i) => `
     <label><input type="radio" name="stage" value="${key}" ${i === 0 ? 'checked' : ''}><span>${title}</span></label>`
       )
       .join('')}</div>
    </fieldset>
    <div data-availability></div>
    <div class="hoursField" data-uniform>
     <label for="dailyRange">Daily time including breaks</label><output for="dailyRange"></output>
     <input type="range" id="dailyRange" name="daily" min="1" max="12" step="0.5" value="5">
    </div>
    <label class="check guided" hidden><input type="checkbox" name="guided"> Follow Vaibhav’s curated sequence</label>
    <div class="recommendation" aria-live="polite"></div>
    <button type="submit" class="primary">Customize this plan ${icon('arrow')}</button>
   </form>`
  )
  const form = $('#finder')
  const { deadline, stage, daily, guided } = form.elements
  const output = form.querySelector('.recommendation')
  const submit = form.querySelector('[type="submit"]')
  // At month boundaries choose the earliest date with a full backwards window.
  function afterMonths(n) {
    let end = shiftMonths(current, n)
    while (shiftMonths(end, -n) < current) end += dayMs
    return iso(end)
  }
  const details = studentDetails
  const known = planningDeadline(details, current) || (config?.mode === 'exam' ? config.exam : '')
  deadline.value = known >= iso(current + 3 * dayMs) ? known : afterMonths(6)
  if (details) stage.value = stageFor(details)
  daily.value = details?.study_hours || config?.hours || 5
  const preset = studyChoices(details)
  const availability = availabilityEditor(form,{
    initial:{slots:preset.slots || config?.slots},
    startWeekly:!details?.study_hours && !config,
    defaults:()=>repeatSlots(preset.week || config?.week || studyWeek,preset.time || config?.time,Number(daily.value)),
    onChange:()=>update()
  })
  const hint = document.createElement('p')
  hint.className = 'fine'
  deadline.after(hint)
  function update() {
    hint.textContent = known && !details?.exam_date && details?.target_year && deadline.value === known
      ? 'Planning estimate only. Enter your confirmed exam date when available.' : ''
    const timing = availability.read()
    if (timing.error) {
      submit.disabled = true
      output.textContent = timing.error
      return
    }
    const hours = timing.slots ? weeklyPace(timing.slots) : Number(daily.value)
    form.querySelector('output').textContent = hours + ' ' + (hours === 1 ? 'hour' : 'hours')
    fillRange(daily)
    const target = deadline.value
    form
      .querySelectorAll('[data-months]')
      .forEach((b) =>
        b.setAttribute('aria-pressed', String(target === afterMonths(Number(b.dataset.months))))
      )
    const canGuide = hasCurated() && stage.value !== 'revision' && target >= afterMonths(12)
    guided.parentElement.hidden = !canGuide
    const match = matchSchedule(
      current,
      target,
      canGuide && guided.checked ? 'guided' : stage.value,
      hours,timing.slots
    )
    const locked = match && !hasPlanAccess(match.plan)
    submit.innerHTML = (locked?'View paid plan · '+planPrice(revisionPackage.price):'Customize this plan')+' '+icon('arrow')
    if (match && timing.slots) {
      Object.assign(match.settings,preset,timing)
    }
    if (match && timing.slots && !locked) {
      const dates = personalizedPlan({plan:match.plan,...match.settings})
      if (!dates.size) {
        submit.disabled = true
        output.textContent = 'These sessions are too short for this plan. Add time or study days, or choose a later date.'
        return
      }
      match.start = dates.keys().next().value
    }
    submit.disabled = !match || !deadline.validity.valid
    if (submit.disabled) {
      output.textContent = deadline.validity.valid
        ? 'There’s too little time to fit the revision tasks. Increase your daily study time or choose a later date.'
        : 'Choose an exam date at least three days from today.'
      return
    }
    const { plan, start, settings } = match
    const info = plans[plan]
    const condensed = settings.mode === 'start'
    const reason = condensed
      ? 'Use the remaining days for focused revision.'
      : plan === 'revision' && stage.value !== 'revision'
        ? 'Fewer than three months remain. Focus on revision.'
        : plan === 'intensive' && stage.value === 'basics' && hours >= 7
          ? 'With the basics covered, you can take the intensive track.'
          : info.about
    const detail =
      timing.slots ? ' Your weekly schedule includes '+weekTotal(timing.slots)+' across '+timing.week.length+(timing.week.length===1?' day.':' days.') :
      hours < info.hours ? ' This is a lighter daily pace than the suggested ' + info.load + '.' : ''
    const old = output.dataset.plan
    output.dataset.plan = plan
    output.innerHTML = `<div class="row">${planArt(plan)}<div><b>${info.name}</b><small>${locked?'Paid · One-time purchase':'Starts '+fmt(start)}</small></div></div>
    <p>${reason}${locked?' Request access in GateGrid. Your timetable unlocks after payment verification.':detail}</p>`
    if (old !== plan) reveal(output)
    return match
  }
  form.querySelectorAll('[data-months]').forEach(
    (b) =>
      (b.onclick = () => {
        deadline.value = afterMonths(Number(b.dataset.months))
        update()
      })
  )
  form.oninput = update
  form.onsubmit = (e) => {
    e.preventDefault()
    const choice = update()
    if (!choice) return
    if (!choice.settings.slots)
      choice.settings = { ...preset, slots:undefined, week:preset.week || studyWeek, ...choice.settings }
    choice.stage = stage.value
    openRecommendation(choice)
  }
  update()
}
function fillRange(field) {
  field.style.setProperty(
    '--fill',
    ((+field.value - +field.min) / (+field.max - +field.min)) * 100 + '%'
  )
}

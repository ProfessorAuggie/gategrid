const planArt = (id) => `<span aria-hidden="true" class="illustration ${id}"></span>`

function choosePlan() {
  const resume = config && hasPlanAccess(config.plan) ? nextStudy(config,todayUTC()) : null
  const find = `<button class="findButton row ${resume?'':'primary'}" onclick="findPlan()">${icon('compass')}Find my plan</button>`
  $('.welcomeActions').innerHTML = resume
    ? `<a class="primary row" href="#calendar">${resume.next?'Continue studying':'My timetable'} ${icon('arrow')}</a>${find}`
    : `${find}<a href="#syllabus" class="browse row">Explore syllabus ${icon('arrow')}</a>`
  const intro = $('.resumeDetails')
  intro.replaceChildren()
  intro.hidden = !resume
  $('.welcomeCopy p').hidden = !!resume
  if (resume) {
    const {next,complete,total} = resume
    const resumeButton = $('.welcomeActions a')
    intro.innerHTML = `<span class="resumeCount">${plans[config.plan].name}<strong>${complete} / ${total} tasks</strong></span>
      ${bar(100*complete/total)}<span class="nextTopic"></span>`
    intro.querySelector('.nextTopic').textContent = next
      ? 'Up next · '+fmt(next.date,{day:'numeric',month:'short'})+' · '+taskName(next.task)
      : 'All tasks completed. Revisit any day in your timetable.'
    if (next) resumeButton.onclick = () => {
      selected = next.date
      sessionStorage.selectedPlanDay = selected
    }
  }
  function paidCard(plan,title,offer) {
    const unlocked = hasPlanAccess(plan)
    const href = config?.plan===plan && unlocked ? '#calendar' : '#setup/'+plan
    return `<a class="specialCard ${plan}" href="${href}">
      ${planArt(plan)}
      <span class="planInfo">
        <strong>${title}</strong>
        <span class="planLoad">${unlocked?'Unlocked · Open timetable':offer}</span>
      </span>
      ${icon(unlocked?'arrow':'lock')}
    </a>`
  }
  $('#learn').innerHTML = `
  <div class="chooser">
    <section class="planShelf" aria-labelledby="chooseTitle">
      <div class="chooseHeading">
        <h2 id="chooseTitle">Study plans</h2>
        <button onclick="comparePlans()" aria-label="Compare plans">${icon('compare')} Compare</button>
      </div>
      <div class="planCards" role="group" aria-label="Preview a free plan">
        ${freePlanIds.map(id=>{
          const info = plans[id]
          return `<button type="button" data-plan="${id}" aria-controls="previewWeek" class="planCard ${id}">
            ${planArt(id)}
            <span class="planInfo">
              <strong>${info.duration}</strong>
              <span class="planName">${info.label}</span>
              <span class="planLoad">${icon('clock')} ${info.load}</span>
            </span>
            <span class="selectedMark" aria-hidden="true">${icon('check')}</span>
          </button>`
        }).join('')}
      </div>
      ${paidCard('revision','1 Month · Revision',planPrice(revisionPackage.price)+' one-time · Timetable only')}
      ${paidCard('original','1 Year · Curated','From ₹599 · By Vaibhav Kushwaha')}
    </section>
    <section id="previewWeek" aria-labelledby="weekTitle"></section>
  </div>
  <section class="studyTools">
    <h2>Study tools</h2>
    <div>${[
      ['path','tree','Study path','Follow the lessons in order'],
      ['practice','Practice','Quick quizzes','Test yourself by subject'],
      ['papers','layers','Past papers','Practise with official exams'],
      ['saved','Bookmarks','Saved subjects','Revisit your bookmarks']
    ].map(([target,symbol,title,help])=>`<a href="#${target}">${icon(symbol)}<span>${title}<small>${help}</small></span>${icon('next')}</a>`).join('')}</div>
  </section>`
  initWeekPreview(config?.plan)
}

function comparePlans() {
  show(
    'GATE CSE',
    'Compare study plans',
    `
  <div class="comparison">
   ${Object.entries(plans)
     .map(
       ([id, info]) => `
    <a href="#setup/${id}">
     ${planArt(id)}
     <div><strong>${info.name}${isPaidPlan(id) ? (hasPlanAccess(id)?' · Unlocked':id==='revision'?' · ₹299':' · From ₹599') : ''}</strong>
     <div>${info.audience}</div>
     <b>${info.load} suggested</b></div>
     ${icon('arrow')}
    </a>`
     )
     .join('')}
  </div>
  <p class="fine">Select a plan to adjust your dates, study days and hours. Timetables are saved separately for each plan.</p>`
  )
}

// A pending custom week must be validated against the current plan dates.
function updateWeekBounds(field, draft) {
  const bounds = studyDates({...draft,week:studyWeek,slots:null,pauseFrom:'',pauseTo:''})
  if (!bounds.length) return
  field.min = iso(mondayOf(bounds[0]))
  field.max = iso(mondayOf(bounds.at(-1))+6*dayMs)
}

function setup(plan) {
  if (!canPlan()) return plannerLogin(plan)
  if (!hasPlanAccess(plan)) return paidGate(plan)
  const saved = savedPlan(plan)
  const info = plans[plan]
  // A student signing in from a guest preview may already have a custom week.
  if (saved && recommendedSettings?.sample) recommendedSettings = undefined
  const preference = recommendedSettings?.plan === plan ? recommendedSettings.settings : saved || studyChoices(studentDetails)
  const week = preference?.week || saved?.week || studyWeek
  const focus = preference?.focus || saved?.focus || []
  const stage = recommendedSettings?.plan === plan ? recommendedSettings.stage : ''
  const tentative = recommendedSettings?.plan === plan && recommendedSettings.tentative
  recommendedSettings = undefined
  const back = preference?.mode === 'exam'
  const weekdaysInOrder = [1, 2, 3, 4, 5, 6, 0]
  const fromCalendar = config?.plan === plan
  $('#learn').innerHTML = `
 <div class="setupPage">
  <a class="row backLink" href="${fromCalendar ? '#calendar' : '#plans'}">${icon('back')}${fromCalendar ? 'My timetable' : 'Study plans'}</a>
  <div class="setupHeading">
   ${planArt(plan)}
   <div>
    <div class="stage">${info.name}</div>
    <h1>${fromCalendar ? 'Edit your timetable' : 'Customize your timetable'}</h1>
   </div>
  </div>
  ${
    plan === 'original'
      ? `<div class="curation">
    <strong>Curated by Vaibhav Kushwaha</strong>
    ${adminAccess?'':'<a href="#plan-request" class="packageLink">My package &amp; resources →</a>'}
    <p>Follow the original 328-day topic sequence and nine revision and test rounds. GateGrid adds 37 days of final practice from the standard annual plan. Your dates and hours set the pace.</p>
   </div>`
      : ''
  }
  <form id="setup">
   <article class="preferences">
    <div class="row editorTitle">${icon('tune')}<h2>Study schedule</h2>
      <button class="jumpPreview" type="button">Preview ${icon('chevron')}</button></div>
    <fieldset>
     <legend>Plan around</legend>
     <div class="anchorMode">
      <label><input type="radio" name="mode" value="start" ${back ? '' : 'checked'}><span>Start date</span></label>
      <label><input type="radio" name="mode" value="exam" ${back ? 'checked' : ''}><span>Exam date</span></label>
     </div>
    </fieldset>
    <div class="dateFields">
      <label>Start date<input type="date" name="start" min="1901-01-01" max="9998-12-31" required></label>
      <label>Finish by <span>(optional)</span><input type="date" name="finish" min="1901-01-01" max="9999-12-31"></label>
      <label>Exam date<input type="date" name="exam" min="1902-01-01" max="9999-12-31" required></label>
    </div>
    <p class="fine" id="modeHint"></p>
    <div data-availability></div>
    <div data-uniform>
    <fieldset>
     <legend>Study days</legend>
     <div class="weekShortcuts"><button type="button" data-days="5">Weekdays</button>
       <button type="button" data-days="7">Every day</button></div>
     <div class="week">${weekdaysInOrder
       .map(
         (d) => `
       <label><input type="checkbox" name="week" value="${d}" ${week.includes(d) ? 'checked' : ''}><span>${weekdays[d]}</span></label>`
       )
       .join('')}
     </div>
    </fieldset>
    <div class="dateFields">
     <label>Daily study time
      <select name="hours" required>${Array.from({ length: 23 }, (_, i) => 1 + i / 2)
        .map((n) => `<option value="${n}">${n} ${n === 1 ? 'hour' : 'hours'}</option>`)
        .join('')}
      </select>
     </label>
     <label>Start studying at<input name="time" type="time" required></label>
    </div>
    </div>
    <p class="fine">We suggest ${info.load} for this plan. Your daily time includes 10-minute breaks between focus blocks. Full mock exams stay uninterrupted.</p>
    <details class="planBreak" ${preference?.pauseFrom ? 'open' : ''}>
      <summary>Study break (optional)</summary>
      <div class="dateFields">
        <label>First day off<input type="date" name="pauseFrom" min="2000-01-01" max="9999-12-31"></label>
        <label>Last day off<input type="date" name="pauseTo" min="2000-01-01" max="9999-12-31"></label>
      </div>
    </details>
    ${focus.length ? '<label class="focusChoice"><input type="checkbox" name="focus" checked> Give extra time to ' +
      subjects.filter((_, i) => focus.includes(i)).map(row => row[0]).join(', ') + '</label>' : ''}
   </article>
   <article class="previewPanel">
    <div class="row previewTitle">${icon('calendar')}<h2>Timetable preview</h2>
     <button class="jumpPreview" type="button">Edit ${icon('chevron')}</button></div>
    <div id="estimate" aria-live="polite"></div>
    <button class="primary" type="submit">${saved ? 'Save timetable' : 'Create timetable'} ${icon('arrow')}</button>
    <p class="fine saveText">${saved ? 'Matching tasks keep their progress.' : 'Saved to your account. You can edit your plan anytime.'}</p>
   </article>
  </form>
 </div>`
  const form = $('#setup')
  form.dataset.stage = stage || ''
  for (const button of form.querySelectorAll('.jumpPreview')) {
    button.onclick = () => {
      const target = form.querySelector(button.closest('.preferences') ? '.previewPanel' : '.preferences')
      target.tabIndex = -1
      target.focus({preventScroll:true})
      target.scrollIntoView({block:'start',behavior:motionEnabled()?'smooth':'instant'})
    }
  }
  const fields = form.elements
  fields.start.value = preference?.start || iso(todayUTC())
  fields.exam.value = preference?.exam || ''
  fields.finish.value = preference?.finish || ''
  fields.hours.value = preference?.slots ? info.hours : preference?.hours || info.hours
  fields.time.value = preference?.time || saved?.time || '08:00'
  fields.pauseFrom.value = preference?.pauseFrom || ''
  fields.pauseTo.value = preference?.pauseTo || ''

  let sampleIndex = 0
  const availability = availabilityEditor(form,{
    initial:preference, exceptions:true, startWeekly:!saved && !preference?.hours && !preference?.time,
    defaults:()=>repeatSlots(Array.from(form.querySelectorAll('[name=week]:checked'),box=>Number(box.value)),
      fields.time.value,Number(fields.hours.value)),
    onChange:()=>{sampleIndex=0; estimate()}
  })
  form.querySelectorAll('[data-days]').forEach(
    (button) =>
      (button.onclick = () => {
        Array.from(fields.week).forEach((box, i) => (box.checked = i < Number(button.dataset.days)))
        estimate()
      })
  )

  function estimate() {
    const backwards = fields.mode.value === 'exam'
    for (const name of ['start', 'finish', 'exam']) {
      const field = fields[name]
      field.parentElement.hidden = field.disabled = backwards !== (name === 'exam')
    }
    $('#modeHint').textContent = backwards
      ? 'Your plan counts back from the day before your exam.'
      : 'Leave the finish date blank for the full plan, or set an earlier deadline.'
    const out = $('#estimate')
    const submit = form.querySelector('[type=submit]')
    submit.disabled = true
    function invalid(message) {
      out.innerHTML = `<p class="unavailable">${message}</p>`
    }
    const timing = availability.read()
    if (timing.error) return invalid(timing.error)
    const data = new FormData(form)
    const draft = {
      version: 2,
      plan,
      mode: fields.mode.value,
      start: data.get('start'),
      finish: data.get('finish'),
      exam: data.get('exam'),
      hours: Number(data.get('hours')),
      time: data.get('time'),
      week: data.getAll('week').map(Number),
      ...timing,
      pauseFrom: fields.pauseFrom.value, pauseTo: fields.pauseTo.value,
      focus: fields.focus?.checked ? focus : []
    }
    const dateField = form.querySelector('.weekDate')
    if (timing.slots) {
      updateWeekBounds(dateField,draft)
      if (!dateField.validity.valid) return invalid('Choose a date within your plan for the custom week.')
    }
    if (!form.checkValidity()) return invalid('Enter a valid date and study time to preview your plan.')
    if ((draft.pauseFrom || draft.pauseTo) && (!draft.pauseFrom || !draft.pauseTo || draft.pauseTo < draft.pauseFrom))
      return invalid('Choose both break dates in order. For one day off, use the same date twice.')
    if (!draft.week.length) return invalid('Select at least one study day.')
    if (draft.finish && draft.finish <= draft.start)
      return invalid('Choose a finish date after your start date.')
    if (!timing.slots && timeInMinutes(draft.time) + draft.hours * 60 > 1440)
      return invalid('Your study session runs past midnight. Start earlier or choose fewer hours.')
    const keepCatchUp = saved?.catchUp && sameCatchUpSchedule(saved,draft)
    if (keepCatchUp) Object.assign(draft,{catchUp:saved.catchUp})
    const days = makePlan(draft)
    if (!days.size)
      return invalid(
        'There isn’t enough time to fit the activities. Add study days or hours, or choose a later finish date.'
      )
    const dates = [...days.keys()]
    const tasks = [...days.values()].flat()
    const count = tasks.filter((t) => t.title === 'Full mock').length
    const first = dates.find((d) => days.get(d).length)
    const busy = dates.filter((d) => days.get(d).length).length
    const short = (timeOf(tasks)+pauseMinutes(tasks))/60 < info.hours * (plan === 'original' ? 365 : info.days) * 0.65
    const warnings = []
    if (saved?.catchUp && !keepCatchUp)
      warnings.push('Changing your schedule will recalculate the dates of rescheduled tasks. Matching checkmarks stay saved.')
    if (tentative && (draft.exam === preference.exam || draft.finish === preference.finish && draft.finish))
      warnings.push('1 February is an estimate. Check the official exam date before saving.')
    if (first < todayUTC())
      warnings.push(
        'This plan starts in the past. Adjust your dates or choose a shorter plan to start later.'
      )
    if (short) warnings.push('This is a condensed schedule. Allow extra time for difficult topics.')
    if (tasks.some(t=>t.id.endsWith('-mock') && t.title!=='Full mock'))
      warnings.push('Short timed papers replace mocks when a three-hour paper and review cannot fit.')
    if (timing.slots) {
      const unused = Object.keys(timing.specialWeeks).some(d=>d<dateField.min || d>dateField.max)
      if (unused) warnings.push('A custom week is outside this plan’s dates. It will have no effect.')
    }
    const keepPhasesOpen = out.querySelector('details')?.open
    out.innerHTML = `
    <div class="period">${fmt(dates[0])} – ${fmt(dates.at(-1))}</div>
    <div class="planNumbers">
     <div><strong>${busy}</strong>Study days</div>
     <div><strong>${hours(timeOf(tasks))}</strong>Study time</div>
     <div><strong>${count}</strong>Full mocks</div>
    </div>
    <p class="fine">${hours(pauseMinutes(tasks)) || '0m'} of breaks included · ${hours(timeOf(tasks)+pauseMinutes(tasks))} total</p>
    <div class="sampleNav">
      <div><h3 id="sampleTitle"></h3><span id="sampleDate"></span></div>
      <div class="row"><button type="button" class="tool" id="sampleBack" aria-label="Previous study day">${icon('previous')}</button>
      <button type="button" class="tool" id="sampleNext" aria-label="Next study day">${icon('next')}</button></div>
    </div>
    <div class="sampleBar"></div>
    <div class="sample${timing.slots?' exactTimes':''}"></div>
    ${warnings.map((w) => `<p class="warning">${w}</p>`).join('')}
    <details><summary>View study phases</summary>${phases(days)}</details>`
    if (keepPhasesOpen) out.querySelector('details').open = true
    const studyDays = dates.filter((d) => days.get(d).length)
    if (timing.slots && availability.monday) {
      const position = studyDays.findIndex(d=>iso(mondayOf(d))===availability.monday)
      if (position>=0) sampleIndex = position
    }
    sampleIndex = Math.min(sampleIndex, studyDays.length - 1)
    const renderSample = () => {
      const date = studyDays[sampleIndex]
      const rows = sessionRows(days.get(date))
      const dayWindows = timing.slots ? slotsOn(draft,date) : []
      $('#sampleBack').disabled = sampleIndex === 0
      $('#sampleNext').disabled = sampleIndex === studyDays.length - 1
      $('#sampleTitle').textContent = 'Study day ' + (sampleIndex + 1) + ' of ' + studyDays.length
      $('#sampleDate').textContent = fmt(date, {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      })
      if (dayWindows.length)
        $('#sampleDate').textContent += ' · '+dayWindows.map(([a,b])=>clockTime(a)+'–'+clockTime(b)).join(' / ')
      $('.sampleBar').innerHTML = rows
        .filter((t) => t.minutes)
        .map(
          (t) =>
            `<i class="${t.type}" style="flex:${t.minutes}" title="${taskName(t)} · ${hours(t.minutes)}"></i>`
        )
        .join('')
      $('.sample').innerHTML = rows
        .map(
          (t) =>
            `<div class="${t.type === 'Break' ? 'breakSample' : ''}"><i class="${t.type}"></i><time>${t.startTime === undefined ? 'Reminder' : clockTime(t.startTime)+(timing.slots?' – '+clockTime(t.startTime+t.minutes):'')}</time><span>${taskName(t)}</span><b>${hours(t.minutes)}</b></div>`
        )
        .join('')
      reveal($('.sample'))
      moveElement($('.sampleBar'), [{ scale: '0 1' }, { scale: '1 1' }], 460)
    }
    $('#sampleBack').onclick = () => {
      sampleIndex--
      renderSample()
    }
    $('#sampleNext').onclick = () => {
      sampleIndex++
      renderSample()
    }
    renderSample()
    out.querySelectorAll('.planNumbers strong').forEach((el) => feedback(el, true))
    submit.disabled = false
    return { draft, dates }
  }
  form.oninput = estimate
  form.onsubmit = async (e) => {
    e.preventDefault()
    if (!canPlan()) return plannerLogin(plan)
    if (isPaidPlan(plan)) {
      const approved = await refreshPaidPlan(plan)
      if (!form.isConnected || !canPlan()) return
      if (!approved) return paidGate(plan)
    }
    const preview = estimate()
    if (!preview) return
    const { draft, dates } = preview
    preserveRestDays()
    if (config) profile.saved[config.plan] = config
    config = { ...draft, checked: saved?.checked || {} }
    saveTimetable()
    selected =
      fromCalendar && dates.includes(selected)
        ? selected
        : dates.includes(todayUTC())
          ? todayUTC()
          : dates[0]
    sessionStorage.selectedPlanDay = selected
    // An unusable saved schedule opens this form directly on the calendar route.
    if (location.hash === '#calendar') route()
    else location.hash = 'calendar'
  }
  estimate()
}

function phases(days) {
  const ranges = new Map()
  for (const [date, tasks] of days) {
    for (const t of tasks) {
      const group = t.extension
        ? 'Final practice and mocks'
        : t.c != null
          ? t.title.includes('Round')
            ? 'Revision and tests · ' + t.title.split(' · ')[1]
            : courses[t.c][0]
          : t.group
      if (!group || group === 'Weekly review') continue
      if (!ranges.has(group)) ranges.set(group, [date, date])
      ranges.get(group)[1] = date
    }
  }
  const day = (d) => fmt(d, { day: 'numeric', month: 'short' })
  return `<ol class="phases">${Array.from(
    ranges,
    ([title, [start, end]]) =>
      `<li><b>${day(start)}${start === end ? '' : ' – ' + day(end)}</b>${title}</li>`
  ).join('')}</ol>`
}

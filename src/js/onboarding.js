const profileSteps = ['About you','Academics','GATE goals','Preparation','Study time']
const profileArt = ['annual','structured','original','intensive','revision']
const regions = ('Andhra Pradesh|Arunachal Pradesh|Assam|Bihar|Chhattisgarh|Goa|Gujarat|Haryana|Himachal Pradesh|' +
  'Jharkhand|Karnataka|Kerala|Madhya Pradesh|Maharashtra|Manipur|Meghalaya|Mizoram|Nagaland|Odisha|Punjab|' +
  'Rajasthan|Sikkim|Tamil Nadu|Telangana|Tripura|Uttar Pradesh|Uttarakhand|West Bengal|' +
  'Andaman and Nicobar Islands|Chandigarh|Dadra and Nagar Haveli and Daman and Diu|Delhi|Jammu and Kashmir|' +
  'Ladakh|Lakshadweep|Puducherry').split('|').sort().concat('Outside India')
const profileLabels = {
  student_status:'Current status', region:'State or union territory', degree:'Degree',
  academic_year:'Year of study', branch:'Branch', goal:'Main goal', attempt:'GATE attempt',
  rank_goal:'Target rank', exam_date:'Exam date', gate_marks:'Previous GATE marks',
  stage:'Preparation level', coverage:'Syllabus covered', mock_marks:'Latest mock marks',
  strong_subjects:'Strong subjects', weak_subjects:'Focus subjects', study_hours:'Daily study time',
  start_time:'Start studying at', study_days:'Study days', weekly_slots:'Weekly times', study_language:'Preferred language',
  learning_style:'How you learn best', pause_from:'First day off', pause_to:'Last day off'
}
const studyTimes = {Morning:'07:00',Afternoon:'13:00',Evening:'17:00',Night:'20:00'}

function profileDraft(user, saved, timetable, finderStage, completed) {
  const values = { ...saved, ...profileValues(user, saved) }
  // Keep any answers the student cleared blank when editing later.
  if (saved?.onboarded) return values
  const inferred = { beginner:'Beginner', basics:'Intermediate', revision:'Revision' }
  values.stage ||= inferred[finderStage] || null
  values.weekly_slots ??= timetable?.slots || null
  values.study_hours ??= timetable?.slots ? null : timetable?.hours || null
  values.start_time ??= timetable?.slots ? null : timetable?.time || null
  values.study_days ??= timetable?.week || null
  values.pause_from ??= timetable?.pauseFrom || null
  values.pause_to ??= timetable?.pauseTo || null
  const exam = timetable?.mode === 'start' ? '' : timetable?.exam
  if (exam && (!values.target_year || Number(exam.slice(0,4)) === values.target_year))
    values.exam_date ||= exam
  if (values.exam_date) values.target_year ||= Number(values.exam_date.slice(0,4))
  if (completed > 0) values.coverage ??= completed
  return values
}

function studentQuestions(values) {
  // Only fixed labels, numeric years and built-in options go into markup.
  const field = (name, type, attrs = '', title = profileLabels[name]) =>
    `<label>${title}<input name="${name}" type="${type}" ${attrs}></label>`
  const dropdown = (name, options, title = profileLabels[name], empty = 'Choose') =>
    `<label>${title}<select name="${name}"><option value="">${empty}</option>${options.map(o=>`<option>${o}</option>`).join('')}</select></label>`
  const choices = (name, options) =>
    `<fieldset><legend>${profileLabels[name]}</legend><div class="answerChips">${options.map(o=>
      `<label><input type="checkbox" name="${name}" value="${o}"><span>${o}</span></label>`).join('')}</div></fieldset>`
  const year = new Date().getFullYear()
  const years = Array.from({length:7}, (_,i)=>year+i)
  if (Number.isInteger(values.target_year) && !years.includes(values.target_year)) years.push(values.target_year)
  const marks = 'min="-34" max="100" step="0.01" placeholder="Out of 100"'
  const date = 'min="2000-01-01" max="9998-12-31"'
  return [
    `<p>Only your name is required. You can edit everything later. Your answers are visible to you and GateGrid admins. <a href="privacy.html" target="_blank" rel="noopener">Privacy policy</a></p>
      ${field('full_name','text','required autocomplete="name" maxlength="80" placeholder="Your name"','Full name')}
      <div class="introPair">${dropdown('target_year',years.sort(),'Target GATE year','Undecided')}
        ${dropdown('region',regions)}</div>
      ${choices('student_status',['Student','Working professional','Full-time aspirant'])}`,
    `<p>Tell us where you are in your studies. This planner covers the GATE CSE syllabus.</p>
      ${field('college','text','autocomplete="organization" maxlength="120" placeholder="Your institution"','College or university')}
      <div class="introPair">${dropdown('degree',['B.Tech','B.E.','BCA','MCA','M.Tech','B.Sc.','M.Sc.','Other'])}
      ${dropdown('academic_year',['1st year','2nd year','3rd year','4th year','5th year','Graduated'])}</div>
      ${choices('branch',['CSE','IT','ECE','EE','ME','Civil','AI & Data Science','Other'])}`,
    `<p>If you know your exact exam date, add it here so we can keep that day free.</p>
      ${choices('goal',['IIT','NIT','PSU','Research','Other'])}
      <div class="introPair">${dropdown('attempt',['First','Second','Third or more'])}
        ${dropdown('rank_goal',['Top 100','Top 500','Top 1,000','Top 5,000','Qualify'])}</div>
      <div class="introPair">${field('exam_date','date',date)}
        ${field('gate_marks','number',marks)}</div>`,
    `${choices('stage',['Beginner','Intermediate','Revision'])}
      <div class="introPair">${field('coverage','number','min="0" max="100" step="1" placeholder="0–100"','Syllabus covered (%)')}
        ${field('mock_marks','number',marks)}</div>
      <p class="introNote">Update these numbers anytime to track progress. Clearing a saved number removes its history.</p>
      <details class="subjectChoices"><summary>Strong and weak subjects <span id="markedCount"></span></summary>
        <p>Choose one rating per subject. Focus topics get more time on shared study days.</p>
        ${subjects.map(([title],i)=>`<div class="subjectChoice"><span>${title}</span>
          <div class="answerChips">${['Strong','Weak'].map(tag=>`<label><input type="checkbox" name="subject_${i}" aria-label="${title} · ${tag}" value="${tag}"><span>${tag}</span></label>`).join('')}</div></div>`).join('')}
      </details>`,
    `<p class="introNote">Your daily time includes 10-minute breaks between focus blocks.</p>
      <div data-availability></div>
      <div data-uniform class="introUniform">
      <div class="introPair"><label>Daily study time<select name="study_hours"><option value="">Suggest hours</option>
        ${Array.from({length:23},(_,i)=>1+i/2).map(n=>`<option value="${n}">${n} ${n===1?'hour':'hours'}</option>`).join('')}</select></label>
      ${field('start_time','time')}</div>
      <div class="timeShortcuts">${Object.keys(studyTimes).map(key=>`<button type="button" data-period="${key}">${key}</button>`).join('')}</div>
      <fieldset><legend>Weekly days off</legend><div class="answerChips offDays">${studyWeek.map(i=>
        `<label><input name="rest" type="checkbox" value="${i}"><span>${weekdays[i]}</span></label>`).join('')}</div></fieldset>
      </div>
      <div class="introPair">${dropdown('study_language',['English','Hindi','Hinglish','Other'])}
        ${dropdown('learning_style',['Videos','Notes','Practice questions','Mixed'])}</div>
      <details class="introBreak" ${values.pause_from?'open':''}><summary>Break for exams or work</summary>
        <div class="introPair">${field('pause_from','date',date)}${field('pause_to','date',date)}</div>
      </details>`
  ]
}

function populateQuestions(form, values) {
  for (const field of form.querySelectorAll('[name]')) {
    const key = field.name
    if (key === 'rest') field.checked = !!values.study_days && !values.study_days.includes(+field.value)
    else if (key.startsWith('subject_')) {
      const ids = field.value === 'Strong' ? values.strong_subjects : values.weak_subjects
      field.checked = !!ids?.includes(+key.slice(8))
    } else if (field.type === 'checkbox') field.checked = values[key] === field.value
    else field.value = values[key] ?? ''
  }
}

function answersFromForm(form, availability = null) {
  const data = new FormData(form)
  const row = { full_name:cleanField(data.get('full_name')), college:cleanField(data.get('college')) || null,
    target_year: Number(data.get('target_year')) || null, onboarded:true }
  for (const name of Object.keys(profileLabels)) row[name] = data.get(name) || null
  for (const key of ['coverage','mock_marks','gate_marks','study_hours'])
    if (row[key] !== null) row[key] = Number(row[key])
  const rest = data.getAll('rest').map(Number)
  row['study_days'] = rest.length ? studyWeek.filter(day => !rest.includes(day)) : null
  row['weekly_slots'] = availability?.slots || null
  if (availability?.slots) {
    row['study_days'] = availability.week
    row['study_hours'] = row['start_time'] = null
  }
  for (const type of ['Strong','Weak']) {
    const chosen = subjects.map((_,i)=>i).filter(i => data.get('subject_' + i) === type)
    row[type.toLowerCase() + '_subjects'] = chosen.length ? chosen : null
  }
  if (row['exam_date']) row.target_year ||= Number(row['exam_date'].slice(0,4))
  return row
}

async function storeAnswers(values) {
  if (!accountUser || switchingStudent) throw Error('Sign in again')
  if (profile?.preview) {
    sessionStorage.setItem('gategridTestDetails-' + accountUser.id, JSON.stringify(values))
    return values
  }
  const { data, error } = await accountClient.from('gategrid_profiles')
    .upsert({...values, user_id:accountUser.id}, { onConflict:'user_id' }).select(profileColumns).single()
  if (error || !data) throw Error('Profile save failed')
  return data
}

function editProfile(welcome = false) {
  if (!accountUser || switchingStudent || studentDetails === undefined) return
  const test = profile?.preview
  const percent = Math.round(100 * counts.reduce((sum,_,i)=>sum+done(i),0) / total)
  const values = profileDraft(test ? {} : accountUser, studentDetails, plannerDefaults(), $('#setup')?.dataset.stage, percent)
  const pages = studentQuestions(values)
  show(test ? 'Student test · Only in this tab' : 'Student profile', profileSteps[0],
    `<form id="profileForm" novalidate>
      <div class="introRail" aria-label="Profile steps">${profileSteps.map((step,i)=>
        `<button type="button" data-step="${i}" aria-label="Step ${i+1} · ${step}"><span></span></button>`).join('')}</div>
      ${pages.map((html,i)=>`<section class="introPage" data-page="${i}" hidden>${html}</section>`).join('')}
      <p id="introError" role="alert" hidden></p>
      <div class="introActions">
        <button type="button" class="introBack"></button>
        <button type="submit" class="primary"></button>
      </div>
      <button type="button" class="quickSave">Save &amp; see my plan</button>
    </form>`)
  const form = $('#profileForm')
  const fields = form.elements
  const error = $('#introError')
  const steps = Array.from(form.querySelectorAll('.introPage'))
  const progress = Array.from(form.querySelectorAll('[data-step]'))
  const back = form.querySelector('.introBack')
  const advance = form.querySelector('[type=submit]')
  const quick = form.querySelector('.quickSave')
  let current = 0
  populateQuestions(form, values)
  const availability = availabilityEditor(form,{
    initial:{slots:values.weekly_slots}, optional:true,
    startWeekly: !values.study_hours && !values.start_time && !values.study_days,
    defaults: () => repeatSlots(
      fields.study_hours.value || fields.start_time.value || values.study_days
        ? studyWeek.filter(day=>!form.querySelector('[name=rest][value="'+day+'"]').checked) : [],
      fields.start_time.value, Number(fields.study_hours.value)),
    onChange:()=>{error.hidden=true}
  })

  function refresh() {
    const n = form.querySelectorAll('.subjectChoice input:checked').length
    $('#markedCount').textContent = n ? n + ' selected' : 'Optional'
    for (const button of form.querySelectorAll('[data-period]'))
      button.setAttribute('aria-pressed', String(studyTimes[button.dataset.period] === fields.start_time.value))
  }
  function renderStep(index) {
    const direction = index >= current ? 1 : -1
    current = index
    const title = $('#dialogTitle')
    title.innerHTML = `<span><small>Step ${index+1} of ${steps.length}</small>${profileSteps[index]}</span>${planArt(profileArt[index])}`
    steps.forEach((step,i)=>{ step.hidden = index !== i })
    progress.forEach((button,i)=>{
      button.classList.toggle('filled', i <= index)
      button.setAttribute('aria-current', index === i ? 'step' : 'false')
    })
    back.textContent = index ? 'Back' : welcome ? 'Maybe later' : 'Cancel'
    advance.innerHTML = (index === steps.length-1 ? 'Save &amp; see my plan' : 'Next') + icon('arrow')
    quick.hidden = index === steps.length-1
    quick.textContent = welcome ? 'Skip remaining questions' : 'Save changes'
    error.hidden = true
    refresh()
    modal.scrollTop = 0
    title.tabIndex = -1
    title.focus({preventScroll:true})
    moveElement(steps[index], [{opacity:.3,translate:(direction*18)+'px 0'},{opacity:1,translate:'0 0'}],270)
  }

  function warn(index, field, text) {
    if (index !== current) renderStep(index)
    error.hidden = false
    error.textContent = text
    const box = field?.closest('details')
    if (box) box.open = true
    field?.focus()
    return false
  }
  function valid(index) {
    for (const field of steps[index].querySelectorAll('input, select'))
      if (!field.validity.valid) return warn(index,field,field.validationMessage)
    if (index === 0 && !cleanField(fields.full_name.value))
      return warn(0,fields.full_name,'Enter your name to save your profile.')
    if (index === 2 && fields.exam_date.value && fields.target_year.value &&
        !fields.exam_date.value.startsWith(fields.target_year.value+'-'))
      return warn(2,fields.exam_date,'Choose a date in your target year or change the year in step 1.')
    if (index === 4) {
      const timing = availability.read()
      if (timing.error) return warn(4,form.querySelector('.weekIssue'),timing.error)
      if (!availability.enabled && form.querySelectorAll('[name=rest]:checked').length === 7)
        return warn(4,fields.rest[0],'Leave at least one day for study.')
      if (!availability.enabled && fields.start_time.value && timeInMinutes(fields.start_time.value) + Number(fields.study_hours.value || 1)*60 > 1440)
        return warn(4,fields.start_time,'Choose an earlier start or fewer hours to finish by midnight.')
      const from = fields.pause_from.value, to = fields.pause_to.value
      if ((from || to) && (!from || !to || from > to))
        return warn(4,fields.pause_from,'Choose both break dates in order. For one day, use the same date twice.')
    }
    return true
  }

  async function save(showPlan) {
    if (form.inert || switchingStudent) return
    for (let i=0; i<steps.length; i++) if (!valid(i)) return
    const answers = answersFromForm(form,availability.read())
    form.inert = true
    form.setAttribute('aria-busy','true')
    const oldLabel = advance.innerHTML
    advance.textContent = 'Saving…'
    try {
      const saved = await storeAnswers(answers)
      if (switchingStudent) return
      studentDetails = saved
    } catch {
      return warn(current,null,'Couldn’t save your answers. Check your connection and try again.')
    } finally {
      form.inert = false
      form.removeAttribute('aria-busy')
      advance.innerHTML = oldLabel
    }
    if (page === 'home') studyHome()
    if (page === 'admin') {
      $('#adminRefresh')?.click()
      if ($('#insights') && !$('#insights').hidden) showInsights($('#insights'))
    }
    if (!form.isConnected || !modal.open) return
    if (showPlan) profileRecommendation()
    else {
      accountPage()
      if ($('#accountStatus')) $('#accountStatus').textContent = 'Profile saved'
    }
  }

  form.oninput = event => {
    const input = event.target
    if (input.type === 'checkbox' && input.name !== 'rest' && input.checked)
      for (const peer of fields[input.name]) if (peer !== input) peer.checked = false
    error.hidden = true
    refresh()
  }
  for (const button of form.querySelectorAll('[data-period]')) button.onclick = () => {
    fields.start_time.value = studyTimes[button.dataset.period]
    error.hidden = true
    refresh()
  }
  progress.forEach((button,i)=>{
    button.onclick = () => { if (i < current || valid(current)) renderStep(i) }
  })
  back.onclick = () => current ? renderStep(current-1) : welcome ? modal.close() : accountPage()
  quick.onclick = () => save(welcome)
  form.onsubmit = event => {
    event.preventDefault()
    if (!valid(current)) return
    if (current === steps.length-1) return save(true)
    renderStep(current+1)
  }
  renderStep(0)
}

function profileRecommendation(guided = false) {
  const details = studentDetails
  const today = todayUTC()
  const match = recommendProfile(details, today, guided)
  const info = match && plans[match.plan]
  if (match?.locked) {
    show('Recommended plan',info.name,`<div id="profileMatch">
      <div class="matchHero row">${planArt(match.plan)}
        <div><h3>${planPrice(revisionPackage.price)} one-time</h3><p>Revision timetable only</p></div>
      </div>
      <p>${info.about} Request access now and pay after approval. The timetable unlocks after the admin verifies payment.</p>
      <button class="primary row" id="generatePlan">View paid plan ${icon('arrow')}</button>
      <div class="row matchFooter"><button type="button" id="adjustProfile">Edit answers</button>
        <a href="#plans">See free plans</a></div>
    </div>`)
    $('#generatePlan').onclick = () => openRecommendation(match)
    $('#adjustProfile').onclick = () => editProfile()
    return
  }
  const scheduleStats = !match ? [] : match.settings.slots
    ? [[match.days,'Study days'],[weekTotal(match.settings.slots),'Per week'],[match.settings.week.length,'Days a week']]
    : [[match.days,'Study days'],[match.settings.hours+' h','Per day'],[clockTime(timeInMinutes(match.settings.time)),'Start time']]
  show(profile?.preview ? 'Student test · Only in this tab' : 'Student profile', match ? 'Your recommended plan' : 'Let’s adjust your schedule',
    `<div id="profileMatch">
      ${match ? `<div class="matchHero row">${planArt(match.plan)}<div>
        <h3>${info.name}</h3><p>Starts ${fmt(match.start)}</p></div></div>
        <div class="matchStats">${scheduleStats.map(([v,label])=>
          `<div><strong>${v}</strong>${label}</div>`).join('')}</div>
        ${match.settings.slots ? '<p class="introNote">'+weekSummary(match.settings.slots)+'</p>' : ''}
        <p id="matchReason"></p>
        <p id="focusNote"></p>
        ${match.tentative ? '<p class="introNote">We used 1 February as a planning estimate. Confirm the actual date before saving your timetable.</p>' : ''}
        ${info.months === 12 && hasCurated() ? `<button type="button" class="swapCourse">${guided?'Use the standard sequence':'Try Vaibhav’s curated sequence'}</button>` : ''}
        <p class="introNote">Review the dates and tasks next. Your saved timetable stays unchanged until you confirm.</p>
        <button class="primary row" id="generatePlan">Generate my study plan ${icon('arrow')}</button>`
      : '<p>There’s too little space for this schedule. Check your exam date, hours, days off and study break. You can change your answers or use the plan finder.</p><button class="primary" id="chooseAgain">Find my plan</button>'}
      <div class="row matchFooter"><button type="button" id="adjustProfile">Edit answers</button>
        <button type="button" id="doneProfile">Done</button></div>
    </div>`)
  if (match) {
    const limited = match.plan === 'revision' && stageFor(details) !== 'revision'
    const reason = limited ? 'With less than three months left, focus on revision and practice papers.' : info.about
    const pace = match.settings.hours < info.hours
      ? ' Your daily limit is below the suggested ' + info.load + '. Expect shorter practice sessions.' : ''
    $('#matchReason').textContent = reason + pace
    if (details.weak_subjects?.length)
      $('#focusNote').textContent = 'Extra time on shared study days for ' +
        details.weak_subjects.map(i=>subjects[i][0]).join(', ') + '.'
    if ($('.swapCourse')) $('.swapCourse').onclick = () => profileRecommendation(!guided)
    $('#generatePlan').onclick = () => openRecommendation(match)
  } else $('#chooseAgain').onclick = findPlan
  $('#adjustProfile').onclick = () => editProfile()
  $('#doneProfile').onclick = () => modal.close()
}

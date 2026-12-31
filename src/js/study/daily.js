// Keep personal dashboard settings separate from profile answers and plan dates.
// A saved timetable supplies its own time target, including deliberate days off.
function readDailyGoals(raw) {
  const result = {}
  if (activityDate(raw?.exam) && raw.exam>='1901-01-01' && raw.exam<='9998-12-31') result.exam = raw.exam
  if (Number.isInteger(raw?.minutes) && raw.minutes>0 && raw.minutes<=1440) result.minutes = raw.minutes
  return Object.keys(result).length ? result : undefined
}

function dailyExam(today,goals,details,schedule) {
  const profileDate = details?.exam_date
  const planDate = schedule?.mode==='exam' ? schedule.exam : null
  // A target year alone is not an exam date. A timetable may have been built
  // using the planner's tentative 1 February boundary.
  const sources = [
    {date:profileDate,source:'profile'},
    {date:planDate,source:planDate?.endsWith('-02-01')?'estimate':'timetable'}
  ].filter(item=>activityDate(item.date))
  const automatic = sources.find(item=>Date.parse(item.date)>=today) || sources[0]
  const chosen = goals?.exam ? {date:goals.exam,source:'dashboard'} : automatic
  if (!chosen) return {date:null,days:null,source:null,automatic}
  const date = Date.parse(chosen.date)
  return {date,days:(date-today)/dayMs,source:chosen.source,automatic}
}

function dailyFocus(today,planDays,goals,history,live) {
  const actual = studyDuration(history,live,today)
  const tasks = planDays?.get(today) || []
  const minutes = planDays ? timeOf(tasks) : goals?.minutes || 0
  const target = minutes*60000
  const percent = target ? Math.min(100,Math.floor(100*actual/target)) : null
  const remaining = Math.max(0,Math.ceil((target-actual)/60000))
  const label = target ? remaining ? hours(remaining)+' left' : 'Goal reached' :
    !planDays ? 'Set a daily goal' : tasks.length ? 'Untimed tasks' : 'No tasks today'
  return {actual,minutes,percent,label}
}

function dailyExamLabel(exam) {
  if (exam.date===null) return 'Set a date'
  if (exam.days<0) return 'Date passed'
  if (!exam.days) return exam.source==='estimate'?'Today':'Exam today'
  return exam.days.toLocaleString('en-IN')+(exam.days===1?' day':' days')
}

function initDailyPanel(day) {
  const panel = $('#dailyPanel')
  const goals = state.dailyGoals
  const days = agenda
  const exam = dailyExam(day,goals,canPlan()?studentDetails:null,days?config:null)
  const title = exam.source==='estimate'?'Plan estimate':exam.source==='timetable'?'Plan countdown':'GATE countdown'
  panel.innerHTML = `<div class="dailyStats">
    <div class="dailyTime">
      <div id="dailyRing">
        <svg viewBox="0 0 72 72" aria-hidden="true">
          <circle cx="36" cy="36" r="31"/>
          <circle id="dailyArc" cx="36" cy="36" r="31" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100" transform="rotate(-90 36 36)"/>
        </svg>
        <b id="dailyPercent"></b>
      </div>
      <div><span>Today’s focus</span><strong id="dailyAmount"></strong><small id="dailyLeft"></small></div>
    </div>
    <div class="dailyExam">
      <span>${title}</span>
      <strong>${dailyExamLabel(exam)}</strong>
      <small>${exam.date===null?'Choose your exam':fmt(exam.date)}</small>
    </div>
  </div>
  <div class="dailyActions">
    <button id="dailyTimer" aria-haspopup="dialog">${icon('timer')}<span></span></button>
    <button id="dailyEdit" aria-haspopup="dialog">${icon('tune')} Edit goals</button>
  </div>`
  $('#dailyTimer').onclick = ()=>openFocus()
  $('#dailyEdit').onclick = ()=>editDailyGoals(exam,days)
  let last = ''
  panel.refreshTime = live=>{
    const focus = dailyFocus(day,days,goals,state.studyTime,live)
    const {percent,actual,minutes,label} = focus
    const timer = focusSession?.rest?'Break timer':focusSession?.deadline?'Timer running':'Focus timer'
    const text = studyTimeLabel(actual)
    const stamp = [percent,text,label,timer].join('|')
    if (last===stamp) return
    last = stamp
    const ring = $('#dailyRing')
    ring.classList.toggle('reached',percent===100)
    if (percent===null) $('#dailyPercent').innerHTML = icon('timer')
    else $('#dailyPercent').textContent = percent+'%'
    $('#dailyArc').setAttribute('stroke-dashoffset',String(100-(percent || 0)))
    $('#dailyAmount').innerHTML = text+(minutes?' <span>of '+hours(minutes)+'</span>':'')
    $('#dailyLeft').textContent = label
    $('#dailyTimer span').textContent = timer
  }
  updateStudyTime()
}

function editDailyGoals(exam,days) {
  const today = todayUTC()
  const goals = state.dailyGoals
  const fallback = exam.automatic
  const source = fallback?.source==='profile'?'profile':fallback?.source==='estimate'?'plan estimate':'timetable'
  const reset = fallback ? 'Use '+source+' date' : 'Clear date'
  const dateHint = fallback ? 'Your '+source+' date is '+fmt(Date.parse(fallback.date))+'.' :
    'Choose your exam day to start the countdown.'
  const target = dailyFocus(today,days,goals,state.studyTime,null)
  const goal = days ? `<div class="dailyPlan">
      <b>${target.minutes?hours(target.minutes)+' planned today':target.label}</b>
      <p>Your timetable sets this goal. Breaks and gaps between study windows are excluded.</p>
      <a class="row" href="#setup/${config.plan}">Edit timetable ${icon('arrow')}</a>
    </div>` : `<label for="goalMinutes">Daily focus goal <output for="goalMinutes" id="goalDuration"></output></label>
    <div class="dailyField"><input id="goalMinutes" type="number" inputmode="numeric" min="1" max="1440" step="1" placeholder="Minutes" aria-describedby="goalTimeHint"><span>min</span></div>
    <div class="goalPresets">${[25,60,120,240].map(n=>`<button type="button" data-goal="${n}">${hours(n)}</button>`).join('')}</div>
    <p id="goalTimeHint">Enter minutes of focused study per day. A timetable replaces this target when active.</p>`
  show('Daily dashboard','Edit goals',`<form id="dailyForm">
    <label for="goalExam">Exam date</label>
    <input id="goalExam" type="date" min="${iso(today)}" max="9998-12-31" aria-describedby="goalExamHint">
    <p id="goalExamHint">${dateHint} Changes here only affect your countdown.</p>
    <button type="button" id="resetExam">${reset}</button>
    <div class="dailyGoalField">${goal}</div>
    <div class="dailySave"><button type="button" class="ghost" id="cancelGoals">Cancel</button>
      <button type="submit" class="primary">Save goals</button></div>
  </form>`)
  const form = $('#dailyForm')
  const date = $('#goalExam')
  const input = $('#goalMinutes')
  const resetButton = $('#resetExam')
  const autoDate = fallback && Date.parse(fallback.date)>=today ? fallback.date : ''
  date.value = exam.date!==null && exam.days>=0 ? iso(exam.date) : ''
  let manual = !!goals?.exam
  function refreshDate() {
    date.setCustomValidity('')
    resetButton.hidden = !manual
  }
  date.oninput = ()=>{
    manual = !!date.value
    refreshDate()
  }
  resetButton.onclick = ()=>{
    manual = false
    date.value = autoDate
    refreshDate()
    date.focus()
  }
  refreshDate()
  if (input) {
    input.value = goals?.minutes || ''
    const choices = form.querySelectorAll('[data-goal]')
    function update() {
      const minutes = input.valueAsNumber
      $('#goalDuration').textContent = minutes && input.validity.valid ? hours(minutes) : ''
      choices.forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.goal)===minutes)))
    }
    choices.forEach(button=>button.onclick=()=>{
      input.value = button.dataset.goal
      update()
    })
    input.oninput = update
    update()
  }
  $('#cancelGoals').onclick = ()=>modal.close()
  form.onsubmit = event=>{
    event.preventDefault()
    if (switchingStudent || !form.isConnected || page!=='home') return
    if (manual && date.value && Date.parse(date.value)<todayUTC()) {
      date.setCustomValidity('Choose today or a later date.')
      date.reportValidity()
      return
    }
    const saved = readDailyGoals({exam:manual?date.value:null,minutes:input?input.valueAsNumber:goals?.minutes})
    if (saved) state.dailyGoals = saved
    else delete state.dailyGoals
    saveStudy()
    modal.close()
    initDailyPanel(todayUTC())
    $('#dailyEdit').focus({preventScroll:true})
    feedback($('#dailyPanel'),true)
  }
}

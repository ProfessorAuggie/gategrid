// Store daily totals in the existing progress snapshot. The latest day's item IDs
// are needed for undo and for counting repeat quiz attempts once per subject.
function activityDate(value) {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && iso(Date.parse(value)) === value
}

function readActivity(raw) {
  if (!raw?.days || typeof raw.days !== 'object' || Array.isArray(raw.days)) return
  const days = {}
  for (const date of Object.keys(raw.days).filter(activityDate).sort().slice(-3660)) {
    const counts = raw.days[date]
    if (!Array.isArray(counts) || ![3,4,5,6].includes(counts.length) ||
        !counts.every(n => Number.isInteger(n) && n >= 0 && n <= 5000) ||
        counts[2] > subjects.length || (counts[4] || 0) > 390 || (counts[5] || 0) > 57 || !counts.some(Boolean)) continue
    days[date] = counts.slice()
  }
  if (!Object.keys(days).length) return
  const saved = {days}
  // Older activity has counts only. Never assign an undated score to a week.
  if (raw.scores && typeof raw.scores==='object') {
    for (const [date,counts] of Object.entries(days)) {
      const results = raw.scores[date]
      if (!counts[2] || !results || typeof results!=='object' || Array.isArray(results)) continue
      const valid = {}
      subjects.forEach((_,i)=>{
        const score = results[i]
        if (Number.isInteger(score) && score>=0 && score<=3) valid[i] = score
      })
      const count = Object.keys(valid).length
      if (!count || count>counts[2]) continue
      saved.scores ??= {}
      saved.scores[date] = valid
    }
  }
  if (activityDate(raw.since)) {
    saved.since = raw.since
    if (Array.isArray(raw.rest)) saved.rest = [...new Set(raw.rest.filter(activityDate))].sort().slice(-3660)
  }
  if (activityDate(raw.open) && days[raw.open] && Array.isArray(raw.items)) {
    saved.open = raw.open
    saved.items = [...new Set(raw.items.filter(id => typeof id === 'string' &&
      /^(task:[a-z]{1,12}:[a-z0-9-]{1,64}|(?:review:)?item-\d{1,2}-\d{1,2}-\d{1,2}|quiz:\d{1,2}|drill:\d{2,3}|past:20\d{2}-[12]-\d{1,2})$/.test(id)))].slice(0,5000)
  }
  return saved
}

function recordActivity(id,completed,score=undefined) {
  const date = iso(todayUTC())
  const history = state.activity || {days:{}}
  const items = new Set(history.open === date ? history.items : [])
  // A same-day retry replaces the score without adding another quiz to the streak.
  if (completed && id.startsWith('quiz:') && Number.isInteger(score) && score>=0 && score<=3) {
    history.scores ??= {}
    history.scores[date] ??= {}
    history.scores[date][id.slice(5)] = score
  }
  if (items.has(id) === completed) return
  const counts = history.days[date] || [0,0,0]
  const category = id.startsWith('task:') ? 0 : id.startsWith('item-') ? 1 : id.startsWith('review:') ? 3 : id.startsWith('past:') ? 4 : id.startsWith('drill:') ? 5 : 2
  while (counts.length<=category) counts.push(0)
  if (completed) {
    items.add(id)
    counts[category]++
  } else {
    items.delete(id)
    counts[category] = Math.max(0,counts[category]-1)
  }
  while (counts.length>3 && counts.at(-1)===0) counts.pop()
  if (counts.some(Boolean)) history.days[date] = counts
  else delete history.days[date]
  if (!Object.keys(history.days).length) {
    delete state.activity
    return
  }
  history.open = date
  history.items = [...items]
  state.activity = history
}

// Current timetables share the planner's exact windows, breaks and week overrides.
// A date left empty by moving tasks is still an available study day.
function activityRestDays(history,schedule,today) {
  const rest = new Set((history?.rest || []).map(d => Date.parse(d)))
  if (!schedule) return rest
  const excluded = new Set()
  if (schedule.version === 2) studyDates(schedule,excluded)
  else {
    const days = makePlan(schedule)
    const dates = [...days.keys()]
    for (let day=dates[0];day<dates.at(-1);day+=dayMs) {
      if (!days.has(day)) excluded.add(day)
    }
  }
  const since = history?.since ? Date.parse(history.since) : -Infinity
  for (const day of excluded) if (day >= since && day <= today) rest.add(day)
  return rest
}

// Seal past rest days using the old timetable before replacing it.
function preserveRestDays() {
  const history = state.activity
  if (!history) return
  const today = todayUTC()
  const first = Date.parse(Object.keys(history.days).sort()[0])
  const rest = activityRestDays(history,config,today)
  history.rest = [...rest].filter(day => day >= first && day < today).map(iso).sort().slice(-3660)
  history.since = iso(today)
}

function activitySummary(history,schedule,today) {
  const days = history?.days || {}
  const rest = activityRestDays(history,schedule,today)
  const active = Object.keys(days).map(d => Date.parse(d)).filter(day => day <= today).sort((a,b) => a-b)
  let current = 0, best = 0, next = Infinity
  for (const day of active) {
    while (next < day && rest.has(next)) next += dayMs
    current = next === day ? current+1 : 1
    best = Math.max(best,current)
    next = day + dayMs
  }
  // Today stays open until local midnight, even if no work is done yet.
  while (next < today && rest.has(next)) next += dayMs
  if (next < today) current = 0
  return {current,best,active:active.length,days,rest}
}

function describeActivity(summary,day) {
  const counts = summary.days[iso(day)]
  const rest = summary.rest.has(day)
  if (!counts) return {level:rest ? 'rest' : '0',detail:rest ? 'Planned rest day' : 'No activity recorded'}
  const [tasks,topics,quizzes,reviews=0,past=0,drills=0] = counts
  const total = tasks+topics+quizzes+reviews+past+drills
  const labels = [tasks+' task'+(tasks===1?'':'s'),topics+' topic'+(topics===1?'':'s'),
    quizzes+(quizzes===1?' quiz':' quizzes'),reviews+(reviews===1?' review':' reviews'),
    past+(past===1?' past question':' past questions'),drills+(drills===1?' topic drill':' topic drills')]
  const detail = labels.filter((_,i)=>reviews || past || drills ? counts[i] : i<3).join(' · ')
  return {level:total<2?'1':total<4?'2':total<7?'3':'4',detail}
}

function activityInfo() {
  show('Study activity','How streaks work',`<p>Check off a task or topic, finish a quiz, answer a past question or complete a scheduled review to earn a study day. Each past question, subject quiz and completed topic drill counts once per day.</p>
    <p>Work counts on the local day you finish it, even when catching up. Undoing a check on the same day removes it from that day’s total.</p>
    <p>Planned days off and breaks keep your streak going. They only add a day if you study. A missed study day resets your streak at midnight.</p>
    <p>History starts with your first tracked completion. Older checkmarks and scores stay in your progress.</p>`)
}

function refreshActivity() {
  const card = $('#activityCard')
  if (!card) return
  const today = todayUTC()
  const summary = activitySummary(state.activity,config,today)
  const weeks = Number(getComputedStyle(card).getPropertyValue('--weeks')) || 12
  const monday = mondayOf(today)
  const earliest = Math.min(monday-52*7*dayMs,...Object.keys(summary.days).map(d=>mondayOf(Date.parse(d))))
  const span = weeks*7*dayMs
  const latest = monday-(weeks-1)*7*dayMs
  let from = Math.min(latest,Math.max(earliest,Number(card.dataset.from) || latest))
  let chosen = Number(card.dataset.chosen) || today
  if (Number(card.dataset.today)!==today || Number(card.dataset.weeks)!==weeks) {
    from = latest
    chosen = today
  }
  card.dataset.today = today
  card.dataset.weeks = weeks
  const stat = (image,label,value,unit=true) => `<div>
    <span class="activityIcon">${icon(image)}</span>
    <strong>${value}${unit?'<small>'+(value===1?'day':'days')+'</small>':''}</strong><span>${label}</span>
  </div>`
  card.innerHTML = `<div class="activityTop">
    <h2 id="activityTitle">Study activity</h2>
    <button type="button" aria-label="How streaks work" aria-haspopup="dialog" id="activityHelp">${icon('info')}</button>
    <div class="activityRange">
      <button aria-label="Earlier weeks" id="earlierWeeks">${icon('next')}</button>
      <span id="weekRange"></span>
      <button aria-label="Later weeks" id="laterWeeks">${icon('next')}</button>
    </div>
  </div>
  <div class="activityStats">
    ${stat('flame','Current streak',summary.current)}
    ${stat('trophy','Personal best',summary.best)}
    ${stat('calendar','Active days',summary.active,false)}
  </div>
  <div class="activityMap">
    <div class="activityWeekdays" aria-hidden="true"><span>Mon</span><span>Wed</span><span>Fri</span><span>Sun</span></div>
    <div class="activityMonths" aria-hidden="true"></div>
    <div id="activityGrid" role="group" aria-label="Daily activity. Use arrow keys to explore days and weeks."></div>
  </div>
  <div class="activityFoot">
    <div class="activityLegend">
      <i data-level="rest"></i> Rest
      <span>Less</span>${['None','1','2–3','4–6','7 or more'].map((label,i)=>`<i data-level="${i}" title="${label}"></i>`).join('')} More
    </div>
    <div class="activityDay">
      <button id="dayBefore" aria-label="Previous day">${icon('next')}</button>
      <div id="activityDetail" role="status"></div>
      <button id="dayAfter" aria-label="Next day">${icon('next')}</button>
    </div>
    <button id="activityToday">Today</button>
  </div>`
  const grid = $('#activityGrid')
  const detail = $('#activityDetail')
  const fullDate = new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
  const currentCell = () => grid.querySelector('[aria-pressed="true"]')
  function showDetail(date) {
    const {detail:description} = describeActivity(summary,date)
    const label = date===today ? 'Today, '+fmt(date,{day:'numeric',month:'short'}) : fullDate.format(date)
    const empty = !summary.active && date===today && !summary.rest.has(date)
    detail.innerHTML = `<b>${label}</b><span>${empty?'<a href="#practice">Start with a practice quiz →</a>':description}</span>`
  }
  function drawWeeks() {
    card.dataset.from = from
    const end = Math.min(from+span-dayMs,today)
    const months = [],cells = []
    for (let day=from;day<=end;day+=dayMs) {
      const index = (day-from)/dayMs
      if (index%7===0 && (index===0 || new Date(day).getUTCDate()<=7)) {
        const column = index/7+1
        // Give the next month priority over a short partial month at the left edge.
        if (column<4 && column>1) months.length = 0
        if (column<=weeks-1)
          months.push(`<span style="grid-column:${column}">${fmt(day,{month:'short'})}</span>`)
      }
      const {level,detail} = describeActivity(summary,day)
      cells.push(`<button data-date="${day}" data-level="${level}" aria-label="${fullDate.format(day)}, ${detail}" aria-pressed="false" tabindex="-1"></button>`)
    }
    $('.activityMonths').innerHTML = months.join('')
    grid.innerHTML = cells.join('')
    $('#weekRange').textContent = fmt(from,{month:'short',year:'numeric'})+' – '+fmt(end,{month:'short',year:'numeric'})
    $('#earlierWeeks').hidden = $('#laterWeeks').hidden = earliest===latest
    $('#earlierWeeks').disabled = from<=earliest
    $('#laterWeeks').disabled = from>=latest
  }
  function selectDay(date,focus=false) {
    chosen = Math.min(today,Math.max(earliest,date))
    card.dataset.chosen = chosen
    if (chosen<from || chosen>=from+span) {
      from = Math.min(latest,Math.max(earliest,mondayOf(chosen)-(chosen<from?0:span-7*dayMs)))
      drawWeeks()
    }
    const previous = currentCell()
    if (previous) {
      previous.tabIndex = -1
      previous.setAttribute('aria-pressed','false')
    }
    const button = grid.querySelector(`[data-date="${chosen}"]`)
    button.setAttribute('aria-pressed','true')
    button.tabIndex = 0
    $('#dayBefore').disabled = chosen<=earliest
    $('#dayAfter').disabled = chosen>=today
    $('#activityToday').disabled = chosen===today
    showDetail(chosen)
    if (focus) button.focus({preventScroll:true})
  }
  function pageWeeks(direction) {
    const start = Math.min(latest,Math.max(earliest,from+direction*span))
    const offset = chosen-from
    from = start
    drawWeeks()
    selectDay(from+offset)
  }
  $('#activityHelp').onclick = activityInfo
  $('#earlierWeeks').onclick = () => pageWeeks(-1)
  $('#laterWeeks').onclick = () => pageWeeks(1)
  $('#activityToday').onclick = () => selectDay(today)
  $('#dayBefore').onclick = () => selectDay(chosen-dayMs)
  $('#dayAfter').onclick = () => selectDay(chosen+dayMs)
  grid.onclick = e => {
    if (e.target.dataset.date) selectDay(Number(e.target.dataset.date))
  }
  grid.onpointerover = e => {
    if (e.pointerType==='mouse' && e.target.dataset.date) showDetail(Number(e.target.dataset.date))
  }
  grid.onpointerleave = () => showDetail(chosen)
  grid.onkeydown = e => {
    const moves = {ArrowLeft:-7,ArrowRight:7,ArrowUp:-1,ArrowDown:1}
    if (Object.hasOwn(moves,e.key)) selectDay(chosen+moves[e.key]*dayMs,true)
    else if (e.key==='Home') selectDay(from,true)
    else if (e.key==='End') selectDay(Math.min(today,from+span-dayMs),true)
    else return
    e.preventDefault()
  }
  drawWeeks()
  selectDay(chosen)
}

function refreshHomeStreak() {
  const button = $('#homeStreak')
  const {current} = activitySummary(state.activity,config,todayUTC())
  button.innerHTML = icon('flame') + (current?current+'-day streak':'Start a streak')
  button.onclick = () => window.addEventListener('hashchange',() => {
    requestAnimationFrame(()=>$('#activityCard')?.scrollIntoView({block:'start'}))
  },{once:true})
}

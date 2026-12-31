// Store an absolute end time so throttled tabs and refreshes don't lose time.
const timerStorage = 'gategridFocus'
function newFocus(minutes = 25, task = null) {
  return { minutes, task, remaining: minutes * 60000, deadline: 0 }
}
function focusRemaining(session, now = Date.now()) {
  return session.deadline ? Math.max(0,Math.min(session.remaining,session.deadline-now)) : session.remaining
}
function timerText(milliseconds) {
  const seconds = Math.ceil(milliseconds / 1000)
  const two = (n) => String(n).padStart(2, '0')
  return two(Math.floor(seconds / 60)) + ':' + two(seconds % 60)
}
let focusSession, focusInterval
function readFocus() {
  const valid = timer => Number.isSafeInteger(timer?.minutes) && timer.minutes>0 && timer.minutes<=1440 &&
    Number.isSafeInteger(timer.remaining) && timer.remaining>=0 && timer.remaining<=timer.minutes*60000 &&
    Number.isSafeInteger(timer.deadline) && timer.deadline>=0 && timer.deadline<=Date.now()+86400000 &&
    (timer.rest==null || typeof timer.rest==='boolean') &&
    (!timer.task || (typeof timer.task.title==='string' && typeof timer.task.id==='string' &&
      Number.isFinite(timer.task.date) && Object.hasOwn(plans,timer.task.plan)))
  try {
    const saved = JSON.parse(sessionStorage.getItem(timerStorage) || 'null')
    if (valid(saved) && (!saved.resume || (saved.rest && valid(saved.resume) &&
      !saved.resume.deadline && !saved.resume.rest))) return saved
  } catch { /* A malformed timer should not prevent the planner from opening. */ }
  return newFocus()
}
function initFocus() {
  focusSession = readFocus()
  if (!hasPlanAccess(focusSession.task?.plan) || !hasPlanAccess(focusSession.resume?.task?.plan)) {
    focusSession = newFocus()
    sessionStorage.removeItem(timerStorage)
  }
  $('#timerButton').onclick = () => openFocus()
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveFocusTime()
    updateTimer()
  })
  window.addEventListener('pagehide', () => saveFocusTime())
  window.addEventListener('pageshow', () => updateTimer())
  window.addEventListener('storage',event=>{
    if (profile || switchingStudent || event.key!=='gategrid') return
    const saved = readStudyTime(localRecord('gategrid')?.studyTime)
    if (saved && saved.through>(state.studyTime?.through || 0)) {
      state.studyTime = saved
      updateTimer()
    }
  })
  updateTimer()
}
// All timer transitions settle the outgoing interval before changing its deadline.
function changeFocus(next,now=Date.now()) {
  const saved = focusSession.deadline && !focusSession.rest ? saveFocusTime(now) : undefined
  focusSession = next
  storeFocus()
  return saved
}

function pauseFocus(now=Date.now()) {
  return changeFocus({...focusSession,remaining:focusRemaining(focusSession,now),deadline:0},now)
}

function storeFocus() {
  scheduleTimerReminder(focusSession)
  sessionStorage.setItem(timerStorage, JSON.stringify(focusSession))
  updateTimer()
}
function updateTimer() {
  const now = Date.now()
  const remaining = focusRemaining(focusSession,now)
  const ended = remaining === 0 && !!focusSession.deadline
  if (focusSession.deadline && !focusSession.rest) {
    const since = Math.max(focusSession.deadline-focusSession.remaining,state.studyTime?.through || 0)
    if (ended || now-since>=5*60000) saveFocusTime(now)
  }
  if (ended) {
    focusSession.deadline = 0
    focusSession.remaining = 0
    sessionStorage.setItem(timerStorage, JSON.stringify(focusSession))
  }
  updateStudyTime(now)
  const { minutes, deadline, rest } = focusSession
  if (deadline && !focusInterval) focusInterval = setInterval(updateTimer, 500)
  if (!deadline) {
    clearInterval(focusInterval)
    focusInterval = null
  }
  const button = $('#timerButton')
  const active = !!deadline || remaining < minutes * 60000
  button.classList.toggle('tracking', active)
  const text = timerText(remaining)
  const title =
    remaining === 0
      ? 'Session complete'
      : deadline
        ? 'Focus timer running'
        : active
          ? 'Focus timer paused'
          : 'Focus timer'
  const labelText = rest ? (remaining ? 'Break timer' : 'Break complete') : title
  button.setAttribute('aria-label', labelText)
  button.title = labelText
  const label =
    icon(remaining === 0 ? 'check' : 'timer') +
    (active ? `<span>${remaining === 0 ? 'Done' : text}</span>` : '')
  if (button.dataset.display !== label) {
    button.innerHTML = label
    button.dataset.display = label
  }
  if (!$('#focusPanel') || !modal.open) return
  const display = $('#timeLeft')
  if (display.textContent !== text) display.textContent = text
  $('#clockArc').style.strokeDashoffset = String(100 - (remaining * 100) / (minutes * 60000))
  const status = remaining === 0 ? 'Complete' : deadline ? (rest ? 'On break' : 'Focusing') : active ? 'Paused' : 'Ready'
  if ($('#timerStatus').textContent !== status) $('#timerStatus').textContent = status
  const control = $('#runFocus')
  const action = deadline ? 'Pause' : !remaining ? 'Start again' : active ? 'Resume' : rest ? 'Start break' : 'Start focus'
  if (control.dataset.action !== action) {
    control.innerHTML = icon(deadline ? 'pause' : 'play') + action
    control.dataset.action = action
  }
  $('#resetFocus').disabled = !active
  $('#focusPanel').classList.toggle('running', !!deadline)
  $('#focusPanel')
    .querySelectorAll('[data-minutes]')
    .forEach((b) => {
      b.disabled = active && remaining > 0
      b.setAttribute('aria-pressed', String(Number(b.dataset.minutes) === minutes))
    })
  $('#breakAction').textContent = rest ? 'Back to study' : 'Take a 10-minute break'
  if (ended) celebrate(display)
}
function openFocus(requested = null) {
  const current = focusSession.task
  const changed =
    requested &&
    (!current ||
      current.plan !== requested.plan ||
      current.id !== requested.id ||
      current.part !== requested.part ||
      current.date !== requested.date)
  if (changed) {
    const remaining = focusRemaining(focusSession)
    if (remaining > 0 && (focusSession.deadline || remaining < focusSession.minutes * 60000)) {
      show(
        'Focus timer',
        'Switch tasks?',
        `
        <p>Switching tasks will clear the countdown with ${timerText(remaining)} left. Your focus time so far will count.</p>
        <div class="row switchTimer"><button class="ghost" id="keepFocus">Keep session</button>
        <button class="primary" id="replaceFocus">Switch tasks</button></div>`
      )
      $('#keepFocus').onclick = () => openFocus()
      $('#replaceFocus').onclick = () => {
        changeFocus(newFocus(requested.minutes || 25,requested))
        openFocus()
      }
      return
    }
    changeFocus(newFocus(requested.minutes || 25,requested))
  }
  const task = focusSession.task
  const rest = focusSession.rest
  const options = [...new Set([15, 25, 50, task?.minutes].filter(Boolean))].sort((a, b) => a - b)
  show(
    rest ? '10-minute break' : 'Study session',
    rest ? 'Break timer' : 'Focus timer',
    `
    <div id="focusPanel">
      <div id="focusTitle"></div>
      <div class="clockFace">
        <svg viewBox="0 0 230 230" aria-hidden="true">
         <circle class="dial" cx="115" cy="115" r="106"/>
         <circle id="clockArc" pathLength="100" cx="115" cy="115" r="106" stroke-dasharray="100" stroke-linecap="round" transform="rotate(-90 115 115)"/>
         <circle class="dialTicks" pathLength="60" cx="115" cy="115" r="92" stroke-dasharray=".13 .87"/>
        </svg>
        <span id="timeLeft" role="timer"></span><span id="timerStatus" role="status"></span>
      </div>
      <div class="durationOptions" ${rest?'hidden':''}>${options.map((n) => `<button data-minutes="${n}">${n} min</button>`).join('')}</div>
      <div class="timerActions">
        <button class="ghost" id="resetFocus" aria-label="Reset timer" title="Reset timer">${icon('reset')}</button>
        <button class="primary" id="runFocus"></button>
      </div>
      <button type="button" id="breakAction"></button>
      <p class="fine">${rest ? 'Stretch, drink water and rest your eyes. Your study timer is paused.' : 'You can close this window. The timer stays in the header.'}</p>
      <a id="focusToday" href="#progress"><span></span>${icon('arrow')}</a>
      ${task ? '<button class="returnTask">Back to task ' + icon('arrow') + '</button>' : ''}
    </div>`
  )
  $('#focusTitle').textContent = rest ? 'Time to recharge' : task?.title || 'Independent study'
  $('#focusToday').onclick = openStudyTime
  $('#breakAction').onclick = () => {
    if (!rest) return takeStudyBreak()
    changeFocus(focusSession.resume || newFocus())
    openFocus()
  }
  if (task) {
    const resume = $('.returnTask')
    if (
      task.plan !== config?.plan ||
      !makePlan(config)
        .get(task.date)
        ?.some((t) => t.id === task.id)
    )
      resume.hidden = true
    resume.onclick = () => {
      modal.close()
      selected = task.date
      sessionStorage.selectedPlanDay = selected
      if (page === 'calendar') pick(selected)
      else location.hash = 'calendar'
    }
  }
  $('#focusPanel')
    .querySelectorAll('[data-minutes]')
    .forEach(
      (b) =>
        (b.onclick = () => {
          changeFocus(newFocus(Number(b.dataset.minutes),task))
          feedback($('#timeLeft'), true)
        })
    )
  $('#runFocus').onclick = () => {
    const now = Date.now()
    const left = focusRemaining(focusSession, now)
    if (!left && focusSession.deadline) return updateTimer()
    if (focusSession.deadline) return pauseFocus(now)
    const remaining = left || focusSession.minutes * 60000
    changeFocus({...focusSession,remaining,deadline:now+remaining},now)
  }
  $('#resetFocus').onclick = () => {
    changeFocus(rest ? {...newFocus(breakMinutes),rest:true,resume:focusSession.resume} : newFocus(focusSession.minutes,task))
  }
  updateTimer()
}
function takeStudyBreak() {
  if (focusSession.rest && focusRemaining(focusSession)) return openFocus()
  const now = Date.now()
  const prior = focusSession.rest ? focusSession.resume : focusSession
  const resume = prior ? {...prior,remaining:focusRemaining(prior,now),deadline:0} : newFocus()
  changeFocus({...newFocus(breakMinutes),rest:true,resume,deadline:now+breakMinutes*60000},now)
  openFocus()
}

function timeTask(index,part=0) {
  if (!hasPlanAccess(config.plan)) return paidGate(config.plan)
  const task = agenda.get(selected)[index]
  const span = task.spans?.[part] || task
  openFocus({
    plan: config.plan,
    date: selected,
    id: task.id,
    part,
    minutes: span.minutes,
    title: taskName(task)+(task.spans?.length>1?' · Block '+(part+1):'')
  })
}

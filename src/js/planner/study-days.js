// Changing the plan replaces config. A repeated lesson becomes available on
// its first scheduled day, even if it also appears in a later revision round.
const lessonDates = new WeakMap()

function lessonDay(i,j) {
  if (!config || !canPlan() || !hasPlanAccess(config.plan)) return
  if (!lessonDates.has(config)) {
    const dates = new Map()
    for (const [day,tasks] of makePlan(config)) {
      for (const task of tasks) {
        const refs = task.refs?.length ? task.refs : task.j != null ? [[task.subject,task.j]] : []
        for (const [subject,lesson] of refs) {
          const id = subject + '-' + lesson
          if (!dates.has(id)) dates.set(id,day)
        }
      }
    }
    lessonDates.set(config,dates)
  }
  return lessonDates.get(config).get(i + '-' + j)
}

function unlockNotice(day) {
  return `<div class="unlockNote" data-unlock="${day}" ${day > todayUTC() ? '' : 'hidden'}>
    ${icon('lock')}<span>Checklist unlocks on ${fmt(day)}.</span></div>`
}

function lessonLock(i,j) {
  const day = lessonDay(i,j)
  if (day == null) return {notice:'',attributes:''}
  return {
    notice:unlockNotice(day),
    attributes:`data-study-day="${day}" ${day > todayUTC() ? 'disabled' : ''}`
  }
}

// All three topic editors share this check, including already-open dialogs.
function recordTopic(box,i,j,k) {
  const id = key(i,j,k)
  if (lessonDay(i,j) > todayUTC()) {
    box.checked = !!state[id]
    box.disabled = true
    return false
  }
  if (!!state[id] !== box.checked) {
    recordActivity(id,box.checked)
    scheduleTopic(id,box.checked)
  }
  state[id] = box.checked
  state.last = i
  return true
}

function pendingSummary(progress) {
  const {pending,yesterday,missed} = progress
  const panel = $('#pendingWork')
  panel.hidden = !pending
  if (!pending) {
    panel.replaceChildren()
    if (modal.open && $('#missedDays')) modal.close()
    return
  }
  const earlier = pending - yesterday
  const detail = yesterday + ' from yesterday' + (earlier ? ' · ' + earlier + ' earlier' : '')
  panel.innerHTML = `<button aria-haspopup="dialog">
    ${icon('clock')}<span><b>${pending} pending task${pending===1?'':'s'}</b>${detail}</span>
    <strong>Review</strong>${icon('next')}</button>
    <button type="button" class="rescheduleTrigger" aria-haspopup="dialog">${icon('calendar')} Reschedule</button>`
  panel.querySelector('button').onclick = () => reviewPending(missed)
  panel.querySelector('.rescheduleTrigger').onclick = previewCatchUp
  if (modal.open && $('#missedDays')) reviewPending(missed)
}

function reviewPending(missed) {
  if (!canPlan() || !config || !hasPlanAccess(config.plan)) return
  const yesterday = todayUTC() - dayMs
  const rows = missed.map(({date,tasks}) => `<button data-date="${date}">
    <span><b>${date===yesterday?'Yesterday · ':''}${fmt(date)}</b>
    ${tasks.map(task=>`<span>${taskName(task)}</span>`).join('')}</span>
    ${icon('next')}</button>`).join('')
  show('My timetable','Pending tasks',
    `<p>Choose a day to finish the remaining tasks or preview a revised timetable.</p>
    <button id="reviewCatchUp" class="primary">${icon('calendar')} Reschedule pending tasks</button>
    <div id="missedDays">${rows}</div>`)
  $('#reviewCatchUp').onclick = previewCatchUp
  $('#missedDays').onclick = event => {
    const button = event.target.closest('button')
    if (!button) return
    modal.close()
    const date = Number(button.dataset.date)
    const focusDay = () => {
      const first = $('#agenda input:not(:checked)')
      first?.focus({preventScroll:true})
      first?.closest('.task').scrollIntoView({block:'center'})
    }
    if (page==='calendar') {
      pick(date)
      focusDay()
    } else {
      selected = date
      window.addEventListener('hashchange',() => requestAnimationFrame(focusDay),{once:true})
      location.hash = 'calendar'
    }
  }
}

// Use local midnight, including on days when the time zone offset changes.
// Recheck on wake-up as mobile browsers often suspend background timers.
function watchStudyDay() {
  let day = todayUTC(), timer
  function refreshDay() {
    clearTimeout(timer)
    const now = new Date()
    const midnight = new Date(now.getFullYear(),now.getMonth(),now.getDate()+1)
    timer = setTimeout(refreshDay,midnight.getTime()-now.getTime()+50)
    if (day === todayUTC()) return
    day = todayUTC()
    if (page==='reviews') {
      if (modal.open && $('#reviewDialog')) modal.close()
      reviewsPage()
    }
    if (page==='weekly') weeklyPage()
    if (page==='home' && Number($('#studyHome')?.dataset.day)!==day) studyHome()
    if (page==='progress') {
      refreshReviewLink()
      refreshActivity()
      if ($('#dashboardPlan')) refreshDashboardPlan()
    }
    if (!canPlan() || !config || !hasPlanAccess(config.plan)) return
    if (page==='calendar' && $('#agenda')) pick(selected)
    document.querySelectorAll('input[data-study-day]').forEach(box => {
      box.toggleAttribute('disabled',Number(box.getAttribute('data-study-day')) > day)
    })
    document.querySelectorAll('[data-unlock]').forEach(note => {
      note.toggleAttribute('hidden',Number(note.getAttribute('data-unlock')) <= day)
    })
  }
  document.addEventListener('visibilitychange',refreshDay)
  window.addEventListener('pageshow',refreshDay)
  window.addEventListener('focus',refreshDay)
  window.addEventListener('resize',() => {
    const card = $('#activityCard')
    if (card && card.dataset.weeks!==getComputedStyle(card).getPropertyValue('--weeks').trim()) refreshActivity()
  })
  refreshDay()
}

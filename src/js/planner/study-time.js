// Keep one duration per local date and the last instant counted. No task titles
// or session log are needed to restore a running countdown without double credit.
const maxStudyDay = 26 * 3600000
function readStudyTime(raw) {
  if (!raw?.days || typeof raw.days!=='object' || Array.isArray(raw.days)) return
  const days = {}
  for (const date of Object.keys(raw.days).filter(activityDate).sort().slice(-3660)) {
    const ms = raw.days[date]
    if (Number.isSafeInteger(ms) && ms>0 && ms<=maxStudyDay) days[date] = ms
  }
  if (!Object.keys(days).length) return
  const through = Number.isSafeInteger(raw.through) && raw.through>0 && raw.through<=Date.now()+dayMs
    ? raw.through : 0
  return {days,through}
}

// A running timer retains the amount left at its last start. On resume that
// value is smaller, so the gap spent paused can never enter the interval.
function pendingStudyTime(timer,history,now) {
  if (!timer?.deadline || timer.rest) return
  const until = Math.min(now,timer.deadline)
  let from = Math.max(timer.deadline-timer.remaining,history?.through || 0)
  if (from>=until || until-from>dayMs) return
  const days = {}
  while (from<until) {
    const d = new Date(from)
    const year = d.getFullYear(), month = d.getMonth(), date = d.getDate()
    const key = iso(Date.UTC(year,month,date))
    // Local tomorrow may be 23 or 25 hours away on a daylight-saving boundary.
    const midnight = new Date(year,month,date+1).getTime()
    const end = Math.min(until,midnight)
    days[key] = end-from
    from = end
  }
  return {days,through:until}
}

function studyDuration(history,live,date) {
  const key = iso(date)
  return Math.min(maxStudyDay,(history?.days[key] || 0)+(live?.days[key] || 0))
}

function addStudyTime(history,live) {
  if (!live) return history
  const days = {...history?.days}
  for (const date of Object.keys(live.days)) {
    days[date] = studyDuration(history,live,Date.parse(date))
  }
  return {days,through:live.through}
}

function saveFocusTime(now=Date.now()) {
  if (switchingStudent || !focusSession?.deadline || focusSession.rest) return
  // A guest may have a second tab open. A background timer must not overwrite
  // newer checklist edits in that tab or count overlapping timer intervals.
  const guest = !profile ? localRecord('gategrid') : null
  const history = guest?.studyTime ? readStudyTime(guest.studyTime) : state.studyTime
  const live = pendingStudyTime(focusSession,history,now)
  if (!live) return
  state.studyTime = addStudyTime(history,live)
  if (guest) {
    guest.studyTime = state.studyTime
    localStorage.gategrid = JSON.stringify(guest)
    return
  }
  return saveStudy()
}

function studyWeekTime(start,history,live,planDays) {
  return Array.from({length:7},(_,index)=>{
    const date = start+index*dayMs
    // Each task's minutes already sum its blocks, without breaks or window gaps.
    const planned = planDays ? timeOf(planDays.get(date) || [])*60000 : null
    return {date,planned,actual:studyDuration(history,live,date)}
  })
}

function studyTimeLabel(ms) {
  if (ms>=60000) return hours(Math.floor(ms/60000))
  if (ms>=1000) return Math.floor(ms/1000)+'s'
  return '0m'
}

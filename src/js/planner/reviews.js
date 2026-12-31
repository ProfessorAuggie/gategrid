// Dates are local calendar days. Only the start and the actual review dates
// are stored. Pending dates follow the student's current timetable.
const reviewIntervals = [1,3,7,15,30]

function readReview(value) {
  if (!activityDate(value?.start) || !Array.isArray(value.done) || value.done.length>reviewIntervals.length) return
  let previous = value.start
  for (const [i,date] of value.done.entries()) {
    if (!activityDate(date) || date<=previous ||
        Date.parse(date)<Date.parse(value.start)+reviewIntervals[i]*dayMs) return
    previous = date
  }
  return {start:value.start,done:value.done.slice()}
}

function scheduleTopic(id,checked) {
  if (!checked) {
    if (state.reviews) {
      delete state.reviews[id]
      if (!Object.keys(state.reviews).length) delete state.reviews
    }
    return
  }
  state.reviews ??= {}
  state.reviews[id] = {start:iso(todayUTC()),done:[]}
}

function reviewDates(schedule) {
  if (!schedule) return null
  // Check availability without requesting or exposing any paid lesson material.
  return schedule.version===2 ? studyDates(schedule) : [...makePlan(schedule).keys()]
}

function reviewRounds(entry,dates,today) {
  const start = Date.parse(entry.start)
  let earliest = start
  return reviewIntervals.map((offset,index)=>{
    if (entry.done[index]) {
      const date = Date.parse(entry.done[index])
      earliest = date+dayMs
      return {date,done:true}
    }
    const target = Math.max(start+offset*dayMs,earliest)
    const date = dates ? dates.find(day=>day>=target) ?? null : target
    // Keep the first missed review due. Space later rounds beyond the first
    // possible catch-up day, even after a long pause or a late review.
    earliest = date===null ? Infinity : Math.max(today,date)+dayMs
    return {date,done:false}
  })
}

function reviewQueue(today=todayUTC()) {
  const topics = [], older = []
  const dates = state.reviews ? reviewDates(config) : null
  outline.forEach((groups,i)=>groups.forEach((row,j)=>row.forEach((name,k)=>{
    const id = key(i,j,k)
    if (!state[id]) return
    const topic = {id,i,j,name}
    const entry = state.reviews?.[id]
    if (!entry) {
      older.push(topic)
      return
    }
    const rounds = reviewRounds(entry,dates,today)
    const step = entry.done.length
    const finished = step===rounds.length
    const next = rounds[step]?.date ?? null
    topics.push({...topic,rounds,step,finished,next,
      due:next!==null && next<=today,
      reviewed:step>0 && rounds[step-1].date===today})
  })))
  topics.sort((a,b)=>(a.next ?? Number.MAX_SAFE_INTEGER)-(b.next ?? Number.MAX_SAFE_INTEGER))
  return {topics,older,today,
    due:topics.filter(t=>t.due),
    upcoming:topics.filter(t=>!t.finished && !t.due),
    finished:topics.filter(t=>t.finished),
    reviewed:topics.filter(t=>t.reviewed)}
}

// Recheck the date, round and checklist at click time. A stale dialog must not
// advance a second round or award early credit when the calendar changes.
function recordReview(id,step,undo=false) {
  if (switchingStudent) return false
  const {topics,today} = reviewQueue()
  const topic = topics.find(t=>t.id===id)
  if (!topic || topic.step!==step || !(undo ? topic.reviewed : topic.due)) return false
  const entry = state.reviews[id]
  if (undo) entry.done.pop()
  else entry.done.push(iso(today))
  recordActivity('review:'+id,!undo)
  saveStudy()
  return true
}

function reviewCalendar(queue) {
  const days = new Map()
  for (const topic of queue.topics) {
    for (const round of topic.rounds) {
      if (round.date===null) continue
      if (!days.has(round.date)) days.set(round.date,[])
      days.get(round.date).push(topic)
    }
  }
  return days
}

// Persist only destination dates and task IDs. Rebuild private lesson content
// from the authorized plan, including when it is exported or used for alerts.
function readCatchUp(value) {
  if (!value || typeof value!=='object' || Array.isArray(value)) return
  const dates = Object.keys(value)
  if (!dates.length || dates.length>366) return
  const result = {}
  let count = 0
  for (const date of dates.sort()) {
    const ids = value[date]
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) ||
        iso(Date.parse(date))!==date || !Array.isArray(ids) || !ids.length ||
        (count+=ids.length)>3000 || new Set(ids).size!==ids.length ||
        ids.some(id=>typeof id!=='string' || !/^[a-z0-9-]{1,64}$/.test(id))) return
    result[date] = ids.slice()
  }
  return result
}

function catchUpWindows(draft,date) {
  if (draft.slots) return slotsOn(draft,date)
  const start = timeInMinutes(draft.time)
  return [[start,start+Math.round(draft.hours*60)]]
}

// Each affected day is fitted inside the same windows as the ordinary schedule.
// Limit compression to half of each original task, even on a second catch-up.
function fitCatchUp(draft,date,existing,additions) {
  const windows = catchUpWindows(draft,date)
  const tasks = [...additions,...existing]
  const mocks = tasks.filter(t=>t.id.endsWith('-mock'))
  if (!windows.length || mocks.length>1 || !tasks.length || !existing.length && mocks.length===tasks.length) return
  const budget = slotMinutes(windows)
  const minimum = tasks.reduce((sum,t)=>sum+Math.max(5,Math.ceil((t.originalMinutes || t.minutes)/2)),0)
  if (minimum+pauseMinutes(existing)>budget) return
  const revised = tasks.map(t=>{
    const copy = {...t,originalMinutes:t.originalMinutes || t.minutes}
    delete copy.spans
    return copy
  })
  // The weights in the original minutes already account for subject preference.
  if (!fitStudyWindows(revised,windows,[]) || pauseMinutes(revised)<pauseMinutes(existing)) return
  for (const [i,t] of revised.entries()) {
    if (t.minutes<Math.ceil(t.originalMinutes/2)) return
    if (tasks[i].id.endsWith('-mock') && tasks[i].minutes===180 &&
        (t.minutes!==180 || t.spans?.length>1 || t.title!==tasks[i].title)) return
  }
  return revised
}

// A break belongs between two blocks. After removing a missed block its
// former break must not start a calendar event or a reminder on its own.
function remainingTasks(tasks,removed) {
  const remaining = tasks.filter(t=>!removed.has(t.id))
  const ends = new Set()
  for (const task of remaining)
    for (const span of task.spans || [task]) ends.add(span.startTime+span.minutes)
  return remaining.map(task=>task.spans ? {...task,spans:task.spans.map(span=>
    span.rest && !ends.has(span.startTime-breakMinutes) ? {...span,rest:false} : span
  )} : task)
}

function restoreCatchUp(days,draft) {
  const moves = readCatchUp(draft.catchUp)
  if (!moves || !days.size) return days
  const positions = new Map()
  for (const [day,tasks] of days)
    for (const task of tasks) positions.set(task.id,{day,task})
  const last = [...days.keys()].at(-1)
  const result = new Map(days)
  for (const [date,ids] of Object.entries(moves)) {
    const target = Date.parse(date)
    const sources = ids.map(id=>positions.get(id))
    if (!days.has(target) || target===last || sources.some(s=>!s || s.day>=target)) return days
    const additions = sources.map(s=>({...s.task,movedFrom:s.day}))
    const revised = fitCatchUp(draft,target,result.get(target),additions)
    if (!revised) return days
    const removed = new Set(ids)
    for (const day of new Set(sources.map(s=>s.day)))
      result.set(day,remainingTasks(result.get(day),removed))
    result.set(target,revised)
    for (const task of revised) positions.set(task.id,{day:target,task})
  }
  return result
}

// The final checklist, days already in progress and previously adjusted days
// stay fixed. A full mock and its unfinished review move as a pair.
function proposeCatchUp(draft,today,minute) {
  if (draft.version!==2 || !hasPlanAccess(draft.plan)) return null
  const days = makePlan(draft)
  if (!days.size) return null
  const finish = [...days.keys()].at(-1)
  const {missed,pending} = timetableProgress(days,draft.checked,today)
  const catchUp = {...draft.catchUp}
  const changes = []
  const queue = []
  for (const {date,tasks} of missed.reverse()) {
    const mock = tasks.find(t=>t.id.endsWith('-mock'))
    const review = mock && tasks.find(t=>t.id===mock.id.replace(/-mock$/,'-analysis'))
    for (const task of tasks) {
      if (task===review) continue
      const items = task===mock && review ? [task,review] : [task]
      queue.push({date,items,minutes:timeOf(items)})
    }
  }
  const targets = [...days].filter(([day,tasks])=>day>=today && day<finish &&
    !catchUp[iso(day)] && !tasks.some(t=>draft.checked[t.id]) &&
    (day>today || catchUpWindows(draft,day)[0][0]>minute))
  let remaining = queue.reduce((sum,group)=>sum+group.minutes,0)
  let moved = 0
  for (const [i,[date,existing]] of targets.entries()) {
    if (!queue.length) break
    const budget = timeOf(existing) || slotMinutes(catchUpWindows(draft,date))
    // Spread spare work across upcoming days, using more space near the deadline.
    const goal = Math.min(budget,Math.max(Math.ceil(budget/3),Math.ceil(remaining/(targets.length-i))))
    const additions = []
    let workload = 0, revised
    for (let j=0;j<queue.length && workload<goal;) {
      const group = queue[j]
      if (workload+group.minutes>budget) { j++; continue }
      const candidates = group.items.map(task=>({...task,movedFrom:group.date}))
      const trial = fitCatchUp(draft,date,existing,[...additions,...candidates])
      if (!trial) { j++; continue }
      additions.push(...candidates)
      workload += group.minutes
      revised = trial
      queue.splice(j,1)
    }
    if (!additions.length) continue
    remaining -= workload
    moved += additions.length
    catchUp[iso(date)] = additions.map(t=>t.id)
    changes.push({date,existing,additions,revised})
  }
  const next = {...draft,catchUp}
  const unplaced = queue.flatMap(group=>group.items.map(task=>({task,date:group.date})))
  return {today,finish,changes,moved,pending,unplaced,next}
}

const iso=d=>new Date(d).toISOString().slice(0,10)

// UTC midnight represents a calendar day in the student's local time zone.
// Move by calendar months, clamping the day for shorter months.
function shiftMonths(timestamp, months) {
  const date = new Date(timestamp)
  const y = date.getUTCFullYear(),
    m = date.getUTCMonth() + months
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  return Date.UTC(y, m, Math.min(last, date.getUTCDate()))
}

// Optionally collect the dates excluded by the student's availability.
function studyDates(draft, rest = null) {
  const { plan, start, finish, exam, week, mode, pauseFrom = '', pauseTo = '' } = draft
  const months = plans[plan].months
  const backwards = mode === 'exam'
  const startDay = backwards ? shiftMonths(Date.parse(exam), -months) : Date.parse(start)
  let until = backwards ? Date.parse(exam) : shiftMonths(startDay, months)
  if (!backwards && finish) until = Math.min(until, Date.parse(finish) + dayMs)
  const dates = []
  const from = Date.parse(pauseFrom), to = Date.parse(pauseTo)
  for (let d = startDay; d < until; d += dayMs) {
    const paused = d >= from && d <= to
    if (!paused && (draft.slots ? slotsOn(draft,d).length : week.includes(new Date(d).getUTCDay()))) dates.push(d)
    else rest?.add(d)
  }
  return dates
}

// Keep the authored 328-day sequence intact. The extension is taken from
// the final five weeks and two days of the standard one-year timetable.
function studySequence(plan) {
  if (plan !== 'original') return buildDays(plan)
  if (!hasCurated()) return []
  const core = template.map((tasks, day) =>
    tasks.map((task, index) => ({ ...task, id: day + '-' + index }))
  )
  const extension = buildDays('annual').slice(-(plans.annual.days - core.length))
  return core.concat(
    extension.map((tasks) => tasks.map((t) => ({ ...t, id: 'final-' + t.id, extension: true })))
  )
}

// Consolidate recurring daily activities when several study days share a date.
// Subject-specific parts of the curated course retain their original IDs.
function consolidate(tasks) {
  const seen = new Set()
  return tasks.filter((task) => {
    if (task.c !== undefined) return true
    const kind = task.id.split('-').at(-1)
    const key = ['learn', 'test', 'review'].includes(kind)
      ? kind + '|' + task.title + '|' + task.subject
      : kind
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function timeInMinutes(time) {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

function clockTime(minutes) {
  const hour = Math.floor(minutes / 60)
  return (
    (hour % 12 || 12) + ':' + String(minutes % 60).padStart(2, '0') + (hour % 24 < 12 ? ' am' : ' pm')
  )
}

// Give every activity at least five minutes, then use the template's
// proportions to divide the remaining time. Reserve three hours for full mocks.
function allocateTime(tasks, minutes, start, focus = [], allowFull = minutes >= 240) {
  if (!tasks.length) return
  const mock = tasks.find((t) => t.id.endsWith('-mock'))
  const full = mock && allowFull && minutes >= 180 + (tasks.length - 1) * 5
  if (mock && !full) mock.title = 'Timed practice from a past paper'
  const flexible = tasks.filter((t) => !full || t !== mock)
  const unit = minutes%5===0 ? 5 : 1
  const budget = (minutes - (full ? 180 : 0) - flexible.length*5) / unit
  const weight = task => {
    const base = task.minutes || (task.type === 'Test' ? 60 : task.type === 'Revision' ? 20 : 45)
    const priority = focus.includes(task.subject) || task.refs?.some(([i]) => focus.includes(i))
    return priority && task.type !== 'Test' ? base * 1.5 : base
  }
  const sum = flexible.reduce((total, t) => total + weight(t), 0)
  let assigned = 0,
    cumulative = 0,
    time = start
  for (const task of tasks) {
    task.startTime = time
    if (full && task === mock) {
      task.minutes = 180
    } else {
      cumulative += weight(task)
      const portion = Math.round((budget * cumulative) / sum)
      task.minutes = 5 + (portion - assigned)*unit
      assigned = portion
    }
    time += task.minutes
  }
}

// Breaks belong to wall-clock time. Keep one task ID and one checkbox even
// when a long lesson crosses several blocks. Never interrupt a full mock.
const breakMinutes = 10

function allocateSessions(tasks, minutes, start, focus) {
  if (!tasks.length) return
  const mock = tasks.findIndex(t => t.id.endsWith('-mock'))
  const full = mock >= 0 && minutes >= 240 && minutes >= 180 + (tasks.length - 1) * 5
  const flexible = minutes - (full ? 180 : 0)
  const minimum = (tasks.length - Number(full)) * 5
  const boundaries = full ? Number(mock > 0) + Number(mock < tasks.length-1) : 0
  const desired = full ? Math.max(boundaries, Math.ceil(flexible / 60)) : Math.max(1, Math.ceil(minutes / 60) - 1)
  const count = Math.min(desired, Math.floor((flexible - minimum) / breakMinutes))
  allocateTime(tasks,minutes-count*breakMinutes,start,focus,full)
  if (count < 1) return

  // First reserve the mock boundaries. Divide the other study time into
  // roughly equal blocks in five-minute increments.
  const work = minutes - count * breakMinutes
  const stops = []
  const ranges = []
  function range(from, to) {
    if (to > from) ranges.push({from, length:to-from, parts:1})
  }
  if (full) {
    const before = tasks[mock].startTime - start
    if (before+180 < work) stops.push(before+180)
    if (before && stops.length < count) stops.push(before)
    range(0,before)
    range(before+180,work)
  } else range(0,work)
  for (let i=stops.length; i<count; i++) {
    const longest = ranges.reduce((a,b) => a.length/a.parts >= b.length/b.parts ? a : b)
    longest.parts++
  }
  for (const {from,length,parts} of ranges)
    for (let n=1;n<parts;n++) stops.push(from + Math.round(n*length/parts/5)*5)
  stops.sort((a,b)=>a-b)

  let spent = 0, clock = start
  for (const task of tasks) {
    task.spans = []
    const end = spent + task.minutes
    while (spent < end) {
      const rest = spent === stops[0]
      if (rest) {
        stops.shift()
        clock += breakMinutes
      }
      const length = Math.min(end,stops[0] ?? end) - spent
      task.spans.push({ startTime:clock, minutes:length, rest })
      spent += length
      clock += length
    }
    task.startTime = task.spans[0].startTime
  }
}

function sessionRows(tasks) {
  const rows = []
  tasks.forEach((task,index) => {
    const spans = task.spans || [task]
    spans.forEach((span,part) => {
      if (span.rest) rows.push({type:'Break',title:'10-minute break',minutes:breakMinutes,
        startTime:span.startTime-breakMinutes,windowIndex:span.windowIndex || 0})
      const title = spans.length > 1 ? task.title+' · Block '+(part+1)+' of '+spans.length : task.title
      rows.push({...task, index, blockIndex:part, title, more:part<spans.length-1,
        startTime:span.startTime, minutes:span.minutes, windowIndex:span.windowIndex || 0})
    })
  })
  return rows.sort((a,b)=>(a.startTime ?? 1440)-(b.startTime ?? 1440))
}

function pauseMinutes(tasks) {
  return tasks.reduce((sum,t)=>sum+(t.spans?.filter(span=>span.rest).length || 0)*breakMinutes,0)
}

function personalizedPlan(draft) {
  if (!hasPlanAccess(draft.plan)) return new Map()
  if (draft.slots && (!validSlots(draft.slots) || !validSpecialWeeks(draft.specialWeeks))) return new Map()
  const dates = studyDates(draft)
  const start = draft.slots ? 0 : timeInMinutes(draft.time)
  const minutes = draft.hours * 60
  if (
    dates.length < 2 ||
    (!draft.slots && (!Number.isFinite(start) ||
    !Number.isInteger(minutes / 5) ||
    minutes < 60 ||
    minutes > 720 ||
    start + minutes > 1440))
  )
    return new Map()
  const source = studySequence(draft.plan)
  const days = new Map(dates.map((date) => [date, []]))
  // Keep the lighter final checklist separate even on a compressed schedule.
  if (draft.slots && source.length>=dates.length) assignWeeklyLessons(source,dates,draft,days)
  else source.forEach((tasks, n) => {
    const slot = Math.floor((n * (dates.length - 1)) / (source.length - 1))
    days.get(dates[slot]).push(...tasks)
  })
  if (draft.slots) balanceShortDays(dates,draft,days)
  for (const [index, date] of dates.entries()) {
    const tasks = consolidate(days.get(date))
    const last = index === dates.length - 1
    const sunday = date + ((7 - new Date(date).getUTCDay()) % 7) * dayMs
    if (tasks.length && !last && dates[index + 1] > sunday && draft.plan !== 'original' &&
        (!draft.slots || (tasks.length+1)*5 <= slotMinutes(slotsOn(draft,date)))) {
      tasks.push({
        id: 'weekly-' + index,
        title: 'Review this week’s error log',
        group: 'Weekly review',
        type: 'Revision'
      })
    }
    if (draft.slots) {
      if (!fitStudyWindows(tasks,slotsOn(draft,date),draft.focus,last)) return new Map()
      days.set(date,tasks)
      continue
    }
    if (tasks.length * 5 > minutes) return new Map()
    if (last) {
      // The two reminders shouldn't become timed study sessions.
      tasks[0].startTime = start
      tasks[0].minutes = 30
    } else {
      allocateSessions(tasks, minutes, start, draft.focus)
    }
    days.set(date, tasks)
  }
  return days
}

// Recommend a window that fits before the exam. Preserve the final month for
// students who explicitly want revision, even when their exam is further away.
function matchSchedule(today, exam, stage, hours, slots = null) {
  const end = Date.parse(exam)
  const fits = (months) => shiftMonths(end, -months) >= today
  if (!Number.isFinite(end) || end - today < 3 * dayMs) return null
  let plan = 'revision'
  if (stage !== 'revision' && fits(3)) {
    if (stage === 'basics' && hours >= 7) plan = 'intensive'
    else if (fits(12)) plan = stage === 'guided' ? 'original' : 'annual'
    else if (fits(6)) plan = 'structured'
    else plan = 'intensive'
  }
  if (plan === 'original' && !hasCurated()) return null
  const start = Math.max(today, shiftMonths(end, -plans[plan].months))
  const compressed = !fits(1)
  const settings = compressed
    ? { mode: 'start', start: iso(today), finish: iso(end - dayMs), hours }
    : { mode: 'exam', exam, hours }
  // Even studying every day may not accommodate the minimum task lengths.
  if (
    compressed && !slots && hasPlanAccess(plan) &&
    !personalizedPlan({ plan, ...settings, time: '08:00', week: [0, 1, 2, 3, 4, 5, 6] }).size
  )
    return null
  return { plan, start, settings }
}

function makePlan(draft) {
 if (draft.version!==2) return legacyPlan(draft)
 const days = personalizedPlan(draft)
 return draft.catchUp ? restoreCatchUp(days,draft) : days
}
// Existing browser saves keep their original dates and task IDs until edited.
function legacyPlan({plan='original',start,week,finish,exam,mode='start'}){
 const dates=[],length=plans[plan].days,original=plan==='original'
 if(!hasPlanAccess(plan))return new Map()
 const back=mode==='exam'
 const anchor=back?Date.parse(exam)-(original?38:1)*dayMs:Date.parse(start)
 const limit=!back&&finish?Date.parse(finish):Infinity
 if(!week.some(n=>Number.isInteger(n)&&n>=0&&n<7)||!Number.isFinite(anchor))return new Map()
 for(let d=anchor;d<=limit&&dates.length<length;d+=(back?-1:1)*dayMs){
  // Exam eve always has its own light checklist, even if it is a rest day.
  if((back&&!original&&d===anchor)||week.includes(new Date(d).getUTCDay()))dates.push(d)
 }
 if(back)dates.reverse()
 if(!dates.length)return new Map()
 const days=new Map(dates.map(d=>[d,[]]))
 const source=original?template:buildDays(plan)
 source.forEach((tasks,n)=>{
  // Keep the last day free of combined study sessions.
  const slot=original?Math.floor(n*dates.length/length):Math.floor(n*(dates.length-1)/(length-1))
  const date=dates[slot]
  const weekend=[0,6].includes(new Date(date).getUTCDay())
  for(const [k,task] of tasks.entries()){
   if(original){
    days.get(date).push({...task,id:n+'-'+k})
    continue
   }
   // Allocate weekend practice within the annual plan's six-hour target.
   const extra=plan==='annual'&&weekend&&task.id.endsWith('-pyq')&&task.minutes
     ?Math.max(0,360-tasks.reduce((sum,t)=>sum+t.minutes,0)):0
   days.get(date).push({...task,minutes:task.minutes+extra})
  }
 })
 if(!original){
  dates.forEach((d,i)=>{
   if(i===dates.length-1)return
   const weekday=new Date(d).getUTCDay()
   const nextSunday=d+((7-weekday)%7)*dayMs
   if(dates[i+1]>nextSunday){
    days.get(d).push({id:'weekly-'+i,title:'Reread the weekly error log',type:'Revision',group:'Weekly review',minutes:0})
   }
  })
 }
 return days
}

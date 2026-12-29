// Local minutes from midnight, indexed by Date.getUTCDay(). A Monday date
// identifies a single changed week. No conversion to the server's time zone.
function validSlots(slots, allowEmpty = false) {
  if (!Array.isArray(slots) || slots.length !== 7) return false
  let active = false
  for (const day of slots) {
    if (!Array.isArray(day)) return false
    let last = 0
    for (const span of day) {
      if (!Array.isArray(span) || span.length !== 2 || !span.every(Number.isInteger) ||
          span[0] < last || span[1] > 1440 || span[1]-span[0] < 5) return false
      last = span[1]
      active = true
    }
  }
  return allowEmpty || active
}

function validSpecialWeeks(changes) {
  if (changes == null) return true
  return typeof changes === 'object' && !Array.isArray(changes) &&
    Object.entries(changes).every(([day,slots]) =>
      /^\d{4}-\d\d-\d\d$/.test(day) && new Date(day).getUTCDay() === 1 &&
      iso(Date.parse(day)) === day && validSlots(slots,true))
}

function mondayOf(date) {
  return date - (new Date(date).getUTCDay()+6)%7 * dayMs
}

function slotsOn(draft, date) {
  const dates = draft.specialWeeks?.[iso(mondayOf(date))] || draft.slots
  return dates[new Date(date).getUTCDay()]
}

function slotMinutes(day) {
  return day.reduce((sum,[start,end])=>sum+end-start,0)
}

function inputClock(minutes) {
  const n = minutes % 1440
  return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
}

function slotSettings(slots) {
  const week = [1,2,3,4,5,6,0].filter(i=>slots[i].length)
  const total = slots.reduce((sum,day)=>sum+slotMinutes(day),0)
  return {slots,week,hours:total/60/week.length,time:inputClock(slots[week[0]][0][0])}
}

function weeklyPace(slots) {
  return slots.reduce((sum,day)=>sum+slotMinutes(day),0)/(7*60)
}

function weekTotal(slots) {
  return hours(slots.reduce((sum,day)=>sum+slotMinutes(day),0))
}

function weekSummary(slots) {
  return [1,2,3,4,5,6,0].filter(i=>slots[i].length)
    .map(i=>weekdays[i]+' '+slots[i].map(([a,b])=>clockTime(a)+'–'+clockTime(b)).join(', ')).join(' · ')
}

// Assign the additional lessons on compressed courses in proportion to
// available minutes. Preserve source order, the original IDs and exam eve.
function assignWeeklyLessons(source,dates,draft,days) {
  const ordinary = dates.slice(0,-1)
  const loads = ordinary.map(date=>slotMinutes(slotsOn(draft,date)))
  const total = loads.reduce((sum,n)=>sum+n,0)
  const spare = source.length-dates.length
  let elapsed = 0, offset = 0
  for (const [i,date] of ordinary.entries()) {
    elapsed += loads[i]
    const end = i+1+Math.round(spare*elapsed/total)
    for (; offset<end; offset++) days.get(date).push(...source[offset])
  }
  days.get(dates.at(-1)).push(...source.at(-1))
}

// A short day may fit only one or two activities. Move the excess to an
// adjacent study day in course order, keeping five minutes per activity.
function balanceShortDays(dates,draft,days) {
  const ordinary = dates.slice(0,-1)
  const capacities = ordinary.map(date=>Math.floor(slotMinutes(slotsOn(draft,date))/5))
  const groups = ordinary.map(date=>consolidate(days.get(date)))
  if (groups.every((tasks,i)=>tasks.length<=capacities[i])) return
  const work = groups.flat()
  let remaining = capacities.reduce((sum,n)=>sum+n,0)
  if (remaining<work.length) return
  let offset = 0, target = 0
  for (const [i,date] of ordinary.entries()) {
    target += groups[i].length
    remaining -= capacities[i]
    const end = Math.max(work.length-remaining,Math.min(offset+capacities[i],target))
    days.set(date,work.slice(offset,end))
    offset = end
  }
}

// When possible, shift a lesson boundary by a few minutes so nobody has
// to resume a lesson for just a minute or two after a class or a break.
function alignLessons(tasks,segments) {
  let limit = 0, spent = 0, index = 0
  for (const segment of segments) {
    limit += segment.minutes
    while (index<tasks.length-1) {
      const task = tasks[index], next = tasks[index+1]
      const delta = limit-spent-task.minutes
      if (Math.abs(delta)<5 && task.minutes+delta>=5 && next.minutes-delta>=5) {
        task.minutes += delta
        next.minutes -= delta
      }
      if (spent+task.minutes>limit) break
      spent += task.minutes
      index++
    }
  }
}

// A timeline consists only of the selected windows. Breaks stay inside a
// window and gaps between windows never become calendar or study time.
function fitStudyWindows(tasks, windows, focus, finalDay = false) {
  if (!tasks.length) return true
  const day = []
  for (const [start,end] of windows) {
    if (day.at(-1)?.[1] === start) day.at(-1)[1] = end
    else day.push([start,end])
  }
  const total = slotMinutes(day)
  if (finalDay) {
    const task = tasks[0]
    let left = Math.min(30,total)
    task.startTime = day[0][0]
    task.spans = []
    task.minutes = left
    for (const [windowIndex,[a,b]] of day.entries()) {
      const minutes = Math.min(b-a,left)
      task.spans.push({startTime:a,minutes,windowIndex})
      left -= minutes
      if (!left) break
    }
    return true
  }
  if (total < tasks.length*5) return false
  if (day.length === 1 && total >= 60 && total%5 === 0) {
    allocateSessions(tasks,total,day[0][0],focus)
    return true
  }
  const mock = tasks.find(t=>t.id.endsWith('-mock'))
  // Put a full paper in one slot. Keep enough time for its other activities.
  let paper = -1
  if (mock && tasks.length>1 && total>=240 && total-180>=(tasks.length-1)*5) {
    const onlyReview = tasks.length===2 && tasks.some(t=>t.id.endsWith('-analysis'))
    paper = day.findIndex(([a,b],i)=>(!onlyReview || i===0) &&
      (b-a>=195 || (b-a===180 && i<day.length-1)))
  }
  const flexible = paper<0 ? tasks : tasks.filter(t=>t!==mock)
  let allowance = Math.floor((total-(paper<0?0:180)-flexible.length*5)/breakMinutes)
  const segments = []
  for (const [windowIndex,[start,end]] of day.entries()) {
    let begin = start
    let rest = false
    if (windowIndex === paper) {
      mock.startTime = start
      mock.minutes = 180
      mock.spans = [{startTime:start,minutes:180,windowIndex}]
      begin += 180
      if (begin===end) continue
      if (allowance>0) {
        rest = true
        begin += breakMinutes
        allowance--
      }
    }
    const available = end-begin
    const wanted = available<60 ? 0 : Math.max(1,Math.ceil(available/60)-1)
    const count = Math.min(allowance,wanted)
    allowance -= count
    const study = available - count*breakMinutes
    let used = 0
    for (let i=0;i<=count;i++) {
      const minutes = Math.round(study*(i+1)/(count+1))-used
      segments.push({startTime:begin+used+i*breakMinutes,minutes,windowIndex,rest:rest || i>0})
      used += minutes
    }
  }
  // Preserve a single checkbox if an activity spans a break or a class.
  const budget = segments.reduce((sum,part)=>sum+part.minutes,0)
  const analysis = flexible.find(t=>t.id.endsWith('-analysis'))
  if (paper>=0 && analysis) {
    // Review always follows the paper, even when the long window is later.
    const others = flexible.filter(t=>t!==analysis)
    const after = segments.filter(s=>s.windowIndex>=paper).reduce((sum,s)=>sum+s.minutes,0)
    const review = Math.min(after,Math.max(5,Math.round(budget/3)),budget-others.length*5)
    if (others.length && review>=5) {
      allocateTime(others,budget-review,0,focus,false)
      analysis.minutes = review
      flexible.splice(0,flexible.length,...others,analysis)
    } else allocateTime(flexible,budget,0,focus,false)
  } else allocateTime(flexible,budget,0,focus,false)
  alignLessons(flexible,segments)
  let index = 0, used = 0
  for (const task of flexible) {
    task.spans = []
    let left = task.minutes
    while (left>0) {
      const segment = segments[index]
      const minutes = Math.min(left,segment.minutes-used)
      task.spans.push({startTime:segment.startTime+used,minutes,
        rest:used===0 && segment.rest,windowIndex:segment.windowIndex})
      left -= minutes
      used += minutes
      if (used===segment.minutes) {index++; used=0}
    }
    task.startTime = task.spans[0].startTime
  }
  return true
}

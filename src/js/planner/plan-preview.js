// Samples never open an account or reuse saved tasks. Paid schedules never appear in a sample.
const freePlanIds = ['intensive','structured','annual']

function sampleWeek(plan, start, daily=plans[plan]?.hours, time='08:00') {
  if (!freePlanIds.includes(plan)) return []
  const days = makePlan({
    plan,version:2,mode:'start',start,week:studyWeek,time,hours:daily
  })
  return Array.from(days).slice(0,7)
}

// Count tasks before the agenda splits them into study blocks and breaks.
// Dates in the plan are in ascending order. Show yesterday first for catch-up.
function timetableProgress(days, checked, today) {
  let complete = 0, total = 0, pending = 0, current, future
  const missed = []
  for (const [date,tasks] of days) {
    const open = tasks.filter(task => !checked[task.id])
    total += tasks.length
    complete += tasks.length - open.length
    if (!open.length) continue
    if (date < today) {
      pending += open.length
      missed.push({date,tasks:open})
    } else if (date === today) current = {date,task:open[0]}
    else future ??= {date,task:open[0]}
  }
  missed.reverse()
  const latest = missed[0]
  const yesterday = latest?.date === today - dayMs ? latest.tasks.length : 0
  const next = current || (latest ? {date:latest.date,task:latest.tasks[0]} : future)
  return {total,complete,next,pending,yesterday,missed}
}

function nextStudy(schedule, today) {
  const result = timetableProgress(makePlan(schedule),schedule.checked,today)
  return result.total ? result : null
}

// Both lists have a single tab stop. Arrow keys move the selection with focus.
function previewNavigation(items) {
  items.forEach((button,index)=>{
    button.addEventListener('keydown',event=>{
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      const last = items.length-1
      const next = {
        ArrowLeft:index-1, ArrowUp:index-1, ArrowRight:index+1, ArrowDown:index+1,
        Home:0, End:last
      }[event.key]
      if (typeof next!=='number') return
      event.preventDefault()
      const target = items[(next+items.length)%items.length]
      target.focus()
      target.click()
    })
  })
}

function selectPreview(button,selected) {
  button.setAttribute('aria-pressed',String(selected))
  button.tabIndex = selected ? 0 : -1
}

// A preview is a scratchpad. Only the customization form can save a change.
function initWeekPreview(initial) {
  let plan = freePlanIds.includes(initial) ? initial : 'structured'
  const start = iso(todayUTC())
  const choices = new Map()
  const buttons = document.querySelectorAll('.planCards button[data-plan]')
  const panel = $('#previewWeek')
  let day = 0, week
  panel.innerHTML = `
    <div class="previewHead">
      <h2 id="weekTitle">Sample week <span></span></h2>
      <div class="adjustHours" role="group" aria-label="Daily time including breaks">
        <button aria-label="Reduce daily study time">${icon('minus')}</button>
        <output aria-live="polite"></output>
        <button aria-label="Increase daily study time">${icon('plus')}</button>
      </div>
    </div>
    <div class="dateStrip" role="group" aria-label="Preview day"></div>
    <div class="paceLine">
      <label>Start <select aria-label="Start studying at"></select>${icon('chevron')}</label>
      <div class="workload">
        <span></span>
        <button class="breakToggle" aria-expanded="false" aria-controls="previewRows">
          <span></span>${icon('chevron')}
        </button>
      </div>
    </div>
    <div class="dayRows" id="previewRows" aria-live="polite"></div>
    <div class="previewBottom">
      <button id="downloadWeek" title="Download the sample week as an ICS calendar">${icon('download')} Download week</button>
      <a class="primary row" id="usePlan"></a>
    </div>`
  const minus = panel.querySelector('.adjustHours button')
  const plus = panel.querySelector('.adjustHours button:last-child')
  const select = panel.querySelector('select')
  const toggle = panel.querySelector('.breakToggle')
  const startPlan = $('#usePlan')
  const strip = panel.querySelector('.dateStrip')
  const dayRows = panel.querySelector('.dayRows')
  const times = Array.from({length:48},(_,n)=>n*30)
  select.innerHTML = times.map(t=>`<option value="${t}">${clockTime(t)}</option>`).join('')

  // Each plan keeps its own time budget while comparing the sample days.
  function settings() {
    if (!choices.has(plan)) choices.set(plan,{daily:plans[plan].hours,at:480,edited:false})
    return choices.get(plan)
  }
  const startAt = () => new Date(settings().at*60000).toISOString().slice(11,16)

  function showDay(index,animate=true) {
    day = index
    const [,tasks] = week[index]
    const rest = pauseMinutes(tasks)
    strip.querySelectorAll('button').forEach((button,i)=>selectPreview(button,i===index))
    $('.workload span').textContent = tasks.length ? hours(timeOf(tasks))+' study' : 'Rest day'
    const expanded = rest>0 && toggle.getAttribute('aria-expanded')==='true'
    toggle.hidden = !rest
    toggle.title = expanded ? 'Hide breaks' : 'Show breaks'
    toggle.querySelector('span').textContent = hours(rest)+' breaks'
    toggle.setAttribute('aria-label',toggle.title+' · '+hours(rest)+' total')
    const rows = expanded ? sessionRows(tasks) : tasks
    dayRows.innerHTML = rows.map(task=>previewRow(task,expanded)).join('') ||
      '<p>No sessions today. Take a break or catch up on a missed topic.</p>'
    if (animate) moveElement(dayRows,[{opacity:.45,translate:'0 4px'},{opacity:1,translate:'0 0'}],180)
  }

  function refresh(animate=true) {
    const {daily,at} = settings()
    week = sampleWeek(plan,start,daily,startAt())
    minus.disabled = daily<=1
    plus.disabled = daily>=12 || at+(daily+.5)*60>1440
    panel.querySelector('.adjustHours output').textContent = daily+' h / day'
    select.value = String(at)
    $('#hourHand').setAttribute('transform','rotate('+(at%720)/2+')')
    $('#minuteHand').setAttribute('transform','rotate('+(at%60)*6+')')
    for (const option of select.options) option.disabled = Number(option.value)+daily*60>1440
    if (!strip.childElementCount) {
      strip.innerHTML = week.map(([date])=>`<button aria-label="${fmt(date,{weekday:'long',day:'numeric',month:'long'})}">
        <span>${fmt(date,{weekday:'short'})}</span>${new Date(date).getUTCDate()}</button>`).join('')
      const dates = strip.querySelectorAll('button')
      dates.forEach((button,i)=>button.onclick=()=>showDay(i))
      previewNavigation(dates)
    }
    for(const button of buttons) selectPreview(button,button.getAttribute('data-plan')===plan)
    $('#weekTitle span').textContent = plans[plan].duration.toLowerCase()+' · '+weekLabel(week[0][0])
    const active = config?.plan===plan && !settings().edited
    const saved = savedPlan(plan)
    startPlan.href = active?'#calendar':'#setup/'+plan
    const label = active?'Open timetable':!canPlan()?'Sign in to customize':saved?'Edit saved plan':'Customize plan'
    startPlan.innerHTML = label+' '+icon('arrow')
    showDay(day,animate)
  }
  function change(duration,at) {
    if (duration<1 || duration>12 || at+duration*60>1440) return
    choices.set(plan,{daily:duration,at,edited:true})
    refresh()
  }
  // Keep vertical scrolling and pinch zoom native. A horizontal swipe moves one day.
  let touch
  dayRows.addEventListener('touchstart',event=>{
    touch = event.touches.length===1 ? event.touches[0] : null
  },{passive:true})
  dayRows.addEventListener('touchcancel',()=>{touch=null})
  dayRows.addEventListener('touchend',event=>{
    if (!touch) return
    const end = event.changedTouches[0]
    const dx = end.clientX-touch.clientX
    const dy = end.clientY-touch.clientY
    touch = null
    if (Math.abs(dx)<55 || Math.abs(dx)<Math.abs(dy)*2) return
    const next = day-Math.sign(dx)
    if (week[next]) showDay(next)
  },{passive:true})
  previewNavigation(buttons)
  buttons.forEach(button=>button.addEventListener('click',()=>{
    plan = button.getAttribute('data-plan')
    refresh()
  }))
  minus.onclick = () => change(settings().daily-.5,settings().at)
  plus.onclick = () => change(settings().daily+.5,settings().at)
  select.onchange = () => change(settings().daily,Number(select.value))
  toggle.onclick = () => {
    toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'))
    showDay(day)
  }
  $('#downloadWeek').onclick = () => {
    if (freePlanIds.includes(plan) && week.length===7) {
      downloadCalendar(new Map(week),plan,'gategrid-sample-')
    }
  }
  startPlan.onclick = e => {
    // Don't overwrite a student's custom weeks with the uniform sample.
    if (savedPlan(plan) || !settings().edited) return
    e.preventDefault()
    openRecommendation({plan,sample:true,settings:{start,mode:'start',week:studyWeek,hours:settings().daily,time:startAt()}})
  }
  refresh(false)
}

function previewRow(task,expanded) {
  const t = task.startTime
  const stamp = `<time>${t==null?'Reminder':clockTime(t)}</time>`
  const mins = `<span class="length">${hours(task.minutes)}</span>`
  if (task.type==='Break') return `<div class="scheduleRow restSlot">${stamp}${icon('coffee')}<span>Break</span>${mins}</div>`
  const shortNames = {
    pyq:'Previous-year questions', sheet:'Update subject notes', review:'Recall and review',
    apt:'General aptitude practice', analysis:'Review mock answers', mock:task.title
  }
  const kind = task.id.split('-').at(-1)
  const short = shortNames[kind] || task.title.replace(/^Learn · /,'')
  const title = expanded && task.spans?.length>1 ? short.split(' · Block ')[0]+' · '+(task.blockIndex+1)+'/'+task.spans.length : short
  const blockList = expanded ? [task] : task.spans || [task]
  const intervals = blockList.map(block=>block.startTime===undefined ? '' :
    clockTime(block.startTime)+' – '+clockTime(block.startTime+block.minutes)).filter(Boolean)
  const label = task.title===title ? groupName(task) : task.title
  const related = task.refs?.[0]
  const link = related ? `<a href="${url(related[0],related[1])}">Open lesson ${icon('arrow')}</a>` :
    task.papers ? `<a href="#papers">Past papers ${icon('arrow')}</a>` : ''
  return `<details class="previewTask">
    <summary class="scheduleRow">${stamp}<i class="slotDot ${task.type}"></i>
      <b>${title}</b>${mins}${icon('chevron')}</summary>
    <div class="blockInfo"><b>${label}</b><span>${intervals.join(' · ')}</span>${link}</div>
  </details>`
}

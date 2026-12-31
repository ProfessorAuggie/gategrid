// The timetable chart groups work by scheduled date. Study activity uses completion dates.
// Use calendar days (including days off) for short ranges and weeks for long plans.
function taskSeries(days,checked,today,range) {
  const dates = [...days.keys()]
  if (!dates.length) return []
  const first = dates[0], last = dates.at(-1)
  const step = !range && last-first >= 45*dayMs ? 7 : 1
  const end = range ? Math.min(last,Math.max(today,first+(range-1)*dayMs)) : last
  const start = range ? Math.max(first,end-(range-1)*dayMs) : first
  const points = []
  for (let from=start; from<=end; from+=step*dayMs) {
    const to = Math.min(end,from+(step-1)*dayMs)
    let count = 0, done = 0, firstTask, unfinished
    for (let date=from; date<=to; date+=dayMs) {
      const tasks = days.get(date) || []
      if (tasks.length) firstTask ??= date
      count += tasks.length
      for (const task of tasks) {
        if (checked[task.id]) done++
        else unfinished ??= date
      }
    }
    points.push({from,to,count,done,open:unfinished ?? firstTask ?? from,
      // Future dates have no result yet. Preserve existing marks after a reschedule.
      measured:from<=today || done>0})
  }
  return points
}

function chartScale(maximum) {
  const unit = 10 ** Math.floor(Math.log10(Math.max(maximum/4,1)))
  const step = [1,2,2.5,5,10].map(n=>n*unit).find(n=>Number.isInteger(n) && n*4>=maximum)
  const ticks = Math.max(2,Math.ceil(maximum/step))
  return {maximum:ticks*step,ticks}
}

function chartGrid(scale) {
  return Array.from({length:scale.ticks+1},(_,index)=>
    `<div class="graphGrid" aria-hidden="true" style="bottom:${index*100/scale.ticks}%"><span>${index*scale.maximum/scale.ticks}</span></div>`
  ).join('')
}

const shortSubject = ['EM','DL','COA','DS','AL','TOC','CD','OS','DB','CN','GA']

function initSubjectChart() {
  const card = $('#subjectChart')
  card.innerHTML = `
    <div class="graphTitle">
      <h2 id="subjectChartTitle">By subject</h2>
      <div class="chartSwitch" role="group" aria-label="Compare subjects by">
        <button aria-pressed="true">Topics</button>
        <button aria-pressed="false">Quizzes</button>
      </div>
    </div>
    <div class="graphKey"></div>
    <div class="graphPlot">
      <div class="barGrid"></div>
      <div class="subjectBars" role="group" aria-label="Select a subject">
        ${subjects.map((_,i)=>`<button aria-pressed="false">
          <span class="subjectColumn" aria-hidden="true"><span></span></span>
          <span class="columnLabel">${shortSubject[i]}</span></button>`).join('')}
      </div>
    </div>
    <div class="chartReadout">
      <div aria-live="polite"></div>
      <button aria-haspopup="dialog"></button>
    </div>`
  const switches = card.querySelectorAll('.chartSwitch button')
  selectPreview(switches[1],false)
  switches.forEach((button,index)=>button.onclick=()=>{
    if (button.getAttribute('aria-pressed')==='true') return
    switches.forEach(item=>selectPreview(item,item===button))
    card.classList.toggle('quizChart',index===1)
    updateSubjectChart(studySummary().rows)
    moveElement(card.querySelector('.subjectBars'),[{opacity:.3},{opacity:1}],240)
  })
  previewNavigation(switches)
  previewNavigation(card.querySelectorAll('.subjectBars button'))
}

// Update the selected subject in place when a checklist or a quiz changes.
function updateSubjectChart(rows) {
  const card = $('#subjectChart')
  const quizzes = card.classList.contains('quizChart')
  const scale = quizzes ? {maximum:3,ticks:3} : chartScale(Math.max(...counts))
  const current = card.querySelector('.subjectBars [aria-pressed=true]')
  const bars = [...card.querySelectorAll('.subjectBars button')]
  const action = card.querySelector('.chartReadout button')
  const detail = card.querySelector('.chartReadout div')
  const legend = quizzes ? ['Correct','Incorrect','Not taken'] : ['Completed','Remaining']
  card.querySelector('.graphKey').innerHTML = legend.map(text=>`<span>${text}</span>`).join('')
  card.querySelector('.barGrid').innerHTML = chartGrid(scale)

  function description(i) {
    const row = rows[i]
    if (!quizzes) return row.complete+' of '+counts[i]+' topics'
    return row.correct==null ? 'Quiz not taken' : row.correct+' of 3 correct · latest quiz'
  }
  function select(i) {
    bars.forEach((bar,j)=>selectPreview(bar,i===j))
    detail.innerHTML = `<b>${subjects[i][0]}</b>${description(i)}`
    action.innerHTML = (quizzes ? rows[i].correct==null?'Take quiz':'Retake' : 'Checklist') + icon('arrow')
    action.onclick = () => quizzes ? quiz(i) : study(i,true)
  }
  bars.forEach((bar,i)=>{
    const row = rows[i]
    const size = quizzes ? 3 : counts[i]
    const value = quizzes ? row.correct : row.complete
    bar.setAttribute('aria-label',subjects[i][0]+', '+description(i))
    bar.classList.toggle('unattempted',value==null)
    bar.style.setProperty('--size',100*size/scale.maximum+'%')
    bar.style.setProperty('--value',100*(value ?? 0)/size+'%')
    bar.onclick = () => select(i)
    bar.onpointerenter = e => {
      if (e.pointerType==='mouse' && !card.querySelector('.subjectBars:focus-within')) select(i)
    }
  })
  const initial = current ? bars.indexOf(current) : rows.findIndex(row=>row.complete>0)
  select(Math.max(0,initial))
}

function drawStatusChart(rows,filter) {
  const card = $('#statusChart')
  const groups = [['completed','Completed'],['started','In progress'],['new','Not started']]
  let offset = 0
  const sections = groups.map(([id,name])=>{
    const size = rows.filter(row=>row.status===id).length
    const percent = 100*size/rows.length
    const arc = `<circle class="${id}" data-status="${id}" cx="70" cy="70" r="58" pathLength="100"
      stroke-dasharray="${percent} 100" stroke-dashoffset="${-offset}"/>`
    offset += percent
    return {id,name,size,arc}
  })
  const active = sections.find(group=>group.id===filter)
  card.innerHTML = `<div class="graphTitle"><h2 id="statusChartTitle">Subject status</h2></div>
    <div class="statusBody">
      <div class="statusPie">
        <svg aria-hidden="true" viewBox="0 0 140 140">${sections.filter(s=>s.size).map(s=>s.arc).join('')}</svg>
        <b>${active?.size ?? rows.length}</b>${active?.name ?? 'Subjects'}
      </div>
      <div class="statusLegend">${sections.map(({id,name,size})=>
        `<button data-status="${id}" class="${id}" aria-pressed="${filter===id}">${name}<b>${size}</b>${icon('next')}</button>`
      ).join('')}</div>
    </div>
    <div class="chartReadout"><span>Select a status to filter the list below.</span></div>`
  card.onclick = e => {
    const target = e.target.closest('[data-status]')
    if (!target) return
    const select = $('#progressFilter')
    select.value = filter===target.dataset.status ? '' : target.dataset.status
    updateDashboard()
    select.focus({preventScroll:true})
    $('.breakdownHeading').scrollIntoView({block:'start'})
  }
}

function drawTaskChart(days,checked,today) {
  const card = $('#planChart')
  const previous = card.querySelector('.chartSwitch [aria-pressed=true]')?.dataset.range
  card.innerHTML = `
    <div class="graphTitle">
      <h2 id="taskChartTitle">Timetable tasks</h2>
      <div class="chartSwitch" role="group" aria-label="Timetable date range">
        <button data-range="7">7 days</button>
        <button data-range="30">30 days</button>
        <button data-range="0">All</button>
      </div>
    </div>
    <div class="graphKey"><span>Done</span><span>Planned</span><small></small></div>
    <div class="graphPlot"></div>
    <div class="chartReadout">
      <div></div>
      <a class="row" href="#calendar">Open day ${icon('arrow')}</a>
    </div>`
  const switches = card.querySelectorAll('.chartSwitch button')
  const plot = card.querySelector('.graphPlot')
  const link = card.querySelector('.chartReadout a')
  const shortDate = date => fmt(date,{day:'numeric',month:'short'})

  function draw(button) {
    switches.forEach(item=>selectPreview(item,item===button))
    const series = taskSeries(days,checked,today,Number(button.dataset.range))
    const weekly = series[0].to!==series[0].from
    card.querySelector('.graphKey small').textContent = weekly ? 'By scheduled week' : 'By scheduled day'
    const scale = chartScale(Math.max(...series.map(p=>p.count)))
    const last = series.length-1
    const x = i => last ? 100*i/last : 50
    const y = count => count*100/scale.maximum
    const coords = (p,i,key) => (x(i)*6)+','+(160-y(p[key])*1.6)
    // Leave the done line open where there are only future assignments.
    const planned = series.map((p,i)=>coords(p,i,'count')).join(' ')
    const results = series.filter(p=>p.from<=today)
    const done = results.map((p,i)=>coords(p,i,'done')).join(' ')
    const labels = Math.min(4,series.length)
    plot.innerHTML = chartGrid(scale)+`
      <svg viewBox="0 0 600 160" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="taskWash" x2="0" y2="1">
          <stop stop-color="currentColor" stop-opacity=".25"/>
          <stop offset="1" stop-color="currentColor" stop-opacity=".02"/>
        </linearGradient></defs>
        ${done?`<polygon fill="url(#taskWash)" points="0,160 ${done} ${x(results.length-1)*6},160"/>`:''}
        <polyline class="plannedLine" points="${planned}"/>
        ${done?`<polyline class="doneLine" points="${done}"/>`:''}
      </svg>
      ${series.map((p,i)=>{
        const plannedDot = series.length<=7
        const doneDot = p.measured && (plannedDot || results.length===1 || p.from>today)
        return (plannedDot ? `<i class="taskMark" style="left:${x(i)}%;bottom:${y(p.count)}%"></i>` : '') +
          (doneDot ? `<i class="taskMark doneMark" style="left:${x(i)}%;bottom:${y(p.done)}%"></i>` : '')
      }).join('')}
      ${Array.from({length:labels},(_,n)=>{
        const index = Math.round(last*n/Math.max(1,labels-1))
        return `<span class="tickDate" style="left:${x(index)}%">${shortDate(series[index].from)}</span>`
      }).join('')}
      <div class="taskCursor" aria-hidden="true"><i class="taskMark"></i><i class="taskMark doneMark"></i></div>
      <div class="taskTip" aria-hidden="true"></div>
      <input class="taskSlider" type="range" min="0" max="${last}" step="1" aria-label="Explore tasks by scheduled ${weekly?'week':'day'}">`
    const slider = plot.querySelector('input')
    const tip = plot.querySelector('.taskTip')
    const cursor = plot.querySelector('.taskCursor')
    const marks = cursor.querySelectorAll('.taskMark')
    function select(i) {
      const point = series[i]
      slider.value = String(i)
      const date = weekly ? shortDate(point.from)+' – '+fmt(point.to) : fmt(point.from,{weekday:'short',day:'numeric',month:'short',year:'numeric'})
      const result = !point.count ? 'No tasks scheduled' : point.measured ?
        point.done+' of '+point.count+' tasks done' : point.count+' planned · Upcoming'
      slider.setAttribute('aria-valuetext',date+', '+result)
      card.querySelector('.chartReadout div').innerHTML = `<b>${date}</b>${result}`
      if (weekly) link.innerHTML = 'Open '+shortDate(point.open)+' '+icon('arrow')
      link.onclick = () => {
        selected = point.open
        sessionStorage.selectedPlanDay = selected
      }
      cursor.style.left = x(i)+'%'
      marks[0].style.bottom = y(point.count)+'%'
      marks[1].hidden = !point.measured
      marks[1].style.bottom = y(point.done)+'%'
      tip.style.left = 'clamp(67px,'+x(i)+'%,100% - 67px)'
      tip.style.top = y(point.count)>55 ? '65%' : '12%'
      tip.innerHTML = `<b>${weekly?shortDate(point.from)+' – '+shortDate(point.to):shortDate(point.from)}</b>${result}`
    }
    slider.oninput = () => select(slider.valueAsNumber)
    slider.onpointermove = event => {
      if (event.pointerType!=='mouse' || event.buttons) return
      const bounds = plot.getBoundingClientRect()
      const index = Math.min(last,Math.max(0,Math.round(last*(event.clientX-bounds.left)/bounds.width)))
      if (index!==slider.valueAsNumber) select(index)
    }
    const active = series.findIndex(p=>p.from<=today && p.to>=today)
    select(active>=0 ? active : series[0].from>today ? 0 : last)
    moveElement(plot.querySelector('svg'),[{opacity:.25,scale:'1 .7'},{opacity:1,scale:'1 1'}],360)
  }
  switches.forEach(button=>button.onclick=()=>draw(button))
  previewNavigation(switches)
  draw([...switches].find(button=>button.dataset.range===previous) || switches[0])
}

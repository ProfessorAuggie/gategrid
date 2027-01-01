// A completion belongs to the day it was checked. The timetable answers a
// different question: which of the tasks assigned to this week are still open?
function reportWeek(start,today,study,live,planDays,checked={}) {
  const history = study.activity
  const days = studyWeekTime(start,study.studyTime,live,planDays)
  const latest = new Map()
  const pending = []
  let actual=0, planned=0, previous=0, completed=0, topics=0, reviews=0, quizzes=0, unscored=0
  let assigned=0, finished=0, openToday=0, upcoming=0, overdue=0, activeDays=0
  for (const day of days) {
    const date = day.date
    const key = iso(date)
    const tasks = planDays?.get(date) || []
    assigned += tasks.length
    planned += day.planned || 0
    if (date>today) {
      day.actual = 0
      upcoming += tasks.length
      continue
    }
    const open = tasks.filter(task=>!checked[task.id])
    finished += tasks.length-open.length
    if (date===today) openToday = open.length
    else if (open.length) {
      pending.push({date,count:open.length,minutes:timeOf(open)})
      overdue += open.length
    }
    actual += day.actual
    previous += studyDuration(study.studyTime,live,date-7*dayMs)
    const [tasksDone,studied,tests,rounds=0,past=0,drills=0] = history?.days[key] || [0,0,0]
    if (tasksDone+studied+tests+rounds+past+drills) activeDays++
    completed += tasksDone
    topics += studied
    reviews += rounds
    quizzes += tests
    const scores = Object.entries(history?.scores?.[key] || {})
    unscored += tests-scores.length
    for (const [i,score] of scores) latest.set(i,{i:Number(i),score,date})
  }
  const results = [...latest.values()].sort((a,b)=>a.score-b.score || a.i-b.i)
  const correct = results.reduce((sum,result)=>sum+result.score,0)
  const questions = results.length*3
  return {start,days,actual,planned,previous,completed,topics,reviews,quizzes,unscored,
    assigned,finished,openToday,upcoming,overdue,pending,results,correct,questions,activeDays,
    accuracy:questions ? Math.round(100*correct/questions) : null}
}

function reportFocus(week) {
  const weakest = week.results[0]
  if (weakest && weakest.score<3) {
    const name = subjects[weakest.i][0]
    const missed = 3-weakest.score
    return {title:'Revisit '+name,
      text:'You got '+weakest.score+' of 3 correct. Review the '+(missed===1?'missed question':'questions you missed')+' and try the quiz again without notes.',
      action:'Retry quiz',quiz:weakest.i}
  }
  if (week.overdue) {
    const first = week.pending[0]
    const action = first.minutes ? 'Set aside '+hours(first.minutes)+' for' : 'Finish'
    return {title:'Start with '+fmt(first.date,{weekday:'long'})+'’s work',
      text:action+' the '+first.count+' remaining '+(first.count===1?'task':'tasks')+' from '+reviewDateLabel(first.date)+'.'+
        (week.pending.length>1?' Then move on to the next day with unfinished work.':''),
      action:'Open that day',date:first.date}
  }
  if (week.topics && !week.quizzes) {
    return {title:'Test your recall',text:'You checked off '+topicCountLabel(week.topics)+'. Try a short quiz on one of those subjects before starting a new topic.',
      action:'Choose a quiz',href:'#practice'}
  }
  if (week.planned && week.actual<week.planned && !week.upcoming && !week.openToday) {
    return {title:'Protect a study block',text:'Your timer recorded '+studyTimeLabel(week.actual)+' out of '+studyTimeLabel(week.planned)+' planned. Pick a study window you can repeat next week.',
      action:'View timetable',href:'#calendar'}
  }
  if (week.results.length || week.reviews || week.topics) {
    return {title:'Space out your revision',text:'Before adding a new topic, explain a familiar one from memory. Check your next review dates to plan a short recap.',
      action:'View reviews',href:'#reviews'}
  }
  if (week.activeDays && !week.actual && !week.completed && !week.quizzes) {
    return {title:'Review your practice',text:'Check your past-paper results. Retry any mistakes and compare your answers with the official key.',
      action:'Open past papers',href:'#papers'}
  }
  return week.actual || week.completed ?
    {title:'Check what stuck',text:'Try a three-question quiz on the subject you studied most. Use any mistakes to choose what to revise next.',
      action:'Choose a quiz',href:'#practice'} :
    {title:'Start with one topic',text:'Pick a topic, study it and tick it off when you can explain it. GateGrid will schedule your first review.',
      action:'Open syllabus',href:'#syllabus'}
}

function weeklyHelp() {
  show('Weekly report','How the report works',`<p>Weeks run from Monday to Sunday in your local time. The line chart adds up focus time as the week goes on. Choose a day for its individual totals.</p>
    <p>Focused time comes from your timer. Planned hours include the whole week, excluding gaps and breaks. The comparison with last week uses the same weekdays through today.</p>
    <p>Finished tasks count on the day you completed them, including catch-up work. A task, topic, review, quiz or past question counts toward an active day. Topic drills count toward active days. See <a href="#topics">Topic analysis</a> for practice accuracy. Pending tasks are unfinished assignments from earlier days in this week. Timetable figures use the current plan, so editing it can change earlier reports.</p>
    <p>Quiz accuracy uses the latest dated result per subject in the selected week. Repeat attempts on the same day replace that score. Older quizzes without dated scores count as activity only.</p>`)
}

function reportAdvice(focus) {
  const action = focus.action+' '+icon('arrow')
  const link = focus.quiz!==undefined ? `<button data-quiz="${focus.quiz}">${action}</button>` :
    focus.date!==undefined ? `<a href="#calendar" data-day="${focus.date}">${action}</a>` :
    `<a href="${focus.href}">${action}</a>`
  return `<aside class="reportAdvice">
    <svg class="reportFlight" aria-hidden="true" viewBox="0 0 220 96" fill="none">
      <path d="M2 72C33 46 103 54 104 25S51 18 68 49 124 93 163 39" stroke="#9ac6ff" stroke-width="2" stroke-dasharray="4 6" stroke-linecap="round"/>
      <g stroke="#142f65" stroke-width="2" stroke-linejoin="round">
        <path fill="#ffcb64" d="m133 25 79-19-36 70-10-28Z"/>
        <path fill="#e8f2ff" d="m133 25 79-19-56 35Z"/>
        <path fill="#9ab9ff" d="m156 41 56-35-46 42-11 11Z"/>
        <path fill="#fff" d="m166 48-11 11 5-15Z"/>
      </g>
      <path d="m116 58 3 10 10 3-10 3-3 10-3-10-10-3 10-3Z" fill="#ffcb64"/>
    </svg>
    <div class="row">${icon('compass')} Next week’s focus</div>
    <h2>${focus.title}</h2><p>${focus.text}</p>${link}
  </aside>`
}

function reportStats(week,hasPlan) {
  const {planned,actual,accuracy,completed,overdue,activeDays,correct,questions} = week
  function metric(symbol,title,value,detail) {
    return `<div><dt class="row">${icon(symbol)}${title}</dt><dd>${value}</dd><dd>${detail}</dd></div>`
  }
  const pending = overdue ? 'From earlier days' : week.assigned ? 'No missed tasks' : 'No tasks planned'
  return `<dl class="reportStats">
    ${metric('timer','Focused',studyTimeLabel(actual),planned?studyTimeLabel(planned)+' planned':'On the study timer')}
    ${metric('checklist','Tasks finished',completed,activeDays+(activeDays===1?' active day':' active days'))}
    ${metric('clock','Pending',hasPlan?overdue:'—',hasPlan?pending:'No active timetable')}
    ${metric('Practice','Quiz accuracy',accuracy===null?'—':accuracy+'%',questions?correct+' of '+questions+' correct':week.quizzes?'Scores unavailable':'No quizzes taken')}
  </dl>`
}

function reportTasks(week,timetable,today) {
  const {assigned,finished,openToday,upcoming,pending,overdue} = week
  const dayLink = (date,label,count)=>`<a class="reportRow" data-day="${date}" href="#calendar">
    <span>${label}</span><b>${count} left</b>${icon('next')}</a>`
  if (!timetable.days) return `<p>Use a timetable to compare weekly targets with your study time and see pending tasks here.</p>
    <a class="row" href="${timetable.href}">${timetable.detail} ${icon('arrow')}</a>`
  if (!assigned) return '<p>No tasks scheduled for this week.</p><a class="row" href="#calendar">View timetable '+icon('arrow')+'</a>'
  return `<p>${finished} of ${assigned} scheduled tasks complete${upcoming?' · '+upcoming+' upcoming':''}</p>
    <div class="reportTrack"><i style="width:${100*finished/assigned}%"></i></div>
    ${pending.map(d=>dayLink(d.date,fmt(d.date,{weekday:'long',day:'numeric',month:'short'}),d.count)).join('')}
    ${openToday?dayLink(today,'Today',openToday):''}
    ${!overdue && !openToday?'<a class="row" href="#calendar">View timetable '+icon('arrow')+'</a>':''}`
}

function reportQuizzes(week) {
  const {results,unscored} = week
  const message = results.length ? 'Latest result per subject. Select one to retry.' :
    unscored ? 'No dated quiz scores for this week.' : 'No quizzes taken this week. Try three questions to see your first score.'
  return `<p>${message}</p>
    ${results.map(({i,date,score})=>`<button class="reportRow" data-quiz="${i}" aria-label="Retry ${subjects[i][0]}, ${score} out of 3 on ${fmt(date)}">
      <span>${subjects[i][0]}<small>${reviewDateLabel(date)}</small></span>
      <b class="${score===3?'full':''}">${score} / 3</b>${icon('reset')}</button>`).join('')}
    ${unscored?`<small>${unscored} older quiz ${unscored===1?'result has':'results have'} no dated score.</small>`:''}
    <a class="row" href="#practice">Browse quizzes ${icon('arrow')}</a>`
}

function reportGraph(week,today) {
  const {days,actual,planned,previous} = week
  const maximum = Math.max(actual,planned)
  const minutes = maximum/60000
  const unit = (minutes<=4?1:minutes<=20?5:minutes<=60?15:minutes<=240?30:60)*60000
  const top = Math.max(1,Math.ceil(maximum/(unit*4)))*unit*4
  const level = ms=>100*ms/top
  let target=0, focus=0
  const points = days.map(day=>{
    target += day.planned || 0
    focus += day.actual
    return {target:level(target),focus:day.date<=today?level(focus):null}
  })
  const coords = (p,i,field)=>(50+i*100)+','+(100-p[field])
  const line = points.filter(p=>p.focus!==null).map((p,i)=>coords(p,i,'focus')).join(' ')
  const goal = points.map((p,i)=>coords(p,i,'target')).join(' ')
  const last = 50+100*points.filter(p=>p.focus!==null).length-100
  const marks = points.map((point,i)=>`<span style="left:${(i+.5)*100/7}%">
    ${planned?`<i class="goalDot" style="bottom:${point.target}%"></i>`:''}
    ${point.focus!==null?`<i class="focusDot" style="bottom:${point.focus}%"></i>`:''}
  </span>`).join('')
  const graph = `<div class="reportAxis" aria-hidden="true">
    ${[4,3,2,1,0].map(n=>`<span>${n?studyTimeLabel(n*top/4):'0'}</span>`).join('')}</div>
    <div class="reportSeries" aria-hidden="true">
      <svg viewBox="0 0 700 100" preserveAspectRatio="none" fill="none">
        <defs><linearGradient id="focusWash" x2="0" y2="1">
          <stop stop-color="currentColor" stop-opacity=".24"/>
          <stop offset="1" stop-color="currentColor" stop-opacity=".02"/>
        </linearGradient></defs>
        <polygon fill="url(#focusWash)" points="50,100 ${line} ${last},100"/>
        ${planned?`<polyline class="goalLine" points="${goal}"/>`:''}
        <polyline class="focusLine" points="${line}"/>
      </svg>${marks}
    </div>`
  const delta = actual-previous
  const change = Math.abs(delta)<1000?'Same focus time':studyTimeLabel(Math.abs(delta))+(delta>0?' more':' less')+' focus'
  const comparison = previous ? change+' than '+(days[6].date>today?'the same days last week.':'the week before.') :
    actual ? 'Select a day to see its study time.' : 'Start the focus timer to track study time.'
  return {graph,comparison}
}

function weeklyPage() {
  const today = todayUTC()
  const current = mondayOf(today)
  const timetable = dashboardTimetable(config)
  const planDays = timetable.days
  const first = mondayOf(Math.min(current-21*dayMs,...(planDays?.keys() || []),
    ...Object.keys(state.studyTime?.days || {}).map(d=>Date.parse(d)),
    ...Object.keys(state.activity?.days || {}).map(d=>Date.parse(d))))
  const route = location.hash.split('/')[1]
  const requested = activityDate(route)?mondayOf(Date.parse(route)):current
  const start = requested>=first && requested<=current ? requested : current
  const end = start+6*dayMs
  const active = current===start
  const year = new Date(end).getUTCFullYear()
  const dateLabel = new Date(start).getUTCFullYear()===year ? weekLabel(start)+' '+year : fmt(start)+' – '+fmt(end)
  const period = active?'This week':start===current-7*dayMs?'Last week':'Past week'
  const makeWeek = live=>reportWeek(start,today,state,live,planDays,config?.checked)
  let week = makeWeek(pendingStudyTime(focusSession,state.studyTime,Date.now()))
  let advice = reportAdvice(reportFocus(week))
  let index = active ? (today-start)/dayMs : 6
  const buttons = week.days.map((d,i)=>`<button data-index="${i}">
    <span>${weekdays[new Date(d.date).getUTCDay()]}</span></button>`).join('')
  $('#learn').innerHTML = `<section id="weeklyReport" aria-labelledby="reportTitle">
    <div class="reportTop"><a class="row" href="#progress">${icon('back')} My progress</a>
      <button id="reportHelp" aria-haspopup="dialog">${icon('info')} How it works</button></div>
    <div class="reportHeading">
      <h1 id="reportTitle">Weekly report</h1>
      <div class="reportNav">
        <button class="tool" id="prevReport" aria-label="Previous week" ${start===first?'disabled':''}>${icon('previous')}</button>
        <div><b>${period}</b><span>${dateLabel}</span></div>
        <button class="tool" id="nextReport" aria-label="Next week" ${active?'disabled':''}>${icon('next')}</button>
        ${active?'':'<button id="resetReport">This week</button>'}
      </div>
    </div>
    <div id="weekNumbers"></div>
    <div class="reportMain">
      <section class="reportCard">
        <div class="reportTitle"><h2>Study time</h2><button id="reportTimer">${icon('timer')} Focus timer</button></div>
        <p id="reportCompare"></p>
        <div class="reportLegend">Running total <span>Focused</span>${week.planned?'<span>Planned</span>':''}</div>
        <div class="reportPlot">
          <div id="reportGraph"></div>
          <div id="reportDays" role="group" aria-label="Daily detail for ${dateLabel}">${buttons}</div>
        </div>
        <div id="reportDay" role="status"></div>
      </section>
      ${advice}
    </div>
    <div class="reportDetails">
      <section class="reportCard"><h2>Timetable</h2>${reportTasks(week,timetable,today)}</section>
      <section class="reportCard"><h2>Quiz results</h2>${reportQuizzes(week)}</section>
    </div>
    <p class="revSync">${icon('db')} <span id="studySync" role="status"></span></p>
  </section>`
  const report = $('#weeklyReport')
  $('#studySync').textContent = syncMessage(syncState)
  function changeWeek(next,trigger) {
    history.replaceState(null,'',next===current?'#weekly':'#weekly/'+iso(next))
    weeklyPage()
    const button = $(trigger)
    const fallback = next===current?'#prevReport':'#nextReport'
    const target = button && !button.disabled?button:$(fallback)
    target.focus({preventScroll:true})
    reveal($('#weekNumbers'))
  }
  $('#prevReport').onclick = ()=>changeWeek(start-7*dayMs,'#prevReport')
  $('#nextReport').onclick = ()=>changeWeek(start+7*dayMs,'#nextReport')
  if (!active) $('#resetReport').onclick = ()=>changeWeek(current,'#resetReport')
  $('#reportHelp').onclick = weeklyHelp
  $('#reportTimer').onclick = ()=>openFocus()
  report.onclick = event=>{
    const action = event.target.closest('[data-quiz],[data-day]')
    if (!action) return
    if (action.dataset.quiz!==undefined) return quiz(Number(action.dataset.quiz))
    selected = Number(action.dataset.day)
    sessionStorage.selectedPlanDay = selected
  }
  const controls = [...report.querySelectorAll('#reportDays button')]
  function dayDetail() {
    const {date,actual,planned} = week.days[index]
    const title = fmt(date,{weekday:'short',day:'numeric',month:'short'})
    const detail = date>today?'Upcoming':studyTimeLabel(actual)+' focused'
    const text = title+' · '+detail+(planDays?' · '+studyTimeLabel(planned)+' planned':'')
    const [tasks,topics,quizzes,reviews=0,past=0,drills=0] = state.activity?.days[iso(date)] || [0,0,0]
    const more = date>today ? (planDays?'Tasks unlock on this date.':'') :
      tasks+(tasks===1?' task':' tasks')+' · '+topicCountLabel(topics)+' · '+reviews+(reviews===1?' review':' reviews')+
      ' · '+quizzes+(quizzes===1?' quiz':' quizzes')+(past?' · '+past+(past===1?' past question':' past questions'):'')+
      (drills?' · '+drills+(drills===1?' drill':' drills'):'')
    const readout = $('#reportDay')
    if (readout.textContent!==text+more) readout.innerHTML = text+'<span>'+more+'</span>'
    controls.forEach((button,i)=>selectPreview(button,i===index))
  }
  controls.forEach((button,i)=>{
    button.onclick = ()=>{
      index = i
      dayDetail()
    }
  })
  previewNavigation(controls)
  function draw() {
    const {graph,comparison} = reportGraph(week,today)
    $('#weekNumbers').innerHTML = reportStats(week,!!planDays)
    $('#reportCompare').textContent = comparison
    $('#reportGraph').innerHTML = graph
    controls.forEach((button,i)=>{
      const {date,actual,planned} = week.days[i]
      const title = fmt(date,{weekday:'long',day:'numeric',month:'short'})
      button.setAttribute('aria-label',title+', '+(date>today?'Upcoming':studyTimeLabel(actual)+' focused')+
        (planDays?', '+studyTimeLabel(planned)+' planned':''))
    })
    dayDetail()
  }
  draw()
  report.refreshTime = live=>{
    if (!active) return
    const elapsed = studyDuration(state.studyTime,live,today)
    const last = week.days[(today-start)/dayMs].actual
    if (studyTimeLabel(elapsed)===studyTimeLabel(last) &&
        studyTimeLabel(week.actual)===studyTimeLabel(week.actual+elapsed-last)) return
    week = makeWeek(live)
    const next = reportAdvice(reportFocus(week))
    if (next!==advice) {
      $('.reportAdvice').outerHTML = next
      advice = next
    }
    draw()
  }
}

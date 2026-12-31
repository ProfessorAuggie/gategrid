// Both the timer dialog and Progress preview the same unsaved interval. Reading
// the chart never writes to the account or restarts a notification.
function updateStudyTime(now=Date.now()) {
  const timerLink = $('#focusToday span')
  const card = $('#studyTimeCard')
  const report = $('#weeklyReport')
  const daily = $('#dailyPanel')
  if (!timerLink && !card && !report && !daily) return
  const live = pendingStudyTime(focusSession,state.studyTime,now)
  if (timerLink) {
    const total = studyDuration(state.studyTime,live,todayUTC())
    const label = studyTimeLabel(total)+' focused today · View progress'
    if (timerLink.textContent!==label) timerLink.textContent = label
  }
  card?.refreshTime(live)
  report?.refreshTime(live)
  daily?.refreshTime(live)
}

function openStudyTime(event) {
  modal.close()
  const jump = () => requestAnimationFrame(()=>{
    const card = $('#studyTimeCard')
    if (!card) return
    $('#timeToday').click()
    card.scrollIntoView({block:'start'})
    $('#studyTimeTitle').focus({preventScroll:true})
  })
  if (page==='progress') {
    event.preventDefault()
    jump()
  } else window.addEventListener('hashchange',jump,{once:true})
}

function timeExplanation() {
  show('Study time','What counts as focus time?',`<p>Only the time your focus timer runs counts, whether you start it from a task or study independently. The timer keeps running in the background until its deadline.</p>
    <p>Pauses and breaks are excluded. Resetting or switching tasks keeps the time you already spent. Sessions that cross midnight split between your local dates.</p>
    <p>Planned time comes from the study blocks on your current timetable, excluding gaps and breaks. Editing the timetable can change these targets. Weekly totals cover Monday to Sunday.</p>
    <p>The timer measures time only. Check off a task or topic, finish a quiz or complete a review to update your streak.</p>`)
}

function initStudyTime(planDays) {
  const card = $('#studyTimeCard')
  const today = todayUTC()
  const thisWeek = mondayOf(today)
  const first = Math.min(thisWeek-21*dayMs,...(planDays?.keys() || []),
    ...Object.keys(state.studyTime?.days || {}).map(d=>Date.parse(d)))
  let date = today
  let stamp = ''
  card.innerHTML = `<div class="timeTitle">
    <h2 id="studyTimeTitle" tabindex="-1">Study time</h2>
    <button id="timeHelp" aria-label="How study time is counted" aria-haspopup="dialog">${icon('info')}</button>
    <button id="timeTimer" aria-haspopup="dialog">${icon('timer')}<span></span></button>
  </div>
  <div class="timeBody">
    <div class="timeSummary">
      <b id="timeDate"></b>
      <strong id="timeValue"></strong>
      <span id="timeGoal"></span>
      <div id="timeMeter"><span><i></i></span><b></b></div>
      <span id="timeDifference"></span>
      <a href="${config?'#setup/'+config.plan:'#plans'}" id="timePlan" hidden>${config?'Check plan access':'Choose a plan'} ${icon('arrow')}</a>
    </div>
    <div class="timeGraph">
      <div class="timeNavigation">
        <button id="timePrev" aria-label="Previous week">${icon('next')}</button>
        <b id="timeRange"></b>
        <button id="timeNext" aria-label="Next week">${icon('next')}</button>
        <button id="timeToday">Today</button>
      </div>
      <div class="timePlot">
        <div class="timeAxis" aria-hidden="true"><span></span><span></span><span>0</span></div>
        <div id="timeBars" role="group" aria-label="Select a day to compare focused and planned study time">
          ${Array.from({length:7},()=>`<button type="button">
            <span class="timePair"><i class="timeActual"></i>${planDays?'<i class="timeTarget"></i>':''}</span>
            <span class="timeLabel"></span>
          </button>`).join('')}
        </div>
      </div>
    </div>
  </div>
  <div class="timeFoot">
    <a class="row" id="timeReport" href="#weekly" title="Open this week’s report"><b id="timeTotal"></b>${icon('arrow')}</a>
    <div class="timeKey"><i class="timeActual"></i>Focused${planDays?'<i class="timeTarget"></i>Planned':''}</div>
  </div>`
  const bars = [...card.querySelectorAll('#timeBars button')]
  const dayText = d => fmt(d,{day:'numeric',month:'short'})
  const fullDate = d => fmt(d,{weekday:'short',day:'numeric',month:'short'})
  const text = (selector,value) => {
    const field = card.querySelector(selector)
    if (field.textContent!==value) field.textContent = value
  }
  function select(next) {
    date = next
    updateStudyTime()
  }
  $('#timeHelp').onclick = timeExplanation
  $('#timeTimer').onclick = ()=>openFocus()
  $('#timePrev').onclick = ()=>select(date-7*dayMs)
  $('#timeNext').onclick = ()=>select(date+7*dayMs)
  $('#timeToday').onclick = ()=>select(today)
  bars.forEach((button,i)=>{
    button.onclick = ()=>select(mondayOf(date)+i*dayMs)
    button.onkeydown = event=>{
      const delta = {ArrowLeft:-1,ArrowRight:1,Home:-i,End:6-i}
      if (!Object.hasOwn(delta,event.key)) return
      event.preventDefault()
      const next = mondayOf(date)+(i+delta[event.key])*dayMs
      if (mondayOf(next)<mondayOf(first) || mondayOf(next)>thisWeek) return
      select(next)
      bars[(next-mondayOf(next))/dayMs].focus({preventScroll:true})
    }
  })
  card.refreshTime = live=>{
    const start = mondayOf(date)
    const week = studyWeekTime(start,state.studyTime,live,planDays)
    const tracking = focusSession?.deadline ? focusSession.rest?'On break':'Timer running' : 'Focus timer'
    const key = [tracking,date,...week.map(d=>Math.floor(d.actual/1000))].join('-')
    if (key===stamp) return
    stamp = key
    const {actual,planned} = week[(date-start)/dayMs]
    const weekFocus = week.reduce((sum,d)=>sum+d.actual,0)
    const weekTarget = week.reduce((sum,d)=>sum+d.planned,0)
    const maxMinutes = Math.max(...week.map(d=>Math.max(d.actual,d.planned)))/60000
    const step = maxMinutes<=30 ? 10 : maxMinutes<=120 ? 30 : 60
    const top = Math.max(2,Math.ceil(maxMinutes/(step*2))*2)*step
    text('#timeTimer span',tracking)
    const end = start+6*dayMs
    const year = d => new Date(d).getUTCFullYear()
    const startLabel = dayText(start)+(year(start)!==year(end)?' '+year(start):'')
    text('#timeRange',startLabel+' – '+dayText(end)+' '+year(end))
    $('#timePrev').disabled = start<=mondayOf(first)
    $('#timeNext').disabled = start>=thisWeek
    $('#timeToday').disabled = date===today
    text('#timeDate',date===today ? 'Today · '+dayText(date) : fullDate(date))
    text('#timeValue',studyTimeLabel(actual))
    text('#timeGoal',planned ? 'of '+studyTimeLabel(planned)+' planned' : 'focused')
    $('#timeMeter').hidden = !planned
    $('#timePlan').hidden = !!planDays
    $('#timeDifference').hidden = !planDays
    if (planned) {
      const percent = Math.floor(100*actual/planned)
      $('#timeMeter i').style.width = Math.min(100,percent)+'%'
      text('#timeMeter b',percent+'%')
      const gap = Math.ceil((planned-actual)/60000)
      const duration = hours(Math.abs(gap))
      text('#timeDifference',date>today?'Upcoming study day':gap===0?'Target reached':
        gap<0?duration+' over target':duration+(date===today?' left today':' below target'))
    } else if (planDays) text('#timeDifference','No study time planned')
    $('#timeReport').href = start===thisWeek ? '#weekly' : '#weekly/'+iso(start)
    text('#timeTotal',(start===thisWeek?'This week':'Week total')+' · '+studyTimeLabel(weekFocus)+
      (weekTarget?' of '+studyTimeLabel(weekTarget):' focused'))
    text('.timeAxis span:first-child',hours(top))
    text('.timeAxis span:nth-child(2)',hours(top/2))
    week.forEach((day,i)=>{
      const button = bars[i]
      button.setAttribute('aria-pressed',String(day.date===date))
      const label = fullDate(day.date)+', '+studyTimeLabel(day.actual)+' focused'+
        (planDays?', '+studyTimeLabel(day.planned)+' planned':'')
      button.setAttribute('aria-label',label)
      button.title = label
      const weekday = weekdays[new Date(day.date).getUTCDay()]
      const caption = button.querySelector('.timeLabel')
      if (caption.textContent!==weekday) caption.textContent = weekday
      const height = ms => ms ? Math.max(2,100*ms/(top*60000))+'%' : '0%'
      button.querySelector('.timeActual').style.height = height(day.actual)
      if (planDays) button.querySelector('.timeTarget').style.height = height(day.planned)
    })
  }
  updateStudyTime()
}

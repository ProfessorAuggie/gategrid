// Samples never open an account or reuse saved tasks. The paid sequence isn't a sample.
const freePlanIds = ['revision','intensive','structured','annual']

function sampleWeek(plan, start) {
  if (!freePlanIds.includes(plan)) return []
  const days = makePlan({
    plan,version:2,mode:'start',start,week:studyWeek,time:'08:00',hours:plans[plan].hours
  })
  return Array.from(days).slice(0,7)
}

function nextStudy(schedule, today) {
  let complete = 0, total = 0, next, overdue
  for (const [date,tasks] of makePlan(schedule)) {
    for (const task of tasks) {
      total++
      if (schedule.checked[task.id]) complete++
      else if (date >= today) next ??= {date,task}
      else overdue ??= {date,task}
    }
  }
  return total ? {total,complete,next:next || overdue} : null
}

function previewDay(initial = 'structured') {
  if (!freePlanIds.includes(initial)) return
  const start = iso(todayUTC())
  let week, day = 0
  show('Free plans · Sample week','Preview a study day',`
    <div class="dayDemo">
      <div class="demoChoices" role="group" aria-label="Plan length">
        ${freePlanIds.map(id=>`<button data-plan="${id}" class="${id}">${planArt(id)}${plans[id].duration}</button>`).join('')}
      </div>
      <div class="demoAbout"></div>
      <div class="demoNav" role="group" aria-label="Sample study day">
        ${Array.from({length:7},(_,i)=>`<button aria-label="Day ${i+1}">${i+1}</button>`).join('')}
      </div>
      <div class="demoDay" aria-live="polite"></div>
      <div class="demoNext"><a class="primary row"></a></div>
    </div>`)
  const timeline = $('.demoDay')
  const tabs = $('.demoChoices').querySelectorAll('button')
  const buttons = $('.demoNav').querySelectorAll('button')
  function selectDay(index) {
    day = index
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===day)))
    const [date,tasks] = week[day]
    const rows = sessionRows(tasks)
    timeline.innerHTML = `<div class="row meta"><b>Day ${day+1} · ${fmt(date,{day:'numeric',month:'short'})}</b>
      <span>${hours(timeOf(tasks)) || '0m'} study · ${hours(pauseMinutes(tasks)) || '0m'} breaks</span></div>
      <div class="sampleBar" aria-hidden="true">${rows.filter(t=>t.minutes).map(t=>
        `<i class="${t.type}" style="flex:${t.minutes}"></i>`).join('')}</div>
      <ol>${rows.map(t=>`<li class="${t.type}"><time>${t.startTime===undefined?'Reminder':clockTime(t.startTime)}</time>
        <span>${taskName(t)}</span><small>${hours(t.minutes)}</small></li>`).join('')}</ol>`
    reveal(timeline)
  }
  function selectPlan(id) {
    week = sampleWeek(id,start)
    tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.plan===id)))
    const info = plans[id]
    $('.demoAbout').innerHTML = `<strong>${info.label} · ${info.load}</strong><p>${info.about}</p>`
    const action = $('.demoNext a')
    action.href = '#setup/'+id
    action.innerHTML = (canPlan()?'Customize this plan':'Sign in to customize')+icon('arrow')
    selectDay(day)
  }
  tabs.forEach(b=>b.onclick=()=>selectPlan(b.dataset.plan))
  buttons.forEach((b,i)=>b.onclick=()=>selectDay(i))
  selectPlan(initial)
}

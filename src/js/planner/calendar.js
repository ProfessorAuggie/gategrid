// The active schedule is populated only after loading the student's account.
let config = null
function savedPlan(id) {
  if (!canPlan()) return null
  return config?.plan === id ? config : profile.saved[id] || null
}
function restoredDay(value) {
 const date = Number(value)
 return typeof value==='string' && value.trim() && Number.isFinite(new Date(date).getTime()) &&
   date % dayMs === 0 ? date : null
}
let agenda,selected=restoredDay(sessionStorage.selectedPlanDay),month
const weekdays=['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
function todayUTC(){
 const now=new Date()
 return Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())
}
/** @param {number} d @param {Intl.DateTimeFormatOptions} [options] */
const fmt=(d,options={day:'numeric',month:'short',year:'numeric'})=>new Date(d).toLocaleDateString('en-GB',{...options,timeZone:'UTC'})
const hours=m=>[m>=60?Math.floor(m/60)+'h':'',m%60?m%60+'m':''].filter(Boolean).join(' ')
const timeOf=tasks=>tasks.reduce((sum,t)=>sum+t.minutes,0)
const taskName=t=>t.title+(t.size>1?' · '+t.part+'/'+t.size:'')
function calendar(){
 if(!canPlan())return plannerLogin()
 if(!config){
   $('#learn').innerHTML=`<section class="empty">
    ${planArt('original')}
    <h1>My timetable</h1>
    <p>Choose a study plan to see your daily topics, practice sessions and mock tests here.</p>
    <a class="primary row" href="#plans">Choose a plan ${icon('arrow')}</a>
   </section>`
   return
 }
 if(!hasPlanAccess(config.plan))return paidGate(config.plan)
 agenda=makePlan(config)
 if(!agenda.size)return setup(config.plan)
 const dates=[...agenda.keys()]
 const first=dates[0],last=dates.at(-1)
 $('#learn').innerHTML=`<div class="planTop"><div class="planIdentity">${planArt(config.plan)}<div><div class="stage">Preparation calendar</div><h2>${config.plan==='original'&&config.version!==2?'Vaibhav Kushwaha’s original timetable':plans[config.plan].name}</h2><p>${fmt(first)} – ${fmt(last)} · ${dates.length} scheduled days${config.mode==='exam'?' · Exam '+fmt(Date.parse(config.exam)):''}</p></div></div>
 <div class="row"><a class="ghost row" href="#plans">Change plan</a><a class="ghost row" href="#setup/${config.plan}">${icon('tune')} Edit plan</a><button class="primary" id="exportCalendar" onclick="exportPlan(this)">${icon('download')} Export calendar</button></div></div>
 <div id="pendingWork" aria-live="polite" hidden></div>
 <div class="planner"><article class="month">
 <div class="row monthNav">
   <button class="tool" id="prevPeriod" onclick="shiftMonth(-1)">${icon('previous')}</button>
   <h3 id="month"></h3>
   <button class="tool" id="nextPeriod" onclick="shiftMonth(1)">${icon('next')}</button>
   <button class="ghost" onclick="pick(todayUTC())">Today</button>
   <button class="ghost" id="calendarMode" aria-controls="dates"></button>
 </div>
 <div class="dates" id="dates"></div>
 <div class="legend row">${['Study','Revision','Test'].map(t=>'<span class="row"><i class="'+t+'"></i>'+t+'</span>').join('')}<span class="row" id="reviewKey" hidden><i></i>Spaced review</span></div>
 <div class="row jumps"><button onclick="pick(${first})">First day</button><button onclick="jumpOpen()">Next unfinished day</button><button onclick="pick(${last})">Last day</button></div>
 <div class="taskProgress"></div>
 <button class="remindCalendar" onclick="reminderPanel()">${icon('bell')} Study reminders ${icon('next')}</button>
 <div class="calendarSync row" role="status">${icon('db')}<span id="calendarSync"></span></div>
 <details><summary>Study phases</summary>${phases(agenda)}</details>
 </article><article id="agenda" aria-live="polite"></article></div>`
 const mode = $('#calendarMode')
 function period(weekly) {
   $('.planner').classList.toggle('weekMode',weekly)
   mode.textContent=weekly?'Month':'Week'
   mode.setAttribute('aria-label','Show '+(weekly?'month':'week'))
   const unit=weekly?'week':'month'
   $('#prevPeriod').setAttribute('aria-label','Previous '+unit)
   $('#nextPeriod').setAttribute('aria-label','Next '+unit)
 }
 period(matchMedia('(max-width:850px)').matches)
 mode.onclick=()=>{
   period(!$('.planner').classList.contains('weekMode'))
   pick(selected)
   reveal($('#dates'))
 }
 updateSync(syncState)
 pick(selected??Math.min(last,Math.max(first,todayUTC())))
}
function shiftMonth(by){
 if($('.planner').classList.contains('weekMode'))return pick(selected+7*by*dayMs)
 const d=new Date(month)
 pick(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+by,1))
}
function jumpOpen(){
 const open=[...agenda].filter(([,tasks])=>tasks.some(t=>!config.checked[t.id]))
 const today=todayUTC()
 const ready=open.filter(([day])=>day<=today&&day!==selected)
 const choices=ready.length?ready:open
 pick((choices.find(([d])=>d>selected)||choices[0])?.[0]??selected)
}
function groupName(t){
 if(t.type==='Break')return 'Rest'
 if(!t.group)return courses[t.c][0]
 if(t.group==='Final day')return t.group
 if(t.id.endsWith('-apt'))return 'General Aptitude'
 if(t.id.endsWith('-mock'))return 'Timed paper'
 if(t.id.endsWith('-analysis'))return 'Mock analysis'
 if(t.group===t.title)return t.type==='Study'?'Topic study':'Revision'
 return t.group
}
function resources(t){
 const links=[]
 if(t.refs?.length){
  for(const [i,j] of t.refs)links.push(`<a href="${url(i,j)}">${subjects[i][j+2].split('|')[0]} →</a>`)
 }else if(t.j!==undefined)links.push(`<a href="${url(t.subject,t.j)}">Related lesson</a>`)
 else if(t.subject!==undefined&&t.type!=='Test')links.push(`<button onclick="study(${t.subject})">Review subject</button>`)
 const quizIds=[...new Set(t.refs?.map(([i])=>i) || (t.type==='Test'&&t.subject!==undefined?[t.subject]:[]))]
 for(const i of quizIds)links.push(`<button onclick="quiz(${i})">${quizIds.length>1?subjects[i][0]+' quiz':'Subject quiz'}</button>`)
 if(t.id.endsWith('-test')&&!quizIds.length)links.push('<a href="#practice">Subject quizzes</a>')
 if(t.id.endsWith('-mock') || t.papers)links.push('<a href="#mocks">Mock exams</a>')
 if(t.papers||t.type==='Test')links.push('<a href="#papers">Past papers</a>')
 return links.length ? '<div class="taskLinks">'+links.join('')+'</div>' : ''
}
function weekLabel(from) {
 const last=from+6*dayMs
 const day=d=>fmt(d,{day:'numeric',month:'short'})
 return new Date(from).getUTCMonth()===new Date(last).getUTCMonth()
   ? new Date(from).getUTCDate()+' – '+day(last) : day(from)+' – '+day(last)
}
function dateStatus(day,tasks,today){
 const remaining=tasks.filter(t=>!config.checked[t.id]).length
 const done=tasks.length>0&&!remaining
 const pending=remaining>0&&day<today
 const kinds=[...new Set(tasks.map(t=>t.type))]
 const label=fmt(day)+' · '+(done?'Completed':kinds.join(', ')||'Free')+
   (pending?' · '+remaining+' pending':day>today&&remaining?' · Preview only':'')
 const dots=done?'✓':kinds.map(t=>'<i class="'+t+'"></i>').join('')
 return {done,pending,label,dots}
}
function reviewCountLabel(n){
 return n?' · '+n+' spaced review'+(Number(n)===1?'':'s'):''
}
function pick(d){
 const previousMonth=month
 const keepFocus=document.activeElement?.closest('#dates')
 selected=d
 sessionStorage.selectedPlanDay=d
 const date=new Date(d),y=date.getUTCFullYear(),m=date.getUTCMonth()
 month=Date.UTC(y,m,1)
 const weekly=$('.planner').classList.contains('weekMode')
 const from=weekly?mondayOf(d):month
 const to=weekly?from+7*dayMs:Date.UTC(y,m+1,1)
 $('#month').textContent=weekly?weekLabel(from):fmt(month,{month:'long',year:'numeric'})
 let cells=[1,2,3,4,5,6,0].map(n=>'<b>'+weekdays[n]+'</b>').join('')
 if(!weekly)cells+='<span></span>'.repeat((new Date(month).getUTCDay()+6)%7)
 const today=todayUTC()
 const queue=reviewQueue(today),reviews=reviewCalendar(queue)
 $('#reviewKey').hidden=!reviews.size
 for(let day=from;day<to;day+=dayMs){
  const tasks=agenda.get(day)||[]
  const status=dateStatus(day,tasks,today)
  const count=reviews.get(day)?.length || 0
  cells+=`<button ${count?'data-reviews="'+count+'"':''} class="${tasks.length?'busy':''}${status.done?' doneDate':''}${status.pending?' pendingDate':''}" ${day===today?'aria-current="date"':''} aria-pressed="${d===day}" aria-label="${status.label}${reviewCountLabel(count)}" onclick="pick(${day})"><span>${new Date(day).getUTCDate()}</span><span class="dots">${status.dots}</span></button>`
 }
 $('#dates').innerHTML=cells
 if(keepFocus)$('#dates [aria-pressed=true]').focus({preventScroll:true})
 if(previousMonth!==undefined&&previousMonth!==month){
   const x=month>previousMonth?20:-20
   moveElement($('#dates'),[{opacity:.25,translate:x+'px 0'},{opacity:1,translate:'0 0'}])
 }
 const tasks=agenda.get(d),dates=[...agenda.keys()]
 $('.taskProgress').innerHTML=`<div class="row meta"><b>Plan progress</b><span></span></div>${bar(0)}`
 $('#agenda').innerHTML=`<div class="dayHead">
 <div><div class="stage">${tasks?'Day '+(dates.indexOf(d)+1)+' of '+dates.length:'Calendar'}</div>
 <h3>${fmt(d,{weekday:'short',day:'numeric',month:'long',year:'numeric'})}</h3>
 ${tasks?.length?'<p id="daySummary"></p>':''}</div>
 ${tasks?.length?'<div class="dayRing"><svg viewBox="0 0 56 56"><circle cx="28" cy="28" r="24"/><circle id="dayArc" pathLength="100" cx="28" cy="28" r="24" stroke-dasharray="100" transform="rotate(-90 28 28)"/></svg><b></b></div>':''}
 </div>
 ${reviewDayLink(queue,reviews,d)}
 ${d>today&&tasks?.length?unlockNotice(d):''}
 ${tasks?.length? sessionRows(tasks).map((t,index)=>t.type==='Break'?
 `<div class="studyBreak"><div><time>${clockTime(t.startTime)} – ${clockTime(t.startTime+t.minutes)}</time>
 <strong>10-minute break</strong></div><button class="ghost row" onclick="takeStudyBreak()">${icon('timer')} Start break</button></div>`:`
 <div class="task" data-type="${t.type}">${t.minutes?'<button class="startSession" title="Focus on this task" aria-label="Start focus timer for task '+(index+1)+'" onclick="timeTask('+t.index+','+t.blockIndex+')">'+icon('play')+'</button>':''}
 ${t.startTime===undefined?'':'<time>'+clockTime(t.startTime)+' – '+clockTime(t.startTime+t.minutes)+'</time>'}
 ${t.more?`<div class="continues">${taskName(t)}</div>`:`<label class="row"><input type="checkbox" ${d>today?'disabled':''} ${config.checked[t.id]?'checked':''} onchange="toggleTask('${t.id}',this.checked,this)"><span>${taskName(t)}</span></label>`}
 <small><i class="${t.type}"></i> ${groupName(t)} ${t.minutes?' · '+hours(t.minutes):''}${t.extension?' · GateGrid extension':''}${t.movedFrom?' · From '+fmt(t.movedFrom,{day:'numeric',month:'short'}):''}</small>
 ${t.blockIndex===0?resources(t):''}</div>`).join(''):`<p>${tasks?'Catch-up day. Revisit a difficult topic or take a break.':d<dates[0]||d>dates.at(-1)?'Outside your preparation dates.':'Rest day. No tasks scheduled.'}</p>`}
 <div class="row nextDate"><button onclick="pick(${d-dayMs})">‹ Previous day</button><button onclick="pick(${d+dayMs})">Next day ›</button></div>`
 updateProgress()
 document.querySelectorAll('#agenda .task').forEach((row,i)=>reveal(row,Math.min(i,5)*35))
}
function updateProgress(){
 const today=todayUTC()
 const progress=timetableProgress(agenda,config.checked,today)
 const {total,complete}=progress
 pendingSummary(progress)
 $('.taskProgress .meta span').textContent=complete+' of '+total+' tasks'
 $('.taskProgress .track div').style.width=(total?100*complete/total:0)+'%'
 const tasks=agenda.get(selected)
 if(!tasks?.length)return false
 const count=tasks.filter(t=>config.checked[t.id]).length
 const percent=Math.round(count*100/tasks.length)
 const finished=count===tasks.length
 $('#daySummary').textContent=(finished?'Day complete':count+' of '+tasks.length+' done')+(timeOf(tasks)?' · '+hours(timeOf(tasks))+' study':'')+(pauseMinutes(tasks)?' · '+hours(pauseMinutes(tasks))+' breaks':'')
 if(config.slots){
   const slots=slotsOn(config,selected)
   if(slots.length>1)$('#daySummary').textContent+=' · Available '+slots.map(([a,b])=>clockTime(a)+'–'+clockTime(b)).join(' / ')
 }
 $('#dayArc').style.strokeDashoffset=String(100-percent)
 $('.dayRing b').textContent=percent+'%'
 $('.dayRing').classList.toggle('finished',finished)
 const current=$('#dates [aria-pressed=true]')
 const status=dateStatus(selected,tasks,today)
 current.classList.toggle('doneDate',status.done)
 current.classList.toggle('pendingDate',status.pending)
 current.querySelector('.dots').innerHTML=status.dots
 current.setAttribute('aria-label',status.label+reviewCountLabel(current.dataset.reviews))
 return finished
}
function toggleTask(id,value,box,afterSave=null){
 if(!canPlan()||!config)return
 if(!hasPlanAccess(config.plan)||selected>todayUTC()||!agenda?.get(selected)?.some(t=>t.id===id)){
   box.checked=!!config.checked[id]
   box.disabled=true
   return
 }
 if(!!config.checked[id]!==value)recordActivity('task:'+config.plan+':'+id,value)
 config.checked[id]=value
 saveTimetable()
 if(afterSave)return afterSave(id,value)
 const finished=updateProgress()
 if(value){
   feedback(box,true)
   feedback($('.dayRing'),true)
   if(finished)celebrate(box)
 }
}
// Calendar dates and times float with the student, like the on-screen timetable.
// Keep a single event per study day, with the individual sessions in its notes.
function calendarFile(days, plan) {
 if(!hasPlanAccess(plan))throw Error('Paid plan access required')
 const compact=d=>iso(d).replaceAll('-','')
 const dateTime=(d,mins)=>new Date(d+mins*60000).toISOString().slice(0,19).replace(/[-:]/g,'')
 const stamp=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
 const escapeText=s=>s.replace(/[\\,;]/g,c=>'\\'+c).replace(/\r?\n/g,'\\n')
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//GateGrid//Study plan//EN']
 for(const [d,tasks] of days){
  if(!tasks.length)continue
  // Separate events keep classes, work and other gaps free on import.
  const sessions=new Map()
  let part=0
  for(const row of sessionRows(tasks)){
    if(row.startTime!==undefined)part=row.windowIndex
    if(!sessions.has(part))sessions.set(part,[])
    sessions.get(part).push(row)
  }
  for(const [slot,entries] of sessions){
    const first=entries[0]
    const detail=entries.map(t=>(t.startTime!==undefined?clockTime(t.startTime)+' · ':'')+groupName(t)+' - '+taskName(t)+(t.minutes?' ('+hours(t.minutes)+')':'')).join('\n')
    const suffix=slot?'-slot-'+slot:''
    lines.push('BEGIN:VEVENT','UID:'+compact(d)+'-'+plan+suffix+'-gategrid@study.local','DTSTAMP:'+stamp)
    if(first.startTime===undefined){
      lines.push('DTSTART;VALUE=DATE:'+compact(d),'DTEND;VALUE=DATE:'+compact(d+dayMs))
    }else{
      const last=entries.filter(t=>t.startTime!==undefined).at(-1)
      lines.push('DTSTART:'+dateTime(d,first.startTime),'DTEND:'+dateTime(d,last.startTime+last.minutes))
    }
    const count=new Set(entries.filter(t=>t.type!=='Break').map(t=>t.id)).size
    lines.push('SUMMARY:GateGrid - '+escapeText(tasks[first.index].title)+(count>1?' + '+(count-1):''),'DESCRIPTION:'+escapeText(detail),'END:VEVENT')
  }
 }
 lines.push('END:VCALENDAR')
 // RFC 5545 limits folded physical lines to 75 UTF-8 octets.
 const encoder=new TextEncoder()
 return lines.map(line=>{
   let length=0,result=''
   for(const c of line){
     const size=encoder.encode(c).length
     if(length+size>75){ result+='\r\n ';length=1 }
     result+=c
     length+=size
   }
   return result
 }).join('\r\n')+'\r\n'
}

function downloadCalendar(days, plan, prefix) {
  const file = new Blob([calendarFile(days, plan)], { type: 'text/calendar;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = prefix + plan + '-' + iso(days.keys().next().value) + '.ics'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 3000)
}

// Download only the current student's saved revision. A signed-out or stale
// tab must not generate an export from its in-memory copy.
async function exportPlan(button) {
  if (!canPlan() || !config || !button?.isConnected) return
  if (profile.sync.dirty()) return accountPage()
  const student = profile
  const plan = config.plan
  button.disabled = true
  try {
    const row = student.preview ? student.sync.read() : await fetchProgress(accountClient, student.user.id)
    if (!canPlan() || student !== profile || !button.isConnected) return
    if (!row || row.progress?.active !== plan || !student.sync.current(row.revision)) {
      if (!student.sync.dirty()) updateSync('conflict')
      return accountPage()
    }
    if (isPaidPlan(plan)) {
      const approved = await refreshPaidPlan(plan)
      if (!canPlan() || student !== profile || !button.isConnected || config?.plan !== plan) return
      if (!approved) return paidGate(plan)
    }
    const saved = readTimetable(plan, row.progress.saved[plan])
    downloadCalendar(makePlan(saved), plan, student.preview ? 'gategrid-test-' : 'gategrid-')
  } catch {
    if (canPlan() && button.isConnected)
      show('My timetable', 'Couldn’t download calendar',
        '<p>Check your connection and try again. If your session expired, sign in again.</p>')
  } finally {
    button.disabled = syncState !== 'saved'
  }
}

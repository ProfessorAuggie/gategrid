// Only the installed app has a dedicated home view. Keep ordinary links and
// sign-in redirects on the same origin and preserve explicit destinations.
function initInstalled() {
  $('#appLaunch').hidden = false
  $('.brand').setAttribute('href','#home')
  $('#appBell').hidden = false
  $('#appBell').innerHTML = icon('bell')
  $('#appBack').innerHTML = icon('previous')
  // Keep secondary actions accessible in the menu without a website footer.
  const links = $('.footerLinks')
  resourceMenu.append(...links.children)
  resourceMenu.querySelector('button[onclick="sources()"]').insertAdjacentHTML('afterbegin',icon('book'))
  resourceMenu.querySelector('a[href="privacy.html"]').insertAdjacentHTML('afterbegin',icon('lock'))
  resourceMenu.addEventListener('click',event=>{
    if (event.target instanceof Element && event.target.closest('button:not(#motionToggle)')) toggleNav(false)
  })
  initAppSheet()
  const plansLink = document.createElement('a')
  plansLink.href = '#home'
  plansLink.textContent = 'Home'
  plansLink.className = 'appHomeLink'
  nav.prepend(plansLink)
  // When the phone wakes up, the current study block or day may have changed.
  window.addEventListener('pageshow',refreshHomeClock)
  document.addEventListener('visibilitychange',refreshHomeClock)
  setInterval(refreshHomeClock,30000)
  modal.addEventListener('close',refreshHomeClock)
  quickNav.addEventListener('click',event=>{
    if (event.target instanceof Element && event.target.closest('[aria-current]')) window.scrollTo(0,0)
  })
}

// Drag only the sheet header. Scrolling the content or using a control
// should never dismiss an editor.
function initAppSheet() {
  const top = modal.querySelector('.top')
  top.addEventListener('pointerdown',event=>{
    if (!event.isPrimary || event.button!==0 || !matchMedia('(max-width:540px)').matches ||
        event.target.closest('button,a,input')) return
    const start = event.clientY
    const id = event.pointerId
    let y = 0
    top.setPointerCapture(id)
    top.onpointermove = move=>{
      if (move.pointerId!==id) return
      y = Math.max(0,move.clientY-start)
      modal.style.translate = '0 '+y+'px'
    }
    top.onlostpointercapture = end=>{
      if (end.pointerId!==id) return
      top.onpointermove = top.onlostpointercapture = top.onpointercancel = null
      modal.style.translate = ''
      if (y>Math.min(100,modal.clientHeight/3)) modal.close()
      else if (y) moveElement(modal,[{translate:'0 '+y+'px'},{translate:'0 0'}],190)
    }
    top.onpointercancel = ()=>{y=0}
  })
}

function installedNavigation() {
  $('#appLaunch').hidden = true
  const back = $('#appBack')
  const destinations = {'setup':'plans','plan-request':'plans',path:'syllabus',plans:'home',
    saved:'home',papers:'home',admin:'home',reviews:'progress',weekly:'progress'}
  const parent = destinations[page]
  back.hidden = !parent
  if (parent) {
    back.setAttribute('href','#'+parent)
    back.setAttribute('aria-label','Back to '+(parent==='plans'?'study plans':parent))
  }
  toggleNav(false)
}

// Identify one actionable block. Breaks belong to the following block, and
// checking off a task removes every part of it from the focus suggestion.
function homeBlock(tasks,checked,minute) {
  const rows = sessionRows(tasks)
  const open = rows.filter((row,index)=>!checked[(row.type==='Break'?rows[index+1]:row).id])
  const current = open.find(row=>row.startTime<=minute && minute<row.startTime+row.minutes)
  const next = open.find(row=>row.type!=='Break' && row.startTime>minute)
  const row = current || next || open.find(row=>row.type!=='Break')
  if (!row) return null
  return {row,label:current?'Now':next?'Up next':row.startTime==null?'To do':'Catch up'}
}

function homeClock() {
  const now = new Date()
  return now.getHours()*60+now.getMinutes()
}

function refreshHomeClock() {
  if (document.hidden || page!=='home' || modal.open || !$('#studyHome')) return
  if (Number($('#studyHome').dataset.day)!==todayUTC()) return studyHome()
  updateHomeLead()
}

function homeLesson() {
  const next = nextLessonLink()
  const lesson = next.href.match(/^#lesson-(\d+)-(\d+)$/)
  if (!lesson) return {title:'Practise by subject',label:'Syllabus complete',action:'Take a quiz',href:'#practice'}
  const i = Number(lesson[1]), j = Number(lesson[2])
  return {title:note(i,j)[0],label:subjects[i][0],action:next.label,href:next.href}
}

function updateHomeLead() {
  const minute = homeClock()
  const first = canPlan() && !profile.preview ? profileValues(accountUser,studentDetails).full_name.split(' ')[0] : ''
  const greeting = minute<720?'Good morning':minute<1020?'Good afternoon':'Good evening'
  $('#homeGreeting').textContent = greeting+(first?', '+first:'')
  const tasks = agenda?.get(selected) || []
  const block = tasks.length ? homeBlock(tasks,config.checked,minute) : null
  const lead = $('#homeLead')
  let title, label, action, href, run
  if (block) {
    const row = block.row
    const rest = row.type==='Break'
    label = block.label+(row.startTime!=null?' · '+clockTime(row.startTime):'')
    title = rest?'10-minute break':taskName(tasks[row.index])
    action = rest?'Break timer':row.minutes?'Focus · '+hours(row.minutes):'Open timetable'
    if (rest) run = takeStudyBreak
    else if (row.minutes) run = ()=>timeTask(row.index,row.blockIndex)
    else href = '#calendar'
  } else {
    const lesson = homeLesson()
    title = lesson.title
    label = tasks.length?'Day complete':lesson.label
    action = lesson.action
    href = lesson.href
  }
  const stamp = JSON.stringify([label,title,action,block?.row.index,block?.row.blockIndex,href])
  if (lead.dataset.stamp===stamp) return
  lead.dataset.stamp = stamp
  lead.innerHTML = `<span class="leadLabel"></span><h2></h2>${run?
    '<button type="button">'+icon(block.row.type==='Break'?'coffee':'play')+action+'</button>':
    '<a href="'+href+'">'+action+icon('arrow')+'</a>'}`
  lead.querySelector('.leadLabel').textContent = label
  lead.querySelector('h2').textContent = title
  if (run) lead.querySelector('button').onclick = run
}

function homeTasks() {
  const tasks = agenda.get(selected) || []
  const finished = tasks.filter(task=>config.checked[task.id]).length
  const progress = timetableProgress(agenda,config.checked,selected)
  pendingSummary(progress)
  const list = $('#homeTasks')
  list.innerHTML = `<div class="homeSectionHead"><h2>Today’s tasks</h2>
    <a href="#calendar">Timetable ${icon('next')}</a></div>
    ${tasks.length?`<div class="homeCount" role="status">${finished} of ${tasks.length} done ${bar(100*finished/tasks.length)}</div>`:
      '<p class="homeRest"></p>'}`
  if (!tasks.length) {
    const upcoming = [...agenda].find(([date,items])=>date>selected && items.length)
    $('.homeRest').textContent = upcoming?'No tasks today. Next study day is '+fmt(upcoming[0])+'.':'No tasks scheduled today.'
  }
  tasks.forEach((task,index)=>{
    const row = document.createElement('div')
    row.className = 'homeTask'
    const info = [task.startTime!=null?clockTime(task.startTime):'',task.minutes?hours(task.minutes):'',task.type].filter(Boolean)
    row.innerHTML = `<label><input type="checkbox" aria-labelledby="homeTask${index}"></label>
      <a href="#calendar"><span><b id="homeTask${index}"></b><small></small></span>${icon('next')}</a>`
    row.querySelector('b').textContent = taskName(task)
    row.querySelector('small').textContent = info.join(' · ')
    const box = row.querySelector('input')
    box.checked = !!config.checked[task.id]
    box.onchange = ()=>toggleTask(task.id,box.checked,box,refreshHomeTasks)
    row.querySelector('a').onclick = ()=>{
      window.addEventListener('hashchange',()=>requestAnimationFrame(()=>{
        const target = document.querySelectorAll('#agenda .task input')[index]
        target?.closest('.task').scrollIntoView({block:'center'})
      }),{once:true})
    }
    list.append(row)
  })
}

function refreshHomeTasks(id,value) {
  if (selected!==todayUTC()) return studyHome()
  const tasks = agenda.get(selected)
  const index = tasks.findIndex(task=>task.id===id)
  homeTasks()
  updateHomeLead()
  refreshHomeStreak()
  const box = document.querySelectorAll('#homeTasks input')[index]
  if (box instanceof HTMLElement) box.focus({preventScroll:true})
  if (value) {
    feedback(box,true)
    if (tasks.every(t=>config.checked[t.id])) celebrate(box)
  }
}

function studyHome() {
  const day = todayUTC()
  const timetable = canPlan() && config ? dashboardTimetable(config) : null
  agenda = timetable?.days
  if (agenda) {
    selected = day
    sessionStorage.selectedPlanDay = selected
  }
  const summary = studySummary()
  const percent = syllabusPercent(summary.topics)
  const shortcuts = [['plans','Subjects','Plans'],['path','tree','Study path'],['saved','Bookmarks','Saved'],['papers','layers','Papers']]
  $('#learn').innerHTML = `<section id="studyHome" data-day="${day}">
    <div class="homeHeading"><div class="homeDay"><time datetime="${iso(day)}">${fmt(day,{weekday:'long',day:'numeric',month:'long'})}</time>
      <a href="#progress" id="homeStreak"></a></div>
      <h1 id="homeGreeting"></h1></div>
    <div class="homeGrid">
      <div id="homeLead"></div>
      <div class="homeTools">${shortcuts.map(([path,symbol,name])=>`<a href="#${path}"><span>${icon(symbol)}</span>${name}</a>`).join('')}</div>
      <div class="homeSchedule">
        <div id="reviewLink"></div>
        ${agenda?'<div id="pendingWork" hidden></div><section id="homeTasks"></section>':
        `<a class="homePlan" href="${timetable?.href || '#plans'}">${planArt('structured')}<span><b>${timetable?timetable.detail:'Build a timetable'}</b><small>${timetable?'Manage your saved study plan':'Choose your study days and hours'}</small></span>${icon('next')}</a>`}
      </div>
      <section class="homeProgress">
        <div class="homeSectionHead"><h2>My progress</h2><a href="#progress">Details ${icon('next')}</a></div>
        <a class="homeTotals" href="#progress">
          <span class="ring" style="--done:${percent}%"><b>${percent}%</b></span>
          <span><b>${summary.topics} of ${total} topics</b>
          <small>${summary.subjectsDone} of ${subjects.length} subjects complete</small>
          <small>${summary.quizzes} of ${subjects.length} quizzes taken</small></span>
        </a>
      </section>
    </div></section>`
  updateHomeLead()
  refreshHomeStreak()
  refreshReviewLink()
  if (agenda) homeTasks()
}

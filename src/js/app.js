const $=s=>document.querySelector(s),modal=$('dialog'),content=$('#body'),search=$('.search input'),filter=$('.filter select')
const root=document.documentElement
$('#resourceBtn').insertAdjacentHTML('beforeend',icon('chevron'))
$('#progressLink').insertAdjacentHTML('afterbegin',icon('checklist'))
$('#menu').innerHTML=icon('menu')
const quickNav = $('#quickNav')
quickNav.innerHTML = [appView()?['home','home','Home']:['plans','Subjects','Plans'],['calendar','calendar','Timetable'],
 ['syllabus','book','Syllabus'],['practice','Practice','Practice'],['progress','chart','Progress']].map(([id,symbol,label])=>
  `<a href="#${id}">${icon(symbol)}${label}</a>`).join('')
const resourceMenu=$('#resourceLinks'),nav=$('nav')
resourceMenu.querySelectorAll('[data-icon]').forEach(a=>a.insertAdjacentHTML('afterbegin',icon(a.dataset.icon)))
function toggleResources(open) {
 resourceMenu.hidden=!open
 $('#resourceBtn').setAttribute('aria-expanded',String(open))
}
function toggleNav(open) {
 nav.classList.toggle('open',open)
 $('#menu').setAttribute('aria-expanded',String(open))
 $('#menu').innerHTML=icon(open?'close':'menu')
 if(!open)toggleResources(false)
}
$('#menu').onclick=e=>{
 e.stopPropagation()
 toggleNav(!nav.classList.contains('open'))
}
$('#resourceBtn').onclick=()=>toggleResources(resourceMenu.hidden)
document.addEventListener('click',e=>{
 if(!(e.target instanceof Element))return
 if(!e.target.closest('.resources'))toggleResources(false)
 if(!e.target.closest('header')||e.target.closest('a,#progressLink,#timerButton,.accountLink'))toggleNav(false)
})
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||modal.open)return
 if(!resourceMenu.hidden){
  toggleResources(false)
  $('#resourceBtn').focus()
 } else if(nav.classList.contains('open')){
  toggleNav(false)
  $('#menu').focus()
 }
})

function theme(){
 const dark=root.dataset.theme==='dark'
 if (appView()) {
   const tint = getComputedStyle(root).getPropertyValue('--surface').trim()
   document.querySelectorAll('meta[name=theme-color]').forEach(meta=>meta.setAttribute('content',tint))
 }
 $('#theme').innerHTML=icon(dark?'sun':'moon')
 $('#theme').title='Switch to '+(dark?'light':'dark')+' mode'
 $('#theme').setAttribute('aria-label',$('#theme').title)
}
$('#theme').onclick=()=>{
 const switcher=$('#theme')
 moveElement(switcher,[{transform:'rotate(-110deg) scale(.5)'},{transform:'rotate(0) scale(1)'}],390)
 preferences.gategridTheme=root.dataset.theme=root.dataset.theme==='dark'?'light':'dark'
 theme()
}
theme()

// Shared syllabus progress
const counts=outline.map(rows=>rows.flat().length),total=counts.reduce((a,b)=>a+b)
const key=(i,j,k)=>'item-'+i+'-'+j+'-'+k
const label=i=>i===10?'General aptitude':'Section '+String(i+1).padStart(2,'0')
const note=(i,j)=>subjects[i][j+2].split('|')
const done=i=>outline[i].reduce((sum,row,j)=>sum+row.filter((_,k)=>state[key(i,j,k)]).length,0)
const pct=i=>Math.floor(100*done(i)/counts[i])
const bar=p=>'<div class="track"><div style="width:'+p+'%"></div></div>'
let page
let state = testRequested ? {} : readGuestStudy()

// Route names match the public hash links. Lessons and flowcharts share the study path.
function route() {
  if (location.hash==='#today' || location.hash==='#timer') {
    const timer = location.hash==='#timer'
    selected = todayUTC()
    sessionStorage.selectedPlanDay = selected
    history.replaceState(null,'',location.pathname+location.search+(config?'#calendar':appView()?'#home':'#plans'))
    if (timer) openFocus()
  }
  const [name, plan] = location.hash.slice(1).split('/')
  if (name==='home' || appView() && !name) page = 'home'
  else if (name === 'setup' && Object.hasOwn(plans, plan)) page = 'setup'
  else if (Object.hasOwn(libraryTitles, name) || ['calendar','progress','reviews','weekly','topics','readiness','papers','mocks','mistakes','admin','plan-request'].includes(name)) page = name
  else if (name === 'path' || /^(lesson|flow)-/.test(name)) page = 'path'
  else page = 'plans'
  search.value = filter.value = ''
  render()
  window.scrollTo(0, 0)
  enterPage()
}

function render() {
  disposeFlow()
  if (page !== 'papers' && page !== 'mocks' && page !== 'mistakes') closePaperReader()
  if (page !== 'mistakes') resetNotebook()
  $('.practiceLinks').hidden = page !== 'practice'
  mockBanner()
  if (appView()) installedNavigation()
  const active = ['setup','plan-request'].includes(page) ? 'plans' : ['weekly','topics','readiness'].includes(page)?'progress':page
  document.querySelectorAll('#primaryNav a,#quickNav a').forEach(a => {
    const current = ['papers','mocks','mistakes'].includes(active) && quickNav.contains(a) ? 'practice' : active
    if (a.getAttribute('href') === '#' + current) a.setAttribute('aria-current', 'page')
    else a.removeAttribute('aria-current')
  })
  $('#resourceBtn').classList.toggle('active', !!resourceMenu.querySelector('[aria-current]'))
  const library = Object.hasOwn(libraryTitles, page)
  $('#welcome').hidden = page !== 'plans'
  $('#hero').hidden = true
  $('#learn').hidden = library
  $('.toolbar').hidden = $('#grid').hidden = !library
  if (library) {
    $('#learn').replaceChildren()
    return showSubjects()
  }
  if (page === 'home') return studyHome()
  if (page === 'plans') return choosePlan()
  if (page === 'setup') return setup(location.hash.split('/')[1])
  if (page === 'calendar') return calendar()
  if (page === 'progress') return progressDashboard()
  if (page === 'topics') return topicsPage()
  if (page === 'readiness') return readinessPage()
  if (page === 'reviews') return reviewsPage()
  if (page === 'weekly') return weeklyPage()
  if (page === 'papers') return papersPage()
  if (page === 'mocks') return mocksPage()
  if (page === 'mistakes') return notebookPage()
  if (page === 'admin') return adminPortal()
  if (page === 'plan-request') return paidGate(location.hash==='#plan-request/revision' ? 'revision' : 'original')

  const flow = location.hash.match(/^#flow-(\d+)$/)
  if (flow && flowRows[+flow[1]]) return flowPage(+flow[1])
  const lesson = location.hash.match(/^#lesson-(\d+)-(\d+)$/)
  if (lesson && examples[+lesson[1]]?.[+lesson[2]]) return lessonPage(+lesson[1], +lesson[2])
  $('#hero').hidden = false
  roadmap()
}

function show(tag,title,html){
 $('#tag').textContent=tag
 content.innerHTML='<h2 id="dialogTitle">'+title+'</h2>'+html
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
 $('#close').focus()
 reveal(content)
}
function overview(){
 const dashboard=page==='progress'?'':'<a class="link" href="#progress">View full progress '+icon('arrow')+'</a>'
 const plan=config&&hasPlanAccess(config.plan)&&makePlan(config)
 const tasks=plan?[...plan.values()].flat():[]
 const completed=tasks.filter(t=>config.checked[t.id]).length
 const planProgress=tasks.length?
  `<a class="link" href="#calendar">Timetable tasks<span>${completed} / ${tasks.length}</span>${bar(100*completed/tasks.length)}</a>`:
  '<a class="link" href="#plans">Choose a study plan →</a>'
 show('GATE CSE','My progress',dashboard+planProgress+'<h3>Syllabus topics</h3>'+subjects.map(([name],i)=>`<button class="link" onclick="study(${i},true)">${name}<span>${done(i)} / ${counts[i]}</span>${bar(pct(i))}</button>`).join(''))
}

$('.search').insertAdjacentHTML('afterbegin',icon('search'))
$('.filter').insertAdjacentHTML('beforeend',icon('filter')+'<span id="filterText"></span>')
$('#close').innerHTML=icon('close')
initMotion()
$('#source').insertAdjacentHTML('afterbegin',icon('book'))
$('#mistakeShortcut .tile').innerHTML = icon('note')
$('#mistakeShortcut .row').insertAdjacentHTML('beforeend',icon('arrow'))
$('#mockShortcut .tile').innerHTML = icon('timer')
$('#mockShortcut .row').insertAdjacentHTML('beforeend',icon('arrow'))

modal.addEventListener('click',e=>{
 if(e.target.closest('a[href^="#"]'))modal.close()
})
search.oninput=filter.onchange=render
window.addEventListener('resize',revealReadyPoint)
window.onkeydown=e=>{
 if(e.key==='/'&&!modal.open&&!$('.toolbar').hidden&&!$('.tools').hidden&&document.activeElement!==search){e.preventDefault();search.focus()}
}
initAppTools()
startAccounts()

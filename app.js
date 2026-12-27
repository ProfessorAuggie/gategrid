const $=s=>document.querySelector(s),modal=$('dialog'),content=$('#body'),search=$('input'),filter=$('select')
const routes=['syllabus','practice','papers','saved','path','calendar','plans','setup']
const root=document.documentElement
$('#resourceBtn').insertAdjacentHTML('beforeend',icon('chevron'))
$('#progressLink').insertAdjacentHTML('afterbegin',icon('chart'))
$('.examLabel').insertAdjacentHTML('afterbegin',icon('cap'))
$('#menu').innerHTML=icon('menu')
const resourceMenu=$('#resourceLinks'),nav=$('nav')
resourceMenu.querySelectorAll('a').forEach((a,i)=>a.insertAdjacentHTML('afterbegin',icon(['tree','Practice','layers','Bookmarks','code'][i])))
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
 if(!e.target.closest('header')||e.target.closest('a,#progressLink,#timerButton'))toggleNav(false)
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
 $('#theme').innerHTML=icon(dark?'sun':'moon')
 $('#theme').title='Switch to '+(dark?'light':'dark')+' mode'
 $('#theme').setAttribute('aria-label',$('#theme').title)
}
$('#theme').onclick=()=>{
 const switcher=$('#theme')
 moveElement(switcher,[{transform:'rotate(-110deg) scale(.5)'},{transform:'rotate(0) scale(1)'}],390)
 localStorage.gategridTheme=root.dataset.theme=root.dataset.theme==='dark'?'light':'dark'
 theme()
}
theme()
function layout(name){
 localStorage.gategridLayout=name
 render()
}
const state=JSON.parse(localStorage.gategrid||'{}')
const counts=outline.map(rows=>rows.flat().length),total=counts.reduce((a,b)=>a+b)
const key=(i,j,k)=>'item-'+i+'-'+j+'-'+k
const label=i=>i===10?'General aptitude':'Section '+String(i+1).padStart(2,'0')
const note=(i,j)=>subjects[i][j+2].split('|')
const done=i=>outline[i].reduce((sum,row,j)=>sum+row.filter((_,k)=>state[key(i,j,k)]).length,0)
const pct=i=>Math.floor(100*done(i)/counts[i])
const bar=p=>'<div class="track"><div style="width:'+p+'%"></div></div>'
let page
outline.forEach((rows,i)=>rows.forEach((row,j)=>{
 if(state[i+'-'+j]) {
 row.forEach((_,k)=>state[key(i,j,k)]=true)
 delete state[i+'-'+j]
 }
}))
function save(){
 localStorage.gategrid=JSON.stringify(state)
 render()
}
function bookmark(i){
 state['b'+i]=!state['b'+i]
 save()
}
function route(){
 page=routes.indexOf(location.hash.slice(1).split('/')[0])
 if(page<0)page=/^#(lesson|flow)-/.test(location.hash)?4:6
 if(page===7&&!Object.hasOwn(plans,location.hash.split('/')[1]||''))page=6
 search.value=filter.value=''
 render()
 window.scrollTo(0,0)
 enterPage()
}
function matches(s){
 return s.toLowerCase().includes(search.value.trim().toLowerCase())
}
function groupMatches(i,j){
 return [note(i,j)[0],...outline[i][j]].some(matches)
}
function render(){
 disposeFlow()
 const active=page===7?'plans':routes[page]
 nav.querySelectorAll('a').forEach(a=>{
  if(a.hash==='#'+active)a.setAttribute('aria-current','page')
  else a.removeAttribute('aria-current')
 })
 $('#resourceBtn').classList.toggle('active',!!resourceMenu.querySelector('[aria-current]'))
 $('#welcome').hidden=page!==6
 const completed=subjects.reduce((sum,_,i)=>sum+done(i),0)
 const list=localStorage.gategridLayout==='list'
 $('#grid').classList.toggle('list',list&&page!==2)
 $('#views').innerHTML=['Grid','List'].map((view,i)=>`<button title="${view} view" aria-label="${view} view" aria-pressed="${list===Boolean(i)}" onclick="layout('${view.toLowerCase()}')">${icon(i?'list':'Subjects')}</button>`).join('')
 const percentage=completed===0?0:Math.max(1,Math.floor(100*completed/total))
 $('#progress').innerHTML=`<span class="ring" style="--done:${100*completed/total}%"><b>${percentage}%</b></span><span class="progress-copy">Your progress<small>${completed} of ${total} topics completed</small><span class="row">View breakdown ${icon('arrow')}</span></span>`
 $('#stats').textContent='Computer Science and Information Technology'
 $('#start').innerHTML=(completed===total?'Review subjects':completed?'Continue learning':'Start learning')+icon('arrow')
 const learning=page>=4
 const lesson=location.hash.match(/^#lesson-(\d+)-(\d+)$/)
 const match=location.hash.match(/^#flow-(\d+)$/)
 const flow=match&&flowRows[+match[1]]?Number(match[1]):null
 const inside=learning&&lesson&&!!examples[+lesson[1]]?.[+lesson[2]]
 $('#hero').hidden=page!==4||inside||flow!==null
 $('#learn').hidden=!learning
 $('.toolbar').hidden=$('#grid').hidden=learning
 if(page===6)return choosePlan()
 if(page===7)return setup(location.hash.split('/')[1])
 if(page===5)return calendar()
 if(flow!==null)return flowPage(flow)
 if(learning){
   if(inside)lessonPage(+lesson[1],+lesson[2])
   else roadmap()
   return
 }
 $('#learn').replaceChildren()
 $('.tools').hidden=page===2
 $('.filter').hidden=page===1
 $('#filterText').textContent=filter.value||'Filter'
 if(page===2)return papers()
 const ids=subjects.map((_,i)=>i).filter(i=>{
 if(page===3&&!state['b'+i])return false
 if(filter.value&&filter.value!==(pct(i)===100?'Completed':done(i)?'In progress':'Not started'))return false
 return matches(subjects[i][0])||matches(summaries[i])||outline[i].some((_,j)=>groupMatches(i,j))
 })
 $('h2').innerHTML=(page===0?(search.value||filter.value?'Subjects':'All subjects'):['','Practice quizzes','','Saved subjects'][page])+' <span class="count">'+ids.length+'</span>'
 if(page===0&&syllabusSource)$('h2').insertAdjacentHTML('beforeend',`<button class="edition" onclick="sources()">GATE ${syllabusYear} syllabus ${icon('external')}</button>`)
 $('#grid').innerHTML=ids.map(i=>{
 const [name,symbol]=subjects[i],saved=!!state['b'+i]
 return `<article class="subject">
 <div class="tile">${icon(({0:'sigma',6:'layers',10:'bulb'})[i]||symbol)}</div>

 <button class="save ${saved?'saved':''}" aria-pressed="${saved}" aria-label="Save ${name}" onclick="bookmark(${i})">${icon('Bookmarks')}</button>
 <button class="title" onclick="${page===1?'quiz':'study'}(${i})">${name}</button><p>${summaries[i]}</p><div class="completion">
 ${page===1?`<div class="row meta">${state['score'+i]?'Last score · '+state['score'+i]:'3 questions'}${icon('arrow')}</div>`:`<div class="row meta"><span>${done(i)} / ${counts[i]} topics</span>${pct(i)}%</div>${bar(pct(i))}`}
 </div></article>`
 }).join('')||'<p>'+(page===3&&!search.value&&!filter.value?'Save subjects using the bookmark on each card.':'No matching subjects. Try a different search or filter.')+'</p>'
}
function show(tag,title,html){
 $('#tag').textContent=tag
 content.innerHTML='<h2 id="dialogTitle">'+title+'</h2>'+html
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
 $('#close').focus()
 reveal(content)
}
function study(i,resume=false){
 const rows=outline[i]
 const first=rows.findIndex((row,j)=>resume?row.some((_,k)=>!state[key(i,j,k)]):groupMatches(i,j))
 const groups=rows.map((row,j)=>{
 const [title,text]=note(i,j)
 const [prompt,answer]=recall[i][j].split("|")
 return `<details ${j===Math.max(first,0)||(!resume&&search.value&&groupMatches(i,j))?'open':''}>
 <summary>${title}<span>${row.filter((_,k)=>state[key(i,j,k)]).length} / ${row.length}</span></summary>
 <a class="lessonLink row" href="#lesson-${i}-${j}">Open guided lesson ${icon("arrow")}</a>
 <p><strong>Revision note</strong><br>${text}</p>
 ${row.map((topic,k)=>`<label class="check"><input type="checkbox" onchange="mark(this,${i},${j},${k})" ${state[key(i,j,k)]?'checked':''}><span>${topic}</span></label>`).join('')}
 <div class="recall"><strong>Quick check</strong><br>${prompt}<details><summary>Show solution</summary>${answer}</details></div>
 </details>`
 }).join('')
 show(label(i),subjects[i][0],`<div id="status"></div><a class="lessonLink row" href="#flow-${i}">${icon('tree')} Subject flowchart ${icon('arrow')}</a>${groups}<button class="primary" onclick="quiz(${i})">Practice this subject ${icon('arrow')}</button>`)
 statusBar(i)
}
function statusBar(i){
 $('#status').innerHTML=done(i)+' of '+counts[i]+' topics completed'+bar(pct(i))
}
function mark(box,i,j,k){
 state[key(i,j,k)]=box.checked
 state.last=i
 const group=box.closest('details')
 group.querySelector('summary span').textContent=group.querySelectorAll(':checked').length+' / '+outline[i][j].length
 statusBar(i)
 save()
}
function overview(){
 const plan=config&&makePlan(config)
 const tasks=plan?[...plan.values()].flat():[]
 const completed=tasks.filter(t=>config.checked[t.id]).length
 const planProgress=tasks.length?
  `<a class="link" href="#calendar">Timetable tasks<span>${completed} / ${tasks.length}</span>${bar(100*completed/tasks.length)}</a>`:
  '<a class="link" href="#plans">Choose a study plan →</a>'
 show('GATE CSE','My progress',planProgress+'<h3>Syllabus topics</h3>'+subjects.map(([name],i)=>`<button class="link" onclick="study(${i},true)">${name}<span>${done(i)} / ${counts[i]}</span>${bar(pct(i))}</button>`).join(''))
}
const link=(url,name)=>`<a class="row" target="_blank" rel="noopener" href="${url}">${name} ${icon('external')}</a>`
function sources(){
 if(!syllabusSource)return show('GateGrid','Official syllabus','<p>No verified syllabus references are configured for this edition.</p>')
 const {institute,index,cs,ga}=syllabusSource
 show(institute+' · GATE '+syllabusYear,'Official syllabus',`<p>GateGrid groups this edition into ${total} checklist items. Notes and quizzes are independent study aids. Check the official syllabus for your exam cycle.</p>
 <div class="link">${link(cs,'Computer Science and Information Technology (PDF)')}</div>
 <div class="link">${link(ga,'General Aptitude (PDF)')}</div>
 <div class="link">${link(index,'GATE '+syllabusYear+' test papers and syllabi')}</div>`)
}
function papers(){
 $('h2').textContent='Official past papers'
 const {root:base,papers:entries,index,label:caption}=paperArchive
 $('#grid').innerHTML=entries.map(([year,session,paper,answers])=>
  `<article><div class="section">GATE · Session ${session}</div><h3>${year} Computer Science · CS${session}</h3><div class="link">${link(base+paper,'Question paper')}</div><br>${link(base+answers,'Answer key')}</article>`
 ).join('')+link(index,caption)
}
function quiz(i,n=0,score=0){
 if(n===3){
 state['score'+i]=score+' / 3';save()
 show(subjects[i][0],'You scored '+score+' / 3',`<button class="primary" onclick="study(${i})">Review subject</button><button class="link" onclick="quiz(${i})">Try again</button>`)
 if(score===3)celebrate($('#dialogTitle'))
 return
 }
 const [question,correct,b,c,why]=[subjects[i].at(-1),...extra[i]][n].split('|')
 show('Practice · '+(n+1)+' of 3',question,'')
 const choices=[correct,b,c]
 for(let j=2;j>0;j--){
 const k=Math.floor(Math.random()*(j+1))
 ;[choices[j],choices[k]]=[choices[k],choices[j]]
 }
 choices.forEach(answer=>{
 const btn=document.createElement('button')
 btn.className='choice';btn.textContent=answer
 btn.onclick=()=>{
 const ok=answer===correct
 content.querySelectorAll('button').forEach(el=>{
 el.disabled=true
 if(el.textContent===correct)el.classList.add('correct')
 })
 if(!ok)btn.classList.add('wrong')
 feedback(btn,ok)
 content.insertAdjacentHTML('beforeend',`<p role="status"><strong>${ok?'Correct!':'Answer · '+correct}</strong><br>${why}</p><button class="primary" onclick="quiz(${i},${n+1},${score+Number(ok)})">${n===2?'See results':'Next question'} ${icon('arrow')}</button>`)
 }
 content.append(btn)
 })
}
$('.search').insertAdjacentHTML('afterbegin',icon('search'))
$('.filter').insertAdjacentHTML('beforeend',icon('filter')+'<span id="filterText"></span>')
$('#close').innerHTML=icon('close')
initMotion()
initFocus()
$('#source').insertAdjacentHTML('afterbegin',icon('book'))

modal.addEventListener('click',e=>{
 if(e.target.closest('a[href^="#"]'))modal.close()
})
search.oninput=filter.onchange=render
window.onhashchange=()=>{modal.close();route()}
window.onkeydown=e=>{
 if(e.key==='/'&&!modal.open&&page<4&&page!==2&&document.activeElement!==search){e.preventDefault();search.focus()}
}
route()

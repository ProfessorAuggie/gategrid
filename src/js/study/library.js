const libraryTitles = {
  syllabus: "All subjects",
  practice: "Practice quizzes",
  saved: "Saved subjects"
}

function layout(name){
 preferences.gategridLayout=name
 render()
}
// The progress dialog also opens on top of a timetable draft, an order or
// the admin portal. Refresh only views that display the changed study data.
function saveSubjectProgress() {
 saveStudy()
 if (Object.hasOwn(libraryTitles,page)) showSubjects()
 else if (page==='progress') updateDashboard()
 else if (page==='calendar' && $('#agenda')) pick(selected)
 else if (page==='path' || page==='home' || page==='reviews' || page==='weekly') render()
}
function bookmark(i){
 state['b'+i]=!state['b'+i]
 saveSubjectProgress()
}
function matches(s){
 return s.toLowerCase().includes(search.value.trim().toLowerCase())
}
function groupMatches(i,j){
 return [note(i,j)[0],...outline[i][j]].some(matches)
}
function showSubjects(){
 if(page==='syllabus'){
   $('#hero').hidden=false
   showStudyProgress()
 }
 const list=preferences.gategridLayout==='list'
 $('#grid').classList.toggle('list',list)
 $('#views').innerHTML=['Grid','List'].map((view,i)=>`<button title="${view} view" aria-label="${view} view" aria-pressed="${list===Boolean(i)}" onclick="layout('${view.toLowerCase()}')">${icon(i?'list':'Subjects')}</button>`).join('')
 $('.filter').hidden=page==='practice'
 $('#filterText').textContent=filter.value||'Filter'
 const heading=$('.toolbar h2')
 heading.textContent=libraryTitles[page]
 if(page==='practice'){
   showPaperShortcut()
   refreshMistakeLinks()
 }
 const ids=subjects.map((_,i)=>i).filter(i=>{
 if(page==='saved'&&!state['b'+i])return false
 if(filter.value&&filter.value!==(pct(i)===100?'Completed':done(i)?'In progress':'Not started'))return false
 return matches(subjects[i][0])||matches(summaries[i])||outline[i].some((_,j)=>groupMatches(i,j))
 })
 if(page==='syllabus'&&(search.value||filter.value))heading.textContent='Subjects'
 heading.insertAdjacentHTML('beforeend',' <span class="count">'+ids.length+'</span>')
 if(page==='practice')heading.insertAdjacentHTML('beforeend',`<a class="row edition" href="#topics">Topic analysis ${icon('arrow')}</a>`)
 if(page==='syllabus'&&syllabusSource)heading.insertAdjacentHTML('beforeend',`<button class="edition" onclick="sources()">GATE ${syllabusYear} syllabus ${icon('external')}</button>`)
 $('#grid').innerHTML=ids.map(i=>{
 const [name,symbol]=subjects[i],saved=!!state['b'+i]
 return `<article class="subject" data-subject="${i}">
 <div class="tile">${icon(symbol)}</div>

 <button class="save ${saved?'saved':''}" aria-pressed="${saved}" aria-label="Save ${name}" onclick="bookmark(${i})">${icon('Bookmarks')}</button>
 <button class="title" onclick="${page==='practice'?'quiz':'study'}(${i})">${name}</button><p>${summaries[i]}</p><div class="completion">
 ${page==='practice'?`<div class="row meta">${state['score'+i]?'Last score · '+state['score'+i]:'3 questions'}${icon('arrow')}</div>`:`<div class="row meta"><span>${done(i)} / ${counts[i]} topics</span>${pct(i)}%</div>${bar(pct(i))}`}
 </div></article>`
 }).join('')||'<p>'+(page==='saved'&&!search.value&&!filter.value?'Save subjects using the bookmark on each card.':'No matching subjects. Try a different search or filter.')+'</p>'
}

function study(i,resume=false){
 const rows=outline[i]
 const first=rows.findIndex((row,j)=>resume?row.some((_,k)=>!state[key(i,j,k)]):groupMatches(i,j))
 const groups=rows.map((row,j)=>{
 const lock=lessonLock(i,j)
 const [title,text]=note(i,j)
 const [prompt,answer]=recall[i][j].split("|")
 return `<details ${j===Math.max(first,0)||(!resume&&search.value&&groupMatches(i,j))?'open':''}>
 <summary>${title}<span>${row.filter((_,k)=>state[key(i,j,k)]).length} / ${row.length}</span></summary>
 <a class="lessonLink row" href="#lesson-${i}-${j}">Open guided lesson ${icon("arrow")}</a>
 <p><strong>Revision note</strong><br>${text}</p>
 ${lock.notice}
 ${row.map((topic,k)=>`<label class="check"><input type="checkbox" ${lock.attributes} onchange="mark(this,${i},${j},${k})" ${state[key(i,j,k)]?'checked':''}><span>${topic}</span></label>`).join('')}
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
 if(!recordTopic(box,i,j,k))return
 reviewHint(box,key(i,j,k))
 const group=box.closest('details')
 group.querySelector('summary span').textContent=group.querySelectorAll(':checked').length+' / '+outline[i][j].length
 statusBar(i)
 saveSubjectProgress()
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
function quiz(i,n=0,score=0){
 if(n===3){
 recordActivity('quiz:'+i,true,score)
 state['score'+i]=score+' / 3'
 saveStudy()
 if(page==='practice')showSubjects()
 if(page==='progress')updateDashboard()
 if(page==='home' || page==='weekly')render()
 show(subjects[i][0],'You scored '+score+' / 3',`<button class="primary" onclick="study(${i})">Review subject</button><button class="link" onclick="quiz(${i})">Try again</button><a class="link" href="#topics">View topic analysis →</a>`)
 if(state.mistakes && score<3){
 const missed=quizQuestions[i].find(q=>state.mistakes[q.id] && !state.mistakes[q.id].fixed)
 if(missed)content.insertAdjacentHTML('beforeend',`<a class="row toNotebook" href="#mistakes/${missed.id}/review">${icon('note')} Review mistakes ${icon('arrow')}</a>`)
 }
 if(score===3)celebrate($('#dialogTitle'))
 return
 }
 askQuizQuestion(quizQuestions[i][n],'Practice · '+(n+1)+' of 3',n===2?'See results':'Next question',
   ok=>quiz(i,n+1,score+Number(ok)))
}

// Use the same grading, feedback and storage for subject quizzes and topic drills.
function askQuizQuestion(q,tag,next,advance,completedDrill=''){
 const {title,options,why}=q
 show(tag,title,'')
 quizOrder().forEach(index=>{
   const btn=document.createElement('button')
   btn.className='choice'
   btn.textContent=options[index]
   btn.onclick=()=>{
     const ok=index===0
     content.querySelectorAll('button').forEach(el=>{
       el.disabled=true
       if(el.textContent===options[0])el.classList.add('correct')
     })
     if(!ok)btn.classList.add('wrong')
     const changed=trackMistake(q,String(index),'quiz')
     recordAttempt(q,'quiz',ok)
     if(completedDrill)recordActivity('drill:'+completedDrill,true)
     saveStudy()
     if(changed)refreshMistakeLinks()
     refreshTopicReport()
     feedback(btn,ok)
     content.insertAdjacentHTML('beforeend',`<p role="status"><strong>${ok?'Correct!':'Answer · '+options[0]}</strong><br>${why}</p>
       <button class="primary">${next} ${icon('arrow')}</button>${changed?`<span class="row toNotebook">${icon(ok?'check':'note')} ${ok?'Corrected in notebook':'Saved to notebook'}</span>`:''}`)
     content.querySelector('.primary').onclick=()=>advance(ok)
   }
   content.append(btn)
 })
}

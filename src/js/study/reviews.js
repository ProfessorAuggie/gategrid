const reviewDateLabel = date => fmt(date,{day:'numeric',month:'short'})
const topicCountLabel = n => n+(n===1?' topic':' topics')

function nextReviewLabel(topic,today) {
  if (topic.finished) return 'All five reviews complete'
  if (topic.next===null) return 'Needs more study dates'
  if (topic.next<today) return 'Overdue · '+reviewDateLabel(topic.next)
  if (topic.next===today) return 'Due today'
  if (topic.next===today+dayMs) return 'Tomorrow · '+reviewDateLabel(topic.next)
  return 'Next · '+reviewDateLabel(topic.next)
}

function refreshReviewLink() {
  const link = $('#reviewLink')
  if (!link) return
  const queue = reviewQueue()
  const count = queue.due.length
  const next = queue.upcoming[0]
  const detail = count ? topicCountLabel(count)+' ready to review' :
    next ? nextReviewLabel(next,queue.today) :
    queue.older.length ? 'Set up reviews for past topics' :
    queue.finished.length ? 'All reviews complete' : 'Review each topic five times'
  link.innerHTML = `<a href="#reviews" class="reviewLink">
    <span class="revIcon">${icon('layers')}</span>
    <span><strong>Spaced revision</strong><small>${detail}</small></span>
    <b>${count?'Start':'View'}</b>${icon('next')}</a>`
}

function reviewHint(box,id) {
  const panel = box.closest('.targets,details,#body')
  if (!panel) return
  const previous = panel.querySelector('.reviewHint')
  if (previous) previous.remove()
  if (!box.checked) return
  const topic = reviewQueue().topics.find(t=>t.id===id)
  if (!topic) return
  const label = topic.next===null ? 'Check your review dates' : 'First review · '+fmt(topic.next)
  const line = box.closest('label')
  line.insertAdjacentHTML('afterend',`<a class="reviewHint" href="#reviews">${icon('layers')} ${label} ${icon('arrow')}</a>`)
}

function reviewDayLink(queue,days,date) {
  const topics = days.get(date) || []
  const overdue = date===queue.today && queue.due.some(t=>t.next<date)
  if (!topics.length && !overdue) return ''
  const label = overdue ? topicCountLabel(queue.due.length)+' ready, including overdue reviews' :
    topicCountLabel(topics.length)+' · '+topics.map(t=>t.name).slice(0,2).join(', ')+(topics.length>2?'…':'')
  return `<a class="reviewLink" href="#reviews${overdue?'':'/'+iso(date)}">
    <span class="revIcon">${icon('layers')}</span>
    <span><strong>Spaced revision</strong><small>${label}</small></span>${icon('next')}</a>`
}

function reviewHelp() {
  show('Spaced revision','How reviews work',`<p>Check off a syllabus topic to plan five short reviews, 1, 3, 7, 15 and 30 days later. Unchecking it removes its schedule.</p>
    <p>GateGrid uses your weekly schedule and any changes for specific weeks. Reviews move past days off and breaks to the next study day. Without a timetable, every day is available. Fit these quick checks into your study blocks.</p>
    <p>Missed reviews stay due. You can complete one round per topic each day. The remaining dates adjust after a late review or timetable change. If the plan runs out of days, remaining rounds wait for more dates.</p>
    <p>Reviewing counts toward your streak. You can undo today’s reviews from Reviewed.</p>`)
}

// The graphic is decorative. Exact dates and round status are in the topic dialog.
function reviewArt() {
  return `<svg class="revArt" viewBox="0 0 250 150" aria-hidden="true">
    <path d="M10 92C-2 37 95 62 113 28S253 11 230 76s-10 55-91 53S14 135 10 92Z" fill="none" stroke="#84a2f4" stroke-width="1.7" stroke-dasharray="4 5"/>
    <g transform="rotate(-13 124 86)"><rect x="47" y="33" width="137" height="89" rx="13" fill="#698ef3" stroke="#233e87" stroke-width="2"/></g>
    <g transform="rotate(-4 124 86)"><rect x="55" y="33" width="137" height="89" rx="13" fill="#9aebd0" stroke="#233e87" stroke-width="2"/></g>
    <g transform="rotate(8 145 75)">
      <rect x="71" y="29" width="137" height="89" rx="13" fill="#fffefb" stroke="#233e87" stroke-width="2"/>
      <path d="M88 53h67" stroke="#315bdd" stroke-width="7" stroke-linecap="round"/>
      <path d="M88 72h99M88 84h82M88 96h49" stroke="#b3c8f9" stroke-width="5" stroke-linecap="round"/>
      <path d="M170 29v31l9-6 9 6V29Z" fill="#ffc65d" stroke="#233e87" stroke-width="1.8" stroke-linejoin="round"/>
    </g>
    <circle cx="200" cy="111" r="22" fill="#167765" stroke="#fff" stroke-width="3"/>
    <path d="m190 111 7 7 14-15" fill="none" stroke="#fff" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="m45 12 4 13 13 4-13 4-4 13-4-13-13-4 13-4Z" fill="#ffc65d" stroke="#91551c" stroke-width="1.6"/>
    <circle cx="224" cy="39" r="5" fill="#759bf8"/></svg>`
}

function reviewBanner(queue) {
  const {due,upcoming,reviewed,older,topics,today} = queue
  const late = due.filter(t=>t.next<today).length
  const next = upcoming[0]
  let title,description,action
  if (due.length) {
    title = topicCountLabel(due.length)+' ready'
    description = [late?late+' overdue':'',due.length>late?(due.length-late)+' due today':'',
      reviewed.length?reviewed.length+' reviewed today':''].filter(Boolean).join(' · ')
    action = `<button class="primary" id="startReviews">${icon('play')} Start review</button>`
  } else if (next?.next!=null) {
    title = reviewed.length ? 'All caught up' : 'Next review · '+reviewDateLabel(next.next)
    description = reviewed.length ? topicCountLabel(reviewed.length)+' reviewed today. Next up on '+fmt(next.next)+'.' : next.name+' · '+subjects[next.i][0]
    action = `<button class="ghost" id="nextReview">View schedule ${icon('calendar')}</button>`
  } else if (next) {
    title = 'More study days needed'
    description = 'Your remaining reviews fall outside your timetable. Add study days to fit them in.'
    action = `<a class="primary row" href="#setup/${config.plan}">Edit timetable ${icon('arrow')}</a>`
  } else if (!topics.length && older.length) {
    title = 'Start with past topics'
    description = 'Choose completed topics to start a new review schedule from today.'
    action = `<button class="primary addReviews">Choose topics ${icon('arrow')}</button>`
  } else {
    title = topics.length?'All five rounds complete':'Start with one topic'
    description = topics.length ? 'You finished all five reviews for '+topicCountLabel(topics.length)+'.' :
      'Check off a topic in the syllabus. Your first review will be on the next study day.'
    action = `<a class="primary row" href="#syllabus">Open syllabus ${icon('arrow')}</a>`
  }
  return `<div class="revBanner">
    <div><div class="revToday">${icon('calendar')} ${fmt(today,{weekday:'long',day:'numeric',month:'long'})}</div>
    <h2>${title}</h2><p>${description}</p>${action}</div>${reviewArt()}</div>`
}

function reviewRow(topic,queue,view,day) {
  const {name,i,step,rounds,due,finished} = topic
  const index = day!=null ? rounds.findIndex(r=>r.date===day) : view==='reviewed'?step-1:Math.min(step,4)
  const done = rounds[index].done
  const ready = due && index===step
  const when = done ? 'Reviewed · '+reviewDateLabel(rounds[index].date) :
    index===step ? nextReviewLabel(topic,queue.today) : reviewDateLabel(rounds[index].date)
  return `<button class="revRow" aria-haspopup="dialog" data-topic="${topic.id}" data-ready="${ready}">
    <span class="tile">${icon(subjects[i][1])}</span>
    <span class="revTopic"><b>${name}</b><small>${subjects[i][0]}</small></span>
    <span class="revRound"><span class="revDots" aria-hidden="true">${rounds.map((r,n)=>`<i class="${r.done?'done':n===index?'current':''}"></i>`).join('')}</span>
      ${finished?'All 5 done':'Round '+(index+1)+' of 5'}</span>
    <span class="revDue">${when}</span>
    <span class="revAction">${ready?'Review':'View'} ${icon('next')}</span>
  </button>`
}

function reviewsPage() {
  const queue = reviewQueue()
  const {due,upcoming,topics,older} = queue
  const history = topics.filter(t=>t.step).sort((a,b)=>b.rounds[b.step-1].date-a.rounds[a.step-1].date)
  const routeDay = location.hash.split('/')[1]
  const day = activityDate(routeDay)?Date.parse(routeDay):null
  const dated = day!==null ? reviewCalendar(queue).get(day) || [] : []
  const groups = {due,upcoming,reviewed:history}
  const old = $('#reviewPage')
  const filter = old?.dataset.route===location.hash ? old.dataset.filter : null
  const initial = day!==null?'date':filter && groups[filter]?.length?filter:due.length?'due':upcoming.length?'upcoming':'reviewed'
  $('#learn').innerHTML = `<section id="reviewPage" aria-labelledby="reviewTitle">
    <div class="revHeading"><a href="#${day===null?'progress':'calendar'}">${icon('back')} ${day===null?'My progress':'My timetable'}</a>
      <button id="revHelp">${icon('info')} How it works</button></div>
    <h1 id="reviewTitle">Spaced revision</h1>
    <p class="revIntro">Review each topic after 1, 3, 7, 15 and 30 days. Days off are skipped.</p>
    ${day===null ? reviewBanner(queue) : ''}
    ${day!==null?`<div class="revHeading revDay"><h2>${fmt(day)}</h2><a href="#reviews">All reviews ${icon('arrow')}</a></div>`:
    topics.length?`<div id="revTabs" role="group" aria-label="Filter reviews">
      ${[['due','Due now'],['upcoming','Upcoming'],['reviewed','Reviewed']].map(([id,label])=>`<button data-view="${id}">${label} <b>${groups[id].length}</b></button>`).join('')}
    </div>`:''}
    <div id="revList"></div>
    ${topics.length && older.length && day===null?`<button class="addReviews revAdd">${icon('plus')} Add past topics (${older.length})</button>`:''}
    <p class="revSync">${icon('db')} <span id="studySync" role="status"></span></p>
  </section>`
  $('#studySync').textContent = syncMessage(syncState)
  const pageRoot = $('#reviewPage')
  pageRoot.dataset.route = location.hash
  function select(view) {
    pageRoot.dataset.filter = view
    pageRoot.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)))
    const rows = view==='date'?dated:groups[view]
    const list = $('#revList')
    const empty = {due:'Nothing due right now.',upcoming:'No upcoming reviews.',reviewed:'Completed reviews will appear here.',date:'No reviews on this date.'}
    list.innerHTML = rows.length ? rows.map(t=>reviewRow(t,queue,view,day)).join('') :
      topics.length || day!==null ? `<p class="revEmpty">${empty[view]}</p>`:''
    list.querySelectorAll('[data-topic]').forEach(button=>button.onclick=()=>openReview(button.dataset.topic,day,view==='reviewed'))
  }
  select(initial)
  pageRoot.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>select(b.dataset.view))
  $('#revHelp').onclick = reviewHelp
  if ($('#startReviews')) $('#startReviews').onclick = ()=>openReview(due[0].id)
  if ($('#nextReview')) $('#nextReview').onclick = ()=>openReview(upcoming[0].id)
  if ($('.addReviews')) $('.addReviews').onclick = ()=>enrollReviews(older)
}

function enrollReviews(older) {
  show('Spaced revision','Choose past topics',`<div id="revEnroll">
    <p>These checkmarks have no review schedule. Start from today and keep your original progress.</p>
    <label class="check"><input type="checkbox" id="revAll"> Select all</label>
    <div class="revChoices">${older.map((t,index)=>`<label class="check"><input type="checkbox" value="${index}"><span>${t.name}<small>${subjects[t.i][0]}</small></span></label>`).join('')}</div>
    <button class="primary" disabled id="addSelected">Schedule reviews</button></div>`)
  const choices = [...$('.revChoices').querySelectorAll('input')]
  const add = $('#addSelected')
  const all = $('#revAll')
  $('#revEnroll').onchange = event=>{
    if (event.target===all) choices.forEach(box=>box.checked=all.checked)
    const count = choices.filter(box=>box.checked).length
    all.checked = count===choices.length
    all.indeterminate = count>0 && count<choices.length
    add.disabled = !count
    add.textContent = count?'Schedule '+topicCountLabel(count):'Schedule reviews'
  }
  add.onclick = ()=>{
    if (switchingStudent) return
    for (const box of choices) {
      const {id} = older[Number(box.value)]
      if (box.checked && state[id] && !state.reviews?.[id]) scheduleTopic(id,true)
    }
    saveStudy()
    modal.close()
    $('#reviewPage').dataset.filter = 'upcoming'
    reviewsPage()
    $('#revTabs [aria-pressed=true]')?.focus()
  }
}

function reviewTimeline(topic) {
  return `<ol class="revTimeline" aria-label="Your five review dates">${topic.rounds.map((round,index)=>{
    const active = topic.step===index
    return `<li class="${round.done?'done':active?'current':''}" ${active?'aria-current="step"':''}>
      <span>Day ${reviewIntervals[index]}</span>
      <b>${round.done?icon('check'):index+1}</b>
      ${round.date===null?'TBD':`<time datetime="${iso(round.date)}" title="${fmt(round.date)}">${reviewDateLabel(round.date)}</time>`}
    </li>`
  }).join('')}</ol>`
}

function openReview(id,day=null,history=false) {
  const queue = reviewQueue()
  const topic = queue.topics.find(t=>t.id===id)
  if (!topic) return
  const {i,j,step,finished} = topic
  const index = day!==null ? topic.rounds.findIndex(r=>r.date===day) : history ? step-1 : step
  const preview = index!==step
  const due = !preview && topic.due
  const reviewed = topic.reviewed && (day===null || day===queue.today)
  const round = topic.rounds[index]
  if (preview && !round) return reviewsPage()
  const status = preview ? 'Round '+(index+1)+(round.done?' · Reviewed on ':' · Planned for ')+fmt(round.date)
    : nextReviewLabel(topic,queue.today)
  const message = finished ? 'You completed every round for this topic.' :
    topic.next===null ? 'Reviews will resume when study dates are available.' :
    topic.due ? 'Round '+(step+1)+' is due. Open Due now to review it.' :
    'Round '+(step+1)+' unlocks on '+fmt(topic.next)+'.'
  const prompts = [
    'Explain this topic in your own words. What is the main idea?',
    'Give a small example. Can you work through it without notes?',
    'What mistake is easy to make here? Explain how to avoid it.',
    'Connect this topic to a related concept. How would you tell them apart?',
    'Imagine a GATE question on this topic. Which steps would you take to solve it?'
  ]
  const [lesson,idea] = note(i,j)
  const [question,answer] = recall[i][j].split('|')
  const schedule = reviewTimeline(topic)
  const unavailable = topic.rounds.some(r=>r.date===null)
  const practice = `<div class="revPrompt"><b>Round ${step+1} of 5 · Recall from memory</b>
    <p>${prompts[step]}</p></div>
    <button class="primary revWide" id="revealReview">Check my recall ${icon('arrow')}</button>
    <div id="reviewNotes" hidden>
      <div class="revNote"><strong>Lesson recap · ${lesson}</strong><p>${idea}</p>
        <details><summary>Practice this lesson</summary><p>${question}</p>
        <details><summary>Show solution</summary><p>${answer}</p></details></details>
      </div>
      <button class="primary revWide" id="finishReview">${icon('check')} Mark reviewed</button>
    </div>`
  show(subjects[i][0],topic.name,`<div id="reviewDialog">
    <div class="revState">${status}</div>
    ${schedule}
    ${unavailable?`<p class="revMissing">Dates marked TBD need more study days. <a href="#setup/${config.plan}">Edit timetable</a></p>`:''}
    ${due?practice:`<p>${message}</p>`}
    <div class="revButtons"><a href="${url(i,j)}">Open lesson ${icon('arrow')}</a>
      ${reviewed?'<button id="undoReview">Undo today’s review</button>':''}</div>
  </div>`)
  if (reviewed) $('#undoReview').onclick = ()=>applyReview(topic,true)
  if (!due) return
  $('#revealReview').onclick = ()=>{
    $('#revealReview').hidden = true
    $('#reviewNotes').hidden = false
    reveal($('#reviewNotes'))
    $('#finishReview').focus({preventScroll:true})
    $('#reviewNotes').scrollIntoView({block:'nearest'})
  }
  $('#finishReview').onclick = ()=>applyReview(topic,false)
}

function applyReview(topic,undo) {
  const changed = recordReview(topic.id,topic.step,undo)
  if (undo || !changed) {
    modal.close()
    $('#reviewPage').dataset.filter = 'due'
    reviewsPage()
    $('#revList [data-topic="'+topic.id+'"]')?.focus()
    return
  }
  reviewsPage()
  const queue = reviewQueue()
  const current = queue.topics.find(t=>t.id===topic.id)
  const date = location.hash.split('/')[1]
  const remaining = activityDate(date) ? queue.due.filter(t=>t.next===Date.parse(date)) : queue.due
  const next = remaining[0]
  const message = current.finished?'All five reviews complete.':current.next===null?
    'Your next review needs another study day.':'Next review on '+fmt(current.next)+'.'
  show('Spaced revision','Review complete',`<div id="reviewDialog">
    <p><b>${current.name}</b> · ${message}</p>
    ${reviewTimeline(current)}
    <button class="primary revWide" id="continueReviews">${next?'Next topic · '+remaining.length+' left':'Back to reviews'} ${icon('arrow')}</button>
    <div class="revButtons"><button id="undoReview">Undo today’s review</button></div>
  </div>`)
  $('#continueReviews').onclick = ()=>{
    if (next) openReview(next.id)
    else {
      modal.close()
      $('#revTabs [aria-pressed=true]')?.focus({preventScroll:true})
    }
  }
  $('#undoReview').onclick = ()=>applyReview(current,true)
  $('#continueReviews').focus({preventScroll:true})
  feedback($('.revTimeline .done:last-of-type b') || $('#dialogTitle'),true)
}

function startDrill(group) {
  const questions = topicDrills.get(group)
  if (!questions) return
  const {i,j} = questions[0]
  const title = note(i,j)[0]
  let score = 0
  function ask(n) {
    if (n===questions.length) {
      const row = topicReport(state.topicAttempts).rows.find(row=>row.id===group)
      show(title,'You scored '+score+' / 3',`<p role="status">${row.right} of ${row.count} correct across all attempts in this topic (${row.accuracy}%).</p>
        <p>${score===3?'Try applying this to a new problem.':'Review the explanation for each missed question before trying again.'}</p>
        <button class="primary" id="seeTopic">See topic analysis ${icon('arrow')}</button>
        <div class="drillLinks">
          ${score<3?'<a href="#mistakes">Mistake notebook</a>':''}
          ${topicPaperLink(row)}
          <a href="${url(i,j)}">Review lesson</a>
        </div>`)
      $('#seeTopic').onclick = ()=>{
        modal.close()
        if (page==='topics') showDrillResult(group)
        else location.hash = '#topics'
      }
      if (score===3) celebrate($('#dialogTitle'))
      return
    }
    const last = n===questions.length-1
    askQuizQuestion(questions[n],title+' · '+(n+1)+' of 3',last?'See results':'Next question',ok=>{
      score += Number(ok)
      ask(n+1)
    },last?group:'')
  }
  ask(0)
}

function topicPaperLink(row) {
  if (!row.papers) return ''
  const href = paperHash('',{subject:String(row.i),topic:row.id},0)
  return `<a href="${href}">Past questions (${row.papers})</a>`
}

function topicGuide() {
  show('Topic analysis','How accuracy works',`<div class="topicGuide">
    <p>Each checked answer in a quiz, topic drill or past paper counts as one attempt, including repeats. Drills appear under Quizzes &amp; drills. A mock counts only answered questions after submission. Skips and notebook retries stay out.</p>
    <p>Accuracy is correct attempts divided by all attempts, rounded to a whole percent. Mock marks and negative marking have no effect here.</p>
    <p>GateGrid waits for <b>three different questions</b> in a topic before rating it. Repeating a question across modes still counts as one distinct question.</p>
    <ul><li><b>Needs practice</b> · Below 60%</li><li><b>Building</b> · 60–79%</li><li><b>On track</b> · 80% or higher</li></ul>
    <p>These bands guide your practice. Filters recalculate results for the selected subject and source.</p>
    <p>From earlier sessions GateGrid uses the latest saved answer per past question and up to 12 saved mock results. Older quiz totals have no question breakdown.</p>
  </div>`)
}

function refreshTopicReport() {
  if ($('#topicLink')) {
    const {rows,attempted,focus,accuracy} = topicReport(state.topicAttempts)
    $('#topicLink small').textContent = !attempted ? 'Try a 3-question drill to see where to focus' :
      accuracy+'% accuracy · '+attempted+(attempted===1?' topic tried':' topics tried')+(focus?' · '+focus+' to practise':'')
    $('#topicLink .miniTopics').innerHTML = rows.filter(row=>row.count).slice(0,10)
      .map(row=>`<i class="level-${row.level}" style="height:${Math.max(row.accuracy,10)}%"></i>`).join('')
  }
  if ($('#topicReport')) renderTopics()
}

function suggestedPractice(row) {
  if (row.level==='fresh') return 'Start with three questions to check your understanding.'
  const score = row.right+' of '+row.count+' correct. '
  if (row.level==='early') return score+'Try more distinct questions before drawing a conclusion.'
  if (row.level==='steady') return score+'Apply the same idea to a different problem.'
  if (row.level==='building') return score+'Practise once more to build consistency.'
  return score+'Review the lesson, then try a short drill.'
}

function topicOverview(report) {
  const {accuracy,count,right,unique,rows} = report
  const next = rows[0]
  const label = !count?'Start here':next.level==='focus'?'Practise next':next.level==='fresh'?'Explore next':'Suggested practice'
  const value = accuracy===null?'—':accuracy+'%'
  const card = $('#topicOverview')
  card.innerHTML = `<div class="topicScore">
      <div class="topicDial">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="44"/>
          <circle cx="50" cy="50" r="44" pathLength="100" stroke-dasharray="${accuracy||0} 100"/>
        </svg>
        <div><strong>${value}</strong>Accuracy</div>
      </div>
      <div class="topicNumbers">
        <b>${count} ${count===1?'attempt':'attempts'}</b>
        <span>${right} correct · ${count-right} incorrect</span>
        <span>${unique} distinct ${unique===1?'question':'questions'}</span>
      </div>
    </div>
    <div class="topicSuggestion">
      <div class="row">${icon('compass')} ${label}</div>
      <h2>${next.name}</h2>
      <p>${suggestedPractice(next)}</p>
      <div class="topicActions">
        <button class="primary" data-drill="${next.id}">3-question drill ${icon('arrow')}</button>
        <a href="${url(next.i,next.j)}">Review lesson</a>
      </div>
    </div>`
  moveElement(card.querySelector('.topicDial circle:last-child'),[{strokeDasharray:'0 100'},{strokeDasharray:(accuracy||0)+' 100'}],500)
}

function topicDetails(row) {
  const pending = Object.keys(state.mistakes || {}).find(id=>{
    const q = mistakeQuestions.get(id)
    return q?.i===row.i && q.j===row.j && !state.mistakes[id].fixed
  })
  const sources = Object.entries(attemptSources).filter(([type])=>row.bySource[type]).map(([type,name])=>{
    const {right,count} = row.bySource[type]
    return `<div><span>${name}</span><b>${right} / ${count} correct</b></div>`
  }).join('')
  return `<div class="topicDetail">
    ${sources?`<div class="topicBreakdown">${sources}</div>`:''}
    <p>${row.count?row.unique+' distinct '+(row.unique===1?'question':'questions')+' · ':''}${suggestedPractice(row)}</p>
    <div class="topicActions">
      <button class="ghost" data-drill="${row.id}">${icon('Practice')} 3-question drill</button>
      ${pending?`<a href="#mistakes/${pending}/review">Review mistake</a>`:''}
      ${topicPaperLink(row)}
      <a href="${url(row.i,row.j)}">Review lesson</a>
    </div>
  </div>`
}

function topicRow(row,open) {
  const score = row.accuracy===null?'—':row.accuracy+'%'
  return `<details class="analysisRow level-${row.level}" data-group="${row.id}" ${open?'open':''}>
    <summary>
      <span class="topicIdentity"><b>${row.name}</b><small>${subjects[row.i][0]}</small></span>
      <span class="topicRating">${topicLabels[row.level]}</span>
      <span class="topicAttemptCount">${row.count} <span>${row.count===1?'attempt':'attempts'}</span></span>
      <span class="topicBar"><i><i style="width:${row.accuracy||0}%"></i></i><b>${score}</b></span>
      ${icon('chevron')}
    </summary>
    ${topicDetails(row)}
  </details>`
}

function renderTopics(reset=false,highlight='',listOnly=false) {
  const root = $('#topicReport')
  const report = topicReport(state.topicAttempts,$('#topicSubject').value,$('#topicSource').value)
  if (reset || !root.dataset.tab) {
    root.dataset.tab = report.attempted?'tried':'all'
    root.dataset.limit = '10'
  }
  const counts = {tried:report.attempted,focus:report.focus,all:report.rows.length}
  for (const button of root.querySelectorAll('[data-view]')) {
    button.setAttribute('aria-pressed',String(root.dataset.tab===button.dataset.view))
    button.querySelector('span').textContent = counts[button.dataset.view]
  }
  if (!listOnly) topicOverview(report)
  const query = $('#topicSearch').value.trim().toLowerCase()
  const rows = report.rows.filter(row=>{
    if (root.dataset.tab==='tried' && !row.count || root.dataset.tab==='focus' && row.level!=='focus') return false
    return (row.name+' '+subjects[row.i][0]).toLowerCase().includes(query)
  })
  const sort = $('#topicSort').value
  if (sort==='accuracy') rows.sort((a,b)=>(a.accuracy??101)-(b.accuracy??101))
  if (sort==='count') rows.sort((a,b)=>b.count-a.count)
  if (sort==='syllabus') rows.sort((a,b)=>a.i-b.i || a.j-b.j)
  const list = $('#topicList')
  const opened = new Set([...list.querySelectorAll('details[open]')].map(el=>el.dataset.group))
  if (highlight) root.dataset.limit = String(Math.max(Number(root.dataset.limit),rows.findIndex(row=>row.id===highlight)+1))
  const limit = Number(root.dataset.limit)
  list.innerHTML = rows.slice(0,limit).map(row=>topicRow(row,highlight?row.id===highlight:opened.has(row.id))).join('')
  $('#topicMore').hidden = rows.length<=limit
  if (rows.length>limit) $('#topicMore').textContent = 'Show more · '+(rows.length-limit)+' left'
  $('#topicEmpty').hidden = !!rows.length
  if (!rows.length) {
    $('#topicEmpty p').textContent = query?'No topic matches your search.':root.dataset.tab==='focus'?
      'No topic in this view is below 60% across three or more different questions.':'No attempts in this view yet.'
  }
  $('#topicAnnounce').textContent = rows.length+' matching topics'
}

function showDrillResult(group) {
  const root = $('#topicReport')
  $('#topicSearch').value = $('#topicSource').value = ''
  renderTopics(true,group)
  const item = root.querySelector('[data-group="'+group+'"]')
  item?.querySelector('summary').focus({preventScroll:true})
  item?.scrollIntoView({block:'center'})
}

function topicsPage() {
  $('#learn').innerHTML = `<section id="topicReport" aria-labelledby="topicTitle">
    <div class="paperTop">
      <a class="row" href="#progress">${icon('back')} My progress</a>
      <button id="topicHelp" aria-haspopup="dialog">${icon('info')} How it works</button>
    </div>
    <div class="topicHeader">
      <h1 id="topicTitle">Topic analysis</h1>
      <div class="topicSelectors">
        <select id="topicSubject" aria-label="Filter by subject">
          <option value="">All subjects</option>
          ${subjects.map(([name],i)=>`<option value="${i}">${name}</option>`).join('')}
        </select>
        <select id="topicSource" aria-label="Filter by source">
          <option value="">All sources</option>
          ${Object.entries(attemptSources).map(([key,label])=>`<option value="${key}">${label}</option>`).join('')}
        </select>
      </div>
    </div>
    <div id="topicOverview"></div>
    <div class="topicControls">
      <div class="topicTabs" role="group" aria-label="Show topics">
        <button data-view="tried">Practised <span></span></button>
        <button data-view="focus">Needs practice <span></span></button>
        <button data-view="all">All <span></span></button>
      </div>
      <div class="topicSelectors">
        <label class="search">${icon('search')}<input type="search" id="topicSearch" maxlength="70" aria-label="Search topics" placeholder="Find a topic"></label>
        <select id="topicSort" aria-label="Sort topics">
          <option value="">Priority</option><option value="accuracy">Lowest accuracy</option>
          <option value="count">Most attempts</option><option value="syllabus">Syllabus order</option>
        </select>
      </div>
    </div>
    <span role="status" id="topicAnnounce"></span>
    <div id="topicList"></div>
    <div id="topicEmpty" hidden><p></p><button class="ghost">Show all topics</button></div>
    <button class="ghost" id="topicMore" hidden></button>
    <p class="topicFoot">Tap a topic for practice and a breakdown of your answers. Ratings start at three different questions. Notebook retries stay separate.</p>
  </section>`
  const root = $('#topicReport')
  $('#topicHelp').onclick = topicGuide
  $('#topicSubject').onchange = $('#topicSource').onchange = ()=>{
    $('#topicSearch').value = ''
    renderTopics(true)
  }
  const changeList = ()=>{
    root.dataset.limit = '10'
    renderTopics(false,'',true)
  }
  $('#topicSearch').oninput = $('#topicSort').onchange = changeList
  $('#topicEmpty button').onclick = ()=>{
    root.dataset.limit = '10'
    $('#topicSearch').value = $('#topicSubject').value = $('#topicSource').value = ''
    root.dataset.tab = 'all'
    renderTopics()
    $('[data-view="all"]').focus()
  }
  $('#topicMore').onclick = ()=>{
    const previous = Number(root.dataset.limit)
    root.dataset.limit = String(previous+10)
    renderTopics(false,'',true)
    $('#topicList').children[previous]?.querySelector('summary').focus()
  }
  root.onclick = event=>{
    const button = event.target.closest('button')
    if (button?.dataset.drill) startDrill(button.dataset.drill)
    if (button?.dataset.view) {
      root.dataset.tab = button.dataset.view
      changeList()
    }
  }
  renderTopics(true)
}

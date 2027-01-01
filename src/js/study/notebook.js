let notebookFilters
function resetNotebook() {
  notebookFilters = {subject:'',source:'',fixed:false,limit:15}
}

function mistakeSummary() {
  const items = Object.values(state.mistakes || {})
  const count = items.filter(item=>item.fixed).length
  return items.length ? (items.length-count)+' to retry · '+count+' corrected' : 'Review wrong answers and try again'
}

function refreshMistakeLinks() {
  const label = mistakeSummary()
  $('#mistakeShortcut small').textContent = label
  if ($('#mistakeLink small')) $('#mistakeLink small').textContent = label
}

function mistakeLink(q) {
  const item = state.mistakes?.[q.id]
  return item ? `<a class="row toNotebook" href="#mistakes/${q.id}/review">${icon(item.fixed?'check':'note')}
    ${item.fixed?'Corrected in notebook':'Saved to notebook'} ${icon('next')}</a>` : ''
}

function mistakeSource(q,item) {
  if (!q.code) return q.id.startsWith('drill-')?'Topic drill · '+note(q.i,q.j)[0]:'Quiz · Q'+q.number
  const source = {mock:'Mock',paper:'Past paper',both:'Paper & mock'}[item.source]
  return source+' · '+q.year+' '+q.set+' · Q'+q.number
}

function matchingMistakes() {
  const {subject,source} = notebookFilters
  return Object.entries(state.mistakes || {}).map(([id,item])=>({q:mistakeQuestions.get(id),item}))
    .filter(({q,item})=>(!subject || String(q.i)===subject) &&
      (!source || source===item.source || item.source==='both' && source!=='quiz'))
    .sort((a,b)=>b.item.time-a.item.time || a.q.number-b.q.number)
}

function notebookPage() {
  if (!notebookFilters) resetNotebook()
  const [,id,mode] = location.hash.split('/')
  const question = mistakeQuestions.get(id)
  if (question && state.mistakes?.[id]) return retryPage(question,mode==='review')
  const entries = Object.keys(state.mistakes || {})
  const available = new Set(entries.map(key=>mistakeQuestions.get(key).i))
  const fixed = entries.filter(key=>state.mistakes[key].fixed).length
  const summary = entries.length ? `You’ve corrected <b>${fixed} of ${entries.length}</b> ${entries.length===1?'question':'questions'}.` :
    'Missed questions from quizzes, past papers and mock exams appear here.'
  $('#learn').innerHTML = `<section class="notebook">
    <div class="paperTop"><a class="row" href="#practice">${icon('back')} Practice</a>
      <a class="row" href="#topics">${icon('chart')} Topic analysis</a></div>
    <div class="bookCover">
      <div>
        <h1>Mistake notebook</h1>
        <p>${summary}</p>
        ${entries.length?`<div class="bookLine" aria-hidden="true"><i style="width:${100*fixed/entries.length}%"></i></div>`:''}
        <a class="row primary" id="retryNext"></a>
      </div>
      <img src="assets/notebook.svg" alt="" width="200" height="156">
    </div>
    <div class="bookControls" ${entries.length?'':'hidden'}>
      <div class="row bookTabs">
        <button id="openMistakes">To retry <span></span></button>
        <button id="fixedMistakes">Corrected <span></span></button>
      </div>
      <div class="row bookFilters">
        <select id="bookSubject" aria-label="Filter by subject"><option value="">All subjects</option>
          ${subjects.map(([name],i)=>available.has(i)?`<option value="${i}">${name}</option>`:'').join('')}
        </select>
        <select id="bookSource" aria-label="Filter by source"><option value="">All sources</option>
          <option value="quiz">Quizzes &amp; drills</option><option value="paper">Past papers</option><option value="mock">Mock exams</option>
        </select>
      </div>
    </div>
    <div id="mistakeList"></div>
    <button id="moreMistakes" class="ghost" hidden></button>
  </section>`
  for (const [selector,key] of [['#bookSubject','subject'],['#bookSource','source']]) {
    const field = $(selector)
    field.value = notebookFilters[key]
    field.onchange = ()=>{
      notebookFilters[key] = field.value
      notebookFilters.limit = 15
      showMistakes()
    }
  }
  for (const [selector,fixed] of [['#openMistakes',false],['#fixedMistakes',true]]) {
    $(selector).onclick = ()=>{
      notebookFilters.fixed = fixed
      notebookFilters.limit = 15
      showMistakes()
    }
  }
  $('#moreMistakes').onclick = ()=>{
    const offset = notebookFilters.limit
    notebookFilters.limit += 15
    showMistakes()
    $('#mistakeList').children[offset]?.querySelector('a').focus()
  }
  showMistakes()
}

function showMistakes() {
  const {fixed,limit,subject,source} = notebookFilters
  const filtered = matchingMistakes()
  const open = filtered.filter(({item})=>!item.fixed)
  const items = fixed ? filtered.filter(({item})=>item.fixed) : open
  const next = $('#retryNext')
  next.href = open.length?'#mistakes/'+open[0].q.id:'#practice'
  next.innerHTML = (open.length?'Retry next':state.mistakes?'Practise more':'Start a quiz')+' '+icon('arrow')
  $('#openMistakes').setAttribute('aria-pressed',String(!fixed))
  $('#fixedMistakes').setAttribute('aria-pressed',String(fixed))
  $('#openMistakes span').textContent = open.length
  $('#fixedMistakes span').textContent = filtered.length-open.length
  $('#moreMistakes').hidden = items.length<=limit
  if (items.length>limit) $('#moreMistakes').textContent = 'Show more · '+(items.length-limit)+' left'
  if (!items.length) {
    const empty = !state.mistakes
    const title = empty?'Ready for your first question?':fixed?'No corrections yet':filtered.length?'All caught up':'No matching questions'
    const message = empty?'Check the explanation or retry from memory. Your original scores stay the same.':
      fixed?'Answer a missed question correctly to move it here.':filtered.length?'You’ve corrected every question in this set.':'Try another subject or source.'
    $('#mistakeList').innerHTML = `<div class="bookEmpty"><h2>${title}</h2><p>${message}</p>
      <div class="row">${subject||source?'<button id="clearBook" class="ghost">Clear filters</button>':''}
      <a href="#papers">Past papers</a><a href="#mocks">Mock exams</a></div></div>`
    if ($('#clearBook')) $('#clearBook').onclick = ()=>{resetNotebook();notebookPage()}
    return
  }
  $('#mistakeList').innerHTML = items.slice(0,limit).map(({q,item})=>{
    const href = '#mistakes/'+q.id
    return `<article class="bookRow">
      <div class="tile">${icon(fixed?'check':subjects[q.i][1])}</div>
      <div class="bookQuestion">
        <div class="bookMeta">${mistakeSource(q,item)}${item.memo?`<span class="row">${icon('note')} Note</span>`:''}</div>
        <h2><a href="${href}/review"></a></h2>
        <small>${subjects[q.i][0]} · ${fixed?'Corrected':item.misses===1?'Missed once':'Missed '+item.misses+' times'}</small>
      </div>
      <div class="row bookActions">
        <a href="${href}/review">Explanation</a>
        <a class="ghost row" href="${href}">${icon('reset')} Retry</a>
      </div>
    </article>`
  }).join('')
  document.querySelectorAll('.bookRow h2 a').forEach((a,i)=>{a.textContent = items[i].q.title})
}

function retryPage(q,review) {
  const item = state.mistakes[q.id]
  const lesson = note(q.i,q.j)[0]
  $('#learn').innerHTML = `<section class="papers paperPractice bookRetry ${q.code?'':'quizRetry'}">
    <div class="paperTop">
      <a href="#mistakes" class="row">${icon('back')} Mistake notebook</a>
      <span>${item.misses===1?'Missed once':'Missed '+item.misses+' times'}</span>
    </div>
    <div class="paperHeading">
      <p>${mistakeSource(q,item)}${q.code?`<span>${q.type}</span>`:''}</p>
      <h1></h1><div>${subjects[q.i][0]} · ${lesson}</div>
    </div>
    <div class="${q.code?'paperDesk':''}">
      ${q.code?paperReading(q,'review this question'):''}
      <div>
        <div id="paperAnswer"></div>
        <a class="paperLesson row" href="${url(q.i,q.j)}">${icon('book')} Review ${lesson} ${icon('arrow')}</a>
      </div>
    </div>
  </section>`
  $('.bookRetry h1').textContent = q.title
  if (q.code) showPaperReader(q)
  if (review) return explainMistake(q)

  const instruction = q.type==='NAT'?'Enter a number':q.type==='MSQ'?'Select all correct options':'Choose one option'
  const options = q.code ? paperChoices(q) : quizOrder().map(index=>`<label class="row">
    <input type="radio" name="response" value="${index}"><span></span></label>`).join('')
  const panel = $('#paperAnswer')
  panel.innerHTML = `<form><h2>${instruction}</h2><p>Retries leave your original score unchanged.</p>
    ${options}<p role="alert"></p><button class="primary">Check answer ${icon('check')}</button>
    <a class="paperSkip" href="#mistakes/${q.id}/review">Show explanation</a></form>`
  const form = panel.querySelector('form')
  bindPaperSign(q,form)
  if (!q.code) form.querySelectorAll('input').forEach(el=>{el.nextElementSibling.textContent=q.options[el.value]})
  form.onsubmit = event=>{
    event.preventDefault()
    const value = mistakeValue(q,new FormData(form).getAll('response').join(''))
    if (!value) {
      form.querySelector('[role=alert]').textContent = q.type==='NAT'?'Enter a decimal or whole number.':'Select an answer first.'
      return
    }
    if (trackMistake(q,value,state.mistakes[q.id].source)) saveStudy()
    explainMistake(q,value)
    const heading = panel.querySelector('h2')
    heading.focus()
    feedback(heading,mistakeCorrect(q,value))
  }
}

function explainMistake(q,attempt='') {
  const item = state.mistakes[q.id]
  const next = matchingMistakes().find(row=>!row.item.fixed && row.q!==q)
  const previous = q.code ? q.type==='NAT'?item.wrong:[...item.wrong].join(', ') : q.options[item.wrong]
  const [low,high] = q.answer?.split(':') || []
  const range = high && low!==high
  const expected = q.code ? paperExpected(q) : q.options[0]
  const difference = mistakeDifference(q,item.wrong)
  const retry = '#mistakes/'+q.id
  const advance = next ? `<a class="row" href="#mistakes/${next.q.id}">Next question ${icon('arrow')}</a>` :
    '<a class="row" href="#mistakes">Back to notebook</a>'
  const result = item.fixed?'Corrected':attempt?'Incorrect':'Answer review'
  const cta = item.fixed?advance:`<a class="row" href="${retry}">${icon('reset')} Try again</a>`
  const panel = $('#paperAnswer')
  panel.innerHTML = `<h2 tabindex="-1" class="row ${item.fixed?'paperRight':attempt?'paperWrong':''}">
      ${icon(item.fixed?'check':'note')} ${result}</h2>
    <dl>
      <div><dt>${attempt && !item.fixed?'Your answer':'Last wrong answer'}</dt><dd id="mistakeWrong"></dd></div>
      <div><dt>${range?'Accepted range':'Correct answer'}</dt><dd id="mistakeExpected"></dd></div>
      ${attempt && item.fixed && q.type==='NAT'?`<div><dt>Your retry</dt><dd>${attempt}</dd></div>`:''}
    </dl>
    ${difference?`<p class="bookDiff">${difference}</p>`:''}
    <div class="bookWhy"><strong>${q.code?'GateGrid study note':'Explanation'}</strong><p></p></div>
    ${q.code?link(q.key,'Official answer key · Q'+q.number):''}
    <div class="bookContinue">${cta}${!item.fixed && next?advance:''}</div>
    <form id="bookMemo">
      <label for="bookTakeaway">My takeaway</label>
      <textarea id="bookTakeaway" rows="2" maxlength="120" placeholder="What will you check next time?"></textarea>
      <div class="row"><span role="status"></span><button class="ghost">Save note</button></div>
    </form>`
  const primary = $('.bookContinue a')
  primary.classList.add('primary')
  if (location.hash===retry && !item.fixed) primary.onclick = event=>{
    event.preventDefault()
    retryPage(q,false)
    $('#paperAnswer input').focus()
  }
  $('#mistakeWrong').textContent = previous
  $('#mistakeExpected').textContent = expected
  $('.bookWhy p').textContent = mistakeExplanation(q)
  const field = $('#bookTakeaway')
  const status = $('#bookMemo [role=status]')
  field.value = item.memo || ''
  field.oninput = ()=>{status.textContent = field.value.length+' / 120'}
  $('#bookMemo').onsubmit = event=>{
    event.preventDefault()
    const entry = state.mistakes[q.id]
    field.value = mistakeNote(field.value)
    if (field.value) entry.memo = field.value
    else delete entry.memo
    saveStudy()
    status.textContent = field.value?'Note saved':'Note cleared'
  }
}

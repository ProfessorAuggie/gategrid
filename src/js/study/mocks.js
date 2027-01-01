let mockTick
let mockSaveFailed = false
const mockLabel = code=>code.replace('-',' · CS')
const mockResultLink = attempt=>'#mocks/result-'+attempt.started

function mockSummary() {
  const active = state.mocks?.active
  const recent = state.mocks?.history[0]
  if (active) return 'Resume '+mockLabel(active.code)+' · Timer running'
  if (recent) return 'Latest score · '+mockMarks(mockScore(recent).thirds)+' / 100'
  return 'Six full-length GATE CSE papers'
}

function saveMock() {
  try {
    saveStudy()
    mockSaveFailed = false
  } catch {
    mockSaveFailed = true
  }
  const sync = $('#studySync')
  if (sync) {
    sync.textContent = mockSyncMessage()
    sync.classList.toggle('mockError',mockSaveFailed)
  }
}

function mockSyncMessage() {
  return mockSaveFailed ? 'Browser save failed. Keep this tab open.' : syncMessage(syncState)
}

function mockSyncNote() {
  return `<p class="mockSync${mockSaveFailed?' mockError':''}" id="studySync">${mockSyncMessage()}</p>`
}

function mockBanner() {
  const banner = $('#resumeMock')
  const active = state.mocks?.active
  banner.hidden = !active || location.hash==='#mocks/run' || location.hash==='#mocks'
  if (active) banner.setAttribute('href','#mocks/run')
  if (!banner.hidden) banner.innerHTML = `${icon('timer')} Resume ${mockLabel(active.code)} mock
    <time data-mock-clock>${mockTime(mockRemaining(active))}</time> ${icon('arrow')}`
}

function finishMock() {
  const result = submitMock(state.mocks)
  if (!result) return
  clearTimeout(mockTick)
  collectMockMistakes(result)
  recordMockAttempts(result)
  saveMock()
  refreshMistakeLinks()
  refreshTopicReport()
  refreshReadiness()
  if (page==='mistakes' && $('#mistakeList')) notebookPage()
  const onExam = location.hash==='#mocks/run'
  if (onExam) {
    if ($('#mockConfirm') || $('#mockJump')) modal.close()
    history.replaceState(null,'',mockResultLink(result))
    if (page==='mocks') route()
  } else {
    const banner = $('#resumeMock')
    banner.hidden = false
    banner.href = mockResultLink(result)
    banner.innerHTML = `Time is up · View ${mockLabel(result.code)} result ${icon('arrow')}`
    if (page==='mocks' && location.hash==='#mocks') mocksPage()
  }
}

// Recompute from the start time on every wake. A sleeping or closed tab never
// extends the deadline. Editing also checks the deadline before touching a save.
function updateMockClock() {
  clearTimeout(mockTick)
  const active = state.mocks?.active
  if (!active || switchingStudent) return
  const left = mockRemaining(active)
  if (!left) return finishMock()
  for (const clock of document.querySelectorAll('[data-mock-clock]')) {
    clock.textContent = mockTime(left)
    clock.classList.toggle('mockUrgent',left<=300000)
  }
  mockTick = setTimeout(updateMockClock,(left-1)%1000+1)
}

function watchMockClock() {
  document.addEventListener('visibilitychange',updateMockClock)
  window.addEventListener('pageshow',updateMockClock)
  window.addEventListener('storage',event=>{
    // Keep a guest's other open tabs from resubmitting an old attempt.
    if (profile || event.key!=='gategrid' || !event.newValue) return
    const snapshot = localRecord('gategrid')
    if (snapshot?.topicAttempts || snapshot?.mistakes) syncGuestPractice(snapshot)
    if (!snapshot?.mocks) return
    const next = readMocks(snapshot.mocks)
    if (!next || JSON.stringify(next)===JSON.stringify(state.mocks)) return
    const resultsChanged = next.history[0]?.started!==state.mocks?.history[0]?.started ||
      next.active?.started!==state.mocks?.active?.started
    state.mocks = next
    if (resultsChanged) refreshReadiness()
    if (snapshot.activity) state.activity = readActivity(snapshot.activity)
    if ($('#mockConfirm') || $('#mockJump')) modal.close()
    if (page==='mocks') mocksPage()
    mockBanner()
    updateMockClock()
  })
  updateMockClock()
}

function mocksPage() {
  const target = location.hash.split('/')[1]
  const active = state.mocks?.active
  if (target==='run' && active) return mockDesk(active)
  const result = state.mocks?.history.find(item=>target==='review-'+item.started || target==='result-'+item.started)
  if (result) {
    if (target.startsWith('review-')) return mockDesk(result,true)
    return showMockResult(result)
  }
  if (target) {
    history.replaceState(null,'','#mocks')
    mockBanner()
  }
  const results = state.mocks?.history || []
  $('#learn').innerHTML = `<section class="mockHub">
    <div class="paperTop"><a class="row" href="#practice">${icon('back')} Practice</a>
      <a class="row" href="#papers">Untimed practice ${icon('arrow')}</a></div>
    <div class="mockHeadline"><h1>Mock exams</h1>
      <a class="row" href="#readiness">${icon('chart')} Exam readiness ${icon('arrow')}</a></div>
    <p>Take a full GATE CSE paper under exam conditions.</p>
    ${active?`<div class="mockResume">
      <div><span class="mockKicker">Exam in progress</span><h2>${mockLabel(active.code)}</h2>
      <p>${Object.keys(active.answers).length} of 65 answered · ${active.flags.length} flagged</p></div>
      <time data-mock-clock>${mockTime(mockRemaining(active))}</time>
      <a href="#mocks/run" class="row primary">Resume exam ${icon('arrow')}</a></div>`:
    `<div class="mockSetup">
      <div class="mockPick">
        <h2>Choose a paper</h2>
        <div id="mockChoices">${[...mockPapers].map(([code,questions],index)=>{
          const q = questions[0]
          const last = results.find(item=>item.code===code)
          return `<label><input type="radio" name="mockPaper" value="${code}" ${index===0?'checked':''}>
            <span><strong>${q.year} <em>${q.set}</em></strong>
            <small>${last?'Last score '+mockMarks(mockScore(last).thirds)+'/100':'Not attempted'}</small></span></label>`
        }).join('')}</div>
        <div id="mockSource"></div>
      </div>
      <div class="mockTicket">
        <div class="mockFace">
          <div><div class="mockKicker">GATE CSE</div><h2 id="mockTitle"></h2></div>
          <div class="mockDial" aria-hidden="true"><i></i><b></b></div>
        </div>
        <div class="mockFacts"><span><b>180</b>minutes</span><span><b>65</b>questions</span><span><b>100</b>marks</span></div>
        <div class="mockRules">
          <h3>Before you start</h3>
          <p>Answers save automatically. The timer keeps running if you leave and submits your answers when time runs out.</p>
          <p>Wrong MCQs lose ⅓ or ⅔ mark. MSQs and numerical answers have no penalty. Only exact MSQ selections earn marks.</p>
          <button class="primary" id="startMock">${icon('play')} Start 3-hour exam</button>
          <a class="row" href="https://gate2027.iitm.ac.in/question_paper_pattern" target="_blank" rel="noopener noreferrer">Official marking rules ${icon('external')}</a>
        </div>
      </div>
    </div>`}
    <div class="mockHistory"><h2>Recent results</h2>
      ${results.length ? results.map(result=>`<a href="${mockResultLink(result)}">
        <b>${mockLabel(result.code)}</b><span>${mockDate(result.finished)}</span>
        <strong>${mockMarks(mockScore(result).thirds)} / 100</strong>${icon('next')}</a>`).join('') :
        '<p>Your last 12 attempts will appear here for review.</p>'}
    </div>${mockSyncNote()}
  </section>`
  if (active) return
  const choice = ()=>$('#mockChoices input:checked').value
  function prepare() {
    const q = mockPapers.get(choice())[0]
    $('#mockTitle').textContent = mockLabel(q.code)
    $('#mockSource').innerHTML = `<div id="paperPrompt">
      <h3>Get the question paper</h3>
      <p>Read the official PDF in another tab or open a saved copy here. Your file stays on this device.</p>
      <div class="row">${link(q.paper,'Open '+q.year+' '+q.set+' PDF')}
        <input id="paperFile" type="file" accept="application/pdf,.pdf" hidden>
        <button class="ghost" id="readPaper">${icon('book')} Open saved PDF</button></div>
      <p role="status" id="paperNotice"></p></div><div hidden id="paperReader"></div>`
    showPaperReader(q,true)
  }
  $('#mockChoices').onchange = prepare
  prepare()
  $('#startMock').onclick = ()=>{
    if (state.mocks?.active || $('#readPaper').disabled) return
    state.mocks ??= {history:[]}
    state.mocks.active = newMock(choice())
    saveMock()
    updateMockClock()
    location.hash = '#mocks/run'
  }
}

function mockDate(time) {
  return new Date(time).toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'})
}

function showMockResult(result) {
  const score = mockScore(result)
  const elapsed = result.finished-result.started
  const label = mockLabel(result.code)
  $('#learn').innerHTML = `<section class="mockHub mockResults">
    <div class="paperTop"><a class="row" href="#mocks">${icon('back')} Mock exams</a><span>${mockDate(result.finished)}</span></div>
    <span class="mockKicker">${elapsed===mockDuration?'Time up · Auto-submitted':'Exam submitted'}</span>
    <h1>${label} result</h1>
    <div class="mockScorecard">
      <div class="mockGrade"><strong>${mockMarks(score.thirds)}</strong><span>/ 100 marks</span></div>
      <dl><div><dt>Correct</dt><dd>${score.correct}</dd></div>
        <div><dt>Incorrect</dt><dd>${score.incorrect}</dd></div>
        <div><dt>Skipped</dt><dd>${score.skipped}</dd></div></dl>
      <div class="mockStack" aria-hidden="true"><i style="flex:${score.correct}"></i><i style="flex:${score.incorrect}"></i><i style="flex:${score.skipped}"></i></div>
    </div>
    <dl class="mockSplit">
      <div><dt>General aptitude</dt><dd>${mockMarks(score.aptitude)} / 15</dd></div>
      <div><dt>CS &amp; mathematics</dt><dd>${mockMarks(score.technical)} / 85</dd></div>
      <div><dt>MCQ deductions</dt><dd>${mockMarks(score.deducted)}</dd></div>
      <div><dt>Time used</dt><dd>${mockTime(elapsed)}</dd></div>
    </dl>
    <div class="row mockActions">
      <a class="primary row" href="#mocks/review-${result.started}">Review answers ${icon('arrow')}</a>
      ${score.incorrect?`<a class="row ghost" href="#mistakes">${icon('note')} Mistake notebook</a>`:''}
      <a href="#readiness/${result.started}" class="row">${icon('timer')} Exam readiness</a>
      <a href="#topics" class="row">${icon('chart')} Topic analysis</a>
      ${link(score.rows[0].q.key,'Official answer key')}
    </div>
    ${mockSyncNote()}
  </section>`
}

function mockPalette(exam,current,score) {
  const count = Object.keys(exam.answers).length
  const legend = score ? [['correct','Correct'],['incorrect','Incorrect'],['skipped','Skipped']] :
    [['answered','Answered'],['seen','Skipped'],['fresh','Not visited']]
  const cells = questions=>questions.map(({number})=>{
    const flagged = exam.flags.includes(number)
    const status = score ? score.rows[number-1].outcome :
      exam.answers[number]?'answered':exam.visited.includes(number)?'seen':'fresh'
    const text = legend.find(([key])=>key===status)[1]
    return `<button data-jump="${number}" class="${status}${flagged?' flagged':''}" ${number===current?'aria-current="step"':''}
      aria-label="Question ${number}, ${text}${flagged?', flagged':''}">${number}</button>`
  }).join('')
  const questions = mockPapers.get(exam.code)
  return `<div class="mockLegend">${legend.map(([key,label])=>`<span><i class="${key}"></i>${label}</span>`).join('')}
    <span><i class="flagged"></i>Flagged (${exam.flags.length})</span></div>
    <h3>General aptitude</h3><div class="mockNumbers">${cells(questions.slice(0,10))}</div>
    <h3>CS &amp; mathematics</h3><div class="mockNumbers">${cells(questions.slice(10))}</div>
    <div class="mockCount">${count} answered · ${65-count} unanswered</div>`
}

function mockConfirmation(exam) {
  if (!mockRemaining(exam)) return updateMockClock()
  const answered = Object.keys(exam.answers).length
  const flagged = exam.flags.filter(number=>exam.answers[number]).length
  show('GATE · '+mockLabel(exam.code),'Submit this exam?',`<div id="mockConfirm">
    <p>Time left · <time data-mock-clock>${mockTime(mockRemaining(exam))}</time></p>
    <p>You’ve answered <b>${answered} of 65</b> questions. ${65-answered} unanswered questions will score zero.</p>
    <p>${exam.flags.length} flagged for review · ${flagged} with saved answers. All saved answers will be graded. You can’t edit them after submission.</p>
    <div class="row"><button class="ghost">Keep working</button><button class="primary" id="gradeMock">Submit exam</button></div></div>`)
  $('#mockConfirm .ghost').onclick = ()=>modal.close()
  $('#gradeMock').onclick = ()=>{
    if (exam===state.mocks?.active) finishMock()
  }
}

function mockDesk(exam,review=false) {
  const questions = mockPapers.get(exam.code)
  const score = review ? mockScore(exam) : null
  let current = review ? 1 : exam.current
  const label = mockLabel(exam.code)
  $('#learn').innerHTML = `<section class="mockExam">
    <div class="mockBar">
      <a class="row" href="${review?mockResultLink(exam):'#mocks'}" aria-label="${review?'Back to result':'Leave exam, timer keeps running'}">
        ${icon('back')}<span>${review?'Result':label}</span></a>
      ${review?`<b>${mockMarks(score.thirds)} / 100</b>`:
        `<div class="row">${icon('timer')} <time data-mock-clock aria-label="Time left">${mockTime(mockRemaining(exam))}</time></div>`}
      <button id="openMockPalette" class="ghost">${icon('Subjects')} <span></span></button>
      ${review?`<a class="row ghost" href="${mockResultLink(exam)}">Done</a>`:'<button class="primary" id="submitMock">Submit</button>'}
    </div>
    <div class="mockLayout">
      <div id="mockQuestion"></div>
      <aside class="mockAside"><h2>Questions</h2><div id="mockPalette"></div></aside>
    </div>
    ${mockSyncNote()}
  </section>`
  function palette() {
    const panel = $('#mockPalette')
    panel.innerHTML = mockPalette(exam,current,score)
    panel.onclick = jump
    $('#openMockPalette span').textContent = current+'/65'
  }
  function apply(action,value=null) {
    if (review || state.mocks?.active!==exam) return false
    if (!editMock(exam,action,value)) {
      updateMockClock()
      return false
    }
    if (action==='answer' && exam.answers[current]) recordActivity('past:'+questions[current-1].id,true)
    saveMock()
    return true
  }
  function visit(number) {
    if (!questions[number-1] || (!review && !apply('visit',number))) return
    current = number
    display()
    window.scrollTo(0,0)
    $('#mockQuestion h1').focus({preventScroll:true})
  }
  function jump(event) {
    const target = event.target.closest('[data-jump]')
    if (!target) return
    if (modal.open) modal.close()
    visit(Number(target.dataset.jump))
  }
  $('#openMockPalette').onclick = ()=>{
    show('GATE · '+label,'Questions',`<div id="mockJump">${mockPalette(exam,current,score)}</div>`)
    $('#mockJump').onclick = jump
  }
  if (!review) $('#submitMock').onclick = ()=>mockConfirmation(exam)

  function display() {
    const q = questions[current-1]
    const flagged = exam.flags.includes(current)
    const section = current<=10?'General aptitude':'CS &amp; mathematics'
    const answer = exam.answers[current]
    const description = q.type==='MCQ'?'Choose one option':q.type==='MSQ'?'Select all correct options':'Enter a numerical answer'
    const penalty = q.type!=='MCQ'?'No penalty':q.marks==='1'?'−⅓ if wrong':'−⅔ if wrong'
    const previous = `<button class="ghost" id="mockPrevious" ${current===1?'disabled':''}>${icon('previous')} Previous</button>`
    const next = `<button class="primary" id="mockNext">${current===65 ? (review?'View result':'Finish exam') : 'Next'} ${icon('next')}</button>`
    $('#mockQuestion').innerHTML = `<div class="mockQHead">
        <div><div class="mockKicker">${section}</div>
          <h1 tabindex="-1">Question ${current} <span>of 65</span></h1></div>
        ${review?(flagged?`<strong>${icon('flag')} Flagged</strong>`:''):
          `<button id="mockFlag" class="ghost" aria-pressed="${flagged}">${icon('flag')} ${flagged?'Flagged':'Flag for review'}</button>`}
      </div>
      <div class="mockMeta">${q.type} · +${q.marks} mark${q.marks==='2'?'s':''} · ${penalty}</div>
      ${paperReading(q,review?'review your answer':'enter your answer below')}
      ${review ? mockReviewAnswer(score.rows[current-1]) :
        `<form class="mockForm" aria-labelledby="mockAnswerLabel">
          <div class="row"><span id="mockAnswerLabel">${description}</span><button id="clearMock" type="button">Clear answer</button></div>
          ${paperChoices(q)}
          <p role="alert" hidden></p>
        </form>`}
      <div class="mockNav">${previous}
        <span id="mockAnswered"></span>${next}
      </div>`
    showPaperReader(q)
    $('#mockPrevious').onclick = ()=>visit(current-1)
    $('#mockNext').onclick = ()=>{
      if (current!==65) return visit(current+1)
      if (review) location.hash = mockResultLink(exam)
      else mockConfirmation(exam)
    }
    const status = ()=>{
      const count = Object.keys(exam.answers).length
      $('#mockAnswered').textContent = count+' / 65 answered'
      palette()
    }
    status()
    if (review) return
    const form = $('.mockForm')
    const numeric = q.type==='NAT'
    const warning = form.querySelector('[role=alert]')
    const flag = $('#mockFlag')
    bindPaperSign(q,form)
    if (numeric) form.elements.response.value = answer || ''
    else for (const input of form.querySelectorAll('input')) input.checked = !!answer?.includes(input.value)
    flag.onclick = ()=>{
      if (!apply('flag')) return
      const marked = exam.flags.includes(current)
      flag.setAttribute('aria-pressed',String(marked))
      flag.innerHTML = icon('flag')+(marked?' Flagged':' Flag for review')
      palette()
    }
    const change = ()=>{
      const value = new FormData(form).getAll('response').join('')
      if (!apply('answer',value)) return
      warning.hidden = !value || !!exam.answers[current]
      warning.textContent = warning.hidden ? '' : 'Enter a valid number. This response is currently unanswered.'
      status()
    }
    form.oninput = change
    form.onsubmit = event=>{
      event.preventDefault()
      if (warning.hidden) $('#mockNext').click()
    }
    $('#clearMock').onclick = ()=>{
      form.reset()
      change()
    }
  }
  display()
}

function mockReviewAnswer({q,answer,outcome,thirds}) {
  const selected = answer ? q.type==='NAT'?answer:[...answer].join(', ') : 'Unanswered'
  const expected = paperExpected(q)
  return `<div class="mockReview">
    <div class="row"><b class="${outcome}">${outcome}</b><strong>${thirds>0?'+':''}${mockMarks(thirds)} ${Math.abs(thirds)===3?'mark':'marks'}</strong></div>
    <dl><div><dt>Your answer</dt><dd>${selected}</dd></div><div><dt>Official answer</dt><dd>${expected}</dd></div></dl>
    <div class="row">${link(q.key,'Answer key · Q'+q.number)}<a class="row" href="${url(q.i,q.j)}">${note(q.i,q.j)[0]} ${icon('arrow')}</a></div>
    ${outcome==='incorrect'?mistakeLink(q):''}
  </div>`
}

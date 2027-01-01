// Use stable paper codes and original question numbers even for filtered practice.
const paperQuestions = paperArchive.papers.flatMap(([year,set,paper,keyFile])=>{
  const code = year+'-'+set
  return paperIndex[code].rows.trim().split('\n').map((row,index)=>{
    const [group,page,top,keyPage,type,marks,answer,...words] = row.split(' ')
    const i = Number(group.slice(0,-1)), j = Number(group.slice(-1))
    const id = code+'-'+(index+1)
    // One question in the archive continues onto the following page.
    const lastPage = Number(page)+(id==='2025-1-11'?1:0)
    return {
      code,year:String(year),set:'CS'+set,number:index+1,id,lastPage,
      i,j,group,type,marks,answer,title:words.join(' '),page:Number(page),top:Number(top),
      paper:paperArchive.root+paper+'#page='+page,
      key:paperArchive.root+keyFile+'#page='+keyPage
    }
  })
})

function paperAnswer(q,value) {
  if (typeof value!=='string' || value.length>20) return ''
  if (q.type==='NAT') {
    const number = value.trim().replace('−','-').replace(',','.')
    return /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(number) ? number : ''
  }
  if (!/^[A-D]{1,4}$/.test(value) || (q.type==='MCQ' && value.length!==1)) return ''
  return [...new Set(value)].sort().join('')
}

// Compare signed decimals exactly, including both endpoints of an official range.
function paperDecimal(number) {
  const [whole,fraction=''] = number.split('.')
  return BigInt(whole+fraction.padEnd(20,'0'))
}

function paperCorrect(q,value) {
  const result = paperAnswer(q,value)
  if (!result) return false
  if (q.type!=='NAT') return result===q.answer
  const [low,high] = q.answer.split(':').map(paperDecimal)
  const actual = paperDecimal(result)
  return actual>=low && actual<=high
}

function paperExpected(q) {
  if (q.type!=='NAT') return [...q.answer].join(', ')
  const [low,high] = q.answer.split(':')
  return low===high ? low : low+' to '+high
}

function readPaperAnswers(data) {
  if (!data || typeof data!=='object' || Array.isArray(data)) return
  const answers = {}
  for (const q of paperQuestions) {
    const value = paperAnswer(q,data[q.id])
    if (value) answers[q.id] = value
  }
  if (Object.keys(answers).length) return answers
}

function paperStatus(q) {
  const value = state.pastAnswers?.[q.id]
  return !value ? 'New' : paperCorrect(q,value) ? 'Correct' : 'Retry'
}

function paperStats(list) {
  const attempted = list.filter(q=>state.pastAnswers?.[q.id])
  const correct = attempted.filter(q=>paperStatus(q)==='Correct').length
  return {done:attempted.length,correct,accuracy:attempted.length ? Math.round(100*correct/attempted.length)+'%' : '—'}
}

function matchingQuestions(filters,keep='') {
  const words = (filters.search || '').toLowerCase().trim().split(/\s+/)
  return paperQuestions.filter(q=>{
    if (q.id===keep) return true
    if ((filters.year && filters.year!==q.year) || (filters.set && filters.set!==q.set) ||
        (filters.subject && filters.subject!==String(q.i)) || (filters.topic && filters.topic!==q.group) ||
        (filters.status && filters.status!==paperStatus(q))) return false
    const text = [subjects[q.i][0],note(q.i,q.j)[0],q.title,q.type,'Q'+q.number,q.year,q.set].join(' ').toLowerCase()
    return words.every(word=>text.includes(word))
  })
}

function showPaperShortcut() {
  const {done,correct} = paperStats(paperQuestions)
  $('#paperShortcut').innerHTML = `<div class="tile">${icon('layers')}</div><div><b>Previous-year questions</b>
    <small>${done ? done+' attempted · '+correct+' correct' : paperQuestions.length+' questions · GATE CSE 2024–2026'}</small></div>
    <span class="row">${done?'Continue':'Practise'} ${icon('arrow')}</span>`
}

function paperSources() {
  const {root:base,papers,index,label:caption} = paperArchive
  show('GATE CSE','Official papers and keys',`<p>Download a question paper, then choose <strong>Open saved PDF</strong> while practising to read it inside GateGrid.</p>
    ${papers.map(([year,set,paper,answers])=>`<div class="paperSource"><strong>${year} · CS${set}</strong>
      ${link(base+paper,'Paper')} ${link(base+answers,'Key')}</div>`).join('')}
    <div class="link">${link(index,caption)}</div>`)
}

const paperPageSize = 12
function paperHash(id,filters,offset) {
  const query = new URLSearchParams()
  for (const name of ['year','set','subject','topic','status','search']) {
    if (filters[name]) query.set(name,filters[name])
  }
  if (offset) query.set('from',String(offset))
  const suffix = query.toString()
  return '#papers'+(id || suffix ? '/'+(id || 'list') : '')+(suffix?'?'+suffix:'')
}

function papersPage() {
  const [route,query] = location.hash.split('?')
  const q = paperQuestions.find(item=>item.id===route.split('/')[1])
  const params = new URLSearchParams(query)
  const filters = Object.fromEntries(params)
  const from = Number(params.get('from'))
  const offset = Number.isSafeInteger(from) && from>0 && from<paperQuestions.length ? from : 0
  if (q) return paperPractice(q,filters,offset)
  paperLibrary(filters,offset)
}

function paperLibrary(filters,offset) {
  const {done,correct,accuracy} = paperStats(paperQuestions)
  const select = (id,title,choices)=>`<select aria-label="${title}" id="papers-${id}" name="${id}">
    <option value="">${title}</option>${choices.map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}</select>`
  const years = [...new Set(paperQuestions.map(q=>q.year))]
  $('#learn').innerHTML = `<section class="papers">
    <div class="paperTop"><a class="row" href="#practice">${icon('back')} Practice</a>
      <button onclick="paperSources()">${icon('download')} Papers &amp; keys</button></div>
    <div class="paperCover">
      <div><h1>Past papers</h1><p>${paperQuestions.length} questions from ${paperArchive.papers.length} GATE CSE papers · 2024–2026</p></div>
      <div class="paperTotals">
        <div><b>${done}</b>Attempted</div><div><b>${correct}</b>Correct</div><div><b>${accuracy}</b>Accuracy</div>
      </div>
      <div class="examArt" aria-hidden="true">
        <div><b>GATE <em>CS</em></b>${[1,3,0,2].map((answer,i)=>`<div>0${i+1}${[0,1,2,3].map(n=>`<i class="${n===answer?'filled':''}"></i>`).join('')}</div>`).join('')}</div>
        ${icon('check')}
      </div>
    </div>
    <form class="paperFilters" role="search">
      <label>${icon('search')}<input type="search" name="search" aria-label="Search questions" maxlength="80" placeholder="Search questions"></label>
      ${select('year','All years',years.map(year=>[year,year]))}
      ${select('set','Both papers',[['CS1','CS1'],['CS2','CS2']])}
      ${select('subject','All subjects',subjects.map(([name],i)=>[i,name]))}
      ${select('topic','All topics',[])}
      ${select('status','All results',[['New','Unanswered'],['Retry','Incorrect'],['Correct','Correct']])}
    </form>
    <div id="paperResults"></div>
  </section>`
  const form = $('.paperFilters')
  const topic = $('#papers-topic')
  function topics() {
    const subject = $('#papers-subject').value
    const groups = new Map()
    for (const q of paperQuestions) {
      if (!subject || String(q.i)===subject) groups.set(q.group,note(q.i,q.j)[0])
    }
    topic.replaceChildren(new Option('All topics',''),...[...groups].sort((a,b)=>a[1].localeCompare(b[1]))
      .map(([id,title])=>new Option(title,id)))
  }
  form.elements.search.value = (filters.search || '').slice(0,80)
  for (const input of form.querySelectorAll('select')) {
    if (input===topic) topics()
    input.value = filters[input.name] || ''
    if (input.selectedIndex<0) input.selectedIndex = 0
  }
  const refresh = start=>{
    const values = Object.fromEntries(new FormData(form))
    const list = matchingQuestions(values)
    const first = start<list.length ? start : 0
    const end = Math.min(first+paperPageSize,list.length)
    const next = list.find(q=>paperStatus(q)==='New') || list.find(q=>paperStatus(q)==='Retry') || list[0]
    const href = item=>paperHash(item.id,values,first)
    const filtered = Object.values(values).some(Boolean)
    history.replaceState(null,'',paperHash('',values,first))
    $('#paperResults').innerHTML = `<div class="paperListHead">
      <div><h2 aria-live="polite">${list.length} question${list.length===1?'':'s'}</h2>
        ${filtered?'<button id="clearPapers">Clear filters</button>':''}</div>
      ${next?`<a class="primary row" href="${href(next)}">${paperStatus(next)==='New'?'Start practice':'Review answers'} ${icon('arrow')}</a>`:''}
      </div>
      ${list.length?`<div class="paperRows">${list.slice(first,end).map(item=>{
        const status = paperStatus(item)
        return `<a class="paperRow" href="${href(item)}">
          <span class="paperNumber">${item.year} · ${item.set}<b>Q${item.number}</b></span>
          <span class="paperName"><strong>${item.title}</strong><span>${subjects[item.i][0]} · ${note(item.i,item.j)[0]}</span></span>
          <span class="paperType">${item.type} · ${item.marks} mark${item.marks==='2'?'s':''}</span>
          <span class="paperResult ${status}">${status==='New'?'Unanswered':status}</span>${icon('next')}</a>`
      }).join('')}</div>
      <div class="paperPages"><button class="ghost" id="paperPrev" ${!first?'disabled':''}>${icon('previous')} Previous</button>
        <span>${first+1}–${end} of ${list.length}</span><button class="ghost" id="paperNext" ${end===list.length?'disabled':''}>Next ${icon('next')}</button></div>`
        :'<p class="paperEmpty">No matching questions. Try another year or clear the filters.</p>'}`
    if (filtered) $('#clearPapers').onclick = ()=>{ form.reset(); topics(); refresh(0); form.elements.search.focus() }
    const turn = index=>{
      refresh(index)
      $('#paperResults').scrollIntoView()
      $('.paperRow').focus({preventScroll:true})
    }
    if (list.length) {
      $('#paperPrev').onclick = ()=>turn(Math.max(0,first-paperPageSize))
      $('#paperNext').onclick = ()=>turn(end)
    }
  }
  form.onsubmit = e=>e.preventDefault()
  form.oninput = e=>{
    if (e.target.name==='subject') topics()
    refresh(0)
  }
  refresh(offset)
}

function paperReading(q,action='check your answer') {
  return `<div class="paperRead">
        <div id="paperReader" hidden></div>
        <div id="paperPrompt">
          <div class="pageStamp" aria-hidden="true">Q${q.number}</div>
          <h2>Read question ${q.number}</h2>
          <p>Open ${q.page===q.lastPage?'page '+q.page:'pages '+q.page+'–'+q.lastPage} of the ${q.year} ${q.set} paper, then return here to ${action}.</p>
          <a class="primary row" href="${q.paper}" rel="noopener noreferrer" target="_blank">Open official PDF ${icon('external')}</a>
          <div class="paperLocal">
            <input id="paperFile" type="file" accept="application/pdf,.pdf" hidden>
            <button id="readPaper">${icon('book')} Open saved PDF</button>
            <p>Read a downloaded copy here. It stays on your device.</p>
            <p id="paperNotice" role="status"></p>
          </div>
        </div>
      </div>`
}

function paperChoices(q) {
  return q.type==='NAT' ? `<div class="paperNumeric">
    <button type="button" id="paperSign" aria-label="Change sign">±</button>
    <input aria-label="Numerical answer" inputmode="decimal" autocomplete="off" name="response" maxlength="20" placeholder="Enter a number" required></div>`
    : `<div class="paperOptions">${[...'ABCD'].map(letter=>`<label>
      <input type="${q.type==='MCQ'?'radio':'checkbox'}" name="response" value="${letter}"><span>${letter}</span>
      </label>`).join('')}</div>`
}

function bindPaperSign(q,form) {
  if (q.type==='NAT') $('#paperSign').onclick = ()=>{
    const field = form.elements.response
    field.value = field.value.startsWith('-') ? field.value.slice(1) : '-'+field.value.replace(/^\+/,'')
    field.dispatchEvent(new Event('input',{bubbles:true}))
    field.focus()
  }
}

function paperPractice(q,filters,offset) {
  const list = matchingQuestions(filters,q.id)
  const position = list.indexOf(q)
  const home = paperHash('',filters,offset)
  const href = item=>item ? paperHash(item.id,filters,offset) : home
  const previous = list[position-1], next = list[position+1]
  const title = q.year+' · '+q.set+' · Q'+q.number
  const lesson = note(q.i,q.j)[0]
  $('#learn').innerHTML = `<section class="papers paperPractice">
    <div class="paperTop">
      <a class="row" href="${home}">${icon('back')} Questions</a>
      <div class="row">
        ${previous?`<a class="tool row" aria-label="Previous question" href="${href(previous)}">${icon('previous')}</a>`:''}
        ${position+1} of ${list.length}
        ${next?`<a class="tool row" aria-label="Next question" href="${href(next)}">${icon('next')}</a>`:''}
      </div>
    </div>
    <div class="paperHeading">
      <p>GATE ${title} <span>${q.type} · ${q.marks} mark${q.marks==='2'?'s':''}</span></p>
      <h1>${q.title}</h1><div>${subjects[q.i][0]} · ${lesson}</div>
    </div>
    <div class="paperDesk">
      ${paperReading(q)}
      <div>
        <div id="paperAnswer"></div>
        <a class="paperLesson row" href="${url(q.i,q.j)}">${icon('book')} Review ${lesson} ${icon('arrow')}</a>
      </div>
    </div>
  </section>`
  showPaperReader(q)
  const panel = $('#paperAnswer')
  const advance = `<a class="row primary" href="${href(next)}">${next?'Next question':'Back to results'} ${icon('arrow')}</a>`
  const choices = paperChoices(q)
  function ask() {
    panel.innerHTML = `<form><h2>Your answer</h2><p>${q.type==='MCQ'?'Choose one option.':q.type==='MSQ'?'Select all correct options.':'Use the precision requested in the paper.'}</p>
      ${choices}<p role="alert"></p>
      <button type="submit" class="primary">Check answer ${icon('check')}</button>
      <a class="paperSkip" href="${href(next)}">${next?'Skip question':'Back to questions'}</a></form>`
    const form = panel.querySelector('form')
    bindPaperSign(q,form)
    form.onsubmit = e=>{
      e.preventDefault()
      const value = paperAnswer(q,new FormData(form).getAll('response').join(''))
      if (!value) {
        form.querySelector('[role=alert]').textContent = q.type==='NAT'?'Enter a decimal or whole number.':'Select an answer first.'
        return
      }
      state.pastAnswers ??= {}
      state.pastAnswers[q.id] = value
      trackMistake(q,value,'paper')
      recordAttempt(q,'paper',paperCorrect(q,value))
      recordActivity('past:'+q.id,true)
      saveStudy()
      result(value)
      const heading = panel.querySelector('h2')
      heading.focus({preventScroll:true})
      feedback(heading,paperCorrect(q,value))
    }
  }
  function result(value) {
    const ok = paperCorrect(q,value)
    const [low,high] = q.answer.split(':')
    const expected = paperExpected(q)
    panel.innerHTML = `<h2 tabindex="-1" class="row ${ok?'paperRight':'paperWrong'}">${icon(ok?'check':'reset')} ${ok?'Correct':'Incorrect'}</h2>
      <dl><div><dt>Your answer</dt><dd>${q.type==='NAT'?value:[...value].join(', ')}</dd></div>
      <div><dt>${high && high!==low?'Accepted range':'Correct answer'}</dt><dd>${expected}</dd></div></dl>
      ${link(q.key,'Official key · Q'+q.number)}
      ${advance}<button class="paperSkip" id="retryPaper">Try again</button>${mistakeLink(q)}`
    $('#retryPaper').onclick = ()=>{
      ask()
      panel.querySelector('input').focus()
    }
  }
  const saved = state.pastAnswers?.[q.id]
  if (saved) result(saved)
  else ask()
}

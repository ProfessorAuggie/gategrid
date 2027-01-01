// Official marking rules: https://gate2027.iitm.ac.in/question_paper_pattern
const mockDuration = 180 * 60 * 1000
const mockHistoryLimit = 12
const mockPapers = new Map(paperArchive.papers.map(([year,set])=>{
  const code = year+'-'+set
  return [code,paperQuestions.filter(q=>q.code===code)]
}))

function mockTime(ms) {
  const seconds = Math.ceil(Math.max(0,ms)/1000)
  return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60]
    .map(n=>String(n).padStart(2,'0')).join(':')
}

function mockRemaining(attempt,now=Date.now()) {
  return Math.max(0, Math.min(mockDuration,attempt.started+mockDuration-now))
}

function newMock(code,now=Date.now()) {
  if (!mockPapers.has(code)) return
  return {code,started:now,current:1,visited:[1],flags:[],answers:{}}
}

// Only store responses and navigation. Deadlines and marks always come from
// the fixed duration and the verified key, including after an account import.
function readMockAttempt(raw,finished,now) {
  const questions = mockPapers.get(raw?.code)
  if (!questions || !Number.isSafeInteger(raw.started) || raw.started<1 || raw.started>now ||
      !raw.answers || typeof raw.answers!=='object' || Array.isArray(raw.answers)) return
  const attempt = newMock(raw.code,raw.started)
  const valid = number=>Number.isInteger(number) && number>=1 && number<=questions.length
  const numbers = list=>Array.isArray(list) ? [...new Set(list.filter(valid))] : []
  attempt.flags = numbers(raw.flags)
  for (const q of questions) {
    const value = paperAnswer(q,raw.answers[q.number])
    if (value) attempt.answers[q.number] = value
  }
  if (finished) {
    if (!Number.isSafeInteger(raw.finished) || raw.finished<raw.started ||
        raw.finished>Math.min(now,raw.started+mockDuration)) return
    return {code:attempt.code,started:attempt.started,finished:raw.finished,answers:attempt.answers,flags:attempt.flags}
  }
  if (raw.finished!=null) return
  if (valid(raw.current)) attempt.current = raw.current
  attempt.visited = [...new Set([1,attempt.current,...numbers(raw.visited),...attempt.flags,
    ...Object.keys(attempt.answers).map(Number)])]
  return attempt
}

function readMocks(raw,now=Date.now()) {
  if (!raw || typeof raw!=='object') return
  const history = []
  if (Array.isArray(raw.history)) {
    for (const item of raw.history.slice(0,mockHistoryLimit)) {
      const result = readMockAttempt(item,true,now)
      if (result && !history.some(saved=>saved.started===result.started)) history.push(result)
    }
    history.sort((a,b)=>b.started-a.started)
  }
  const active = readMockAttempt(raw.active,false,now)
  if (active && !history.some(saved=>saved.started===active.started)) return {active,history}
  if (history.length) return {history}
}

function editMock(attempt,action,value,now=Date.now()) {
  if (!attempt || attempt.finished || !mockRemaining(attempt,now)) return false
  const questions = mockPapers.get(attempt.code)
  const number = attempt.current
  if (action==='visit') {
    if (!Number.isInteger(value) || !questions[value-1]) return false
    attempt.current = value
    if (!attempt.visited.includes(value)) attempt.visited.push(value)
  } else if (action==='flag') {
    if (attempt.flags.includes(number)) attempt.flags = attempt.flags.filter(n=>n!==number)
    else attempt.flags.push(number)
  } else if (action==='answer') {
    const answer = paperAnswer(questions[number-1],value)
    if (answer) attempt.answers[number] = answer
    else delete attempt.answers[number]
  } else return false
  return true
}

function submitMock(mocks,now=Date.now()) {
  if (!mocks?.active) return
  const {code,started,flags,answers} = mocks.active
  const finished = Math.max(started,Math.min(started+mockDuration,now))
  const result = {code,started,finished,flags:flags.slice(),answers:{...answers}}
  delete mocks.active
  mocks.history = [result,...mocks.history].slice(0,mockHistoryLimit)
  return result
}

// Work in integer thirds so the total only rounds once, at display time.
function mockMarks(thirds) {
  return thirds%3 ? (thirds/3).toFixed(2) : String(thirds/3)
}

function mockScore(result) {
  const rows = mockPapers.get(result.code).map(q=>{
    const answer = result.answers[q.number]
    const outcome = !answer ? 'skipped' : paperCorrect(q,answer) ? 'correct' : 'incorrect'
    const thirds = outcome==='correct' ? Number(q.marks)*3 :
      outcome==='incorrect' && q.type==='MCQ' ? -Number(q.marks) : 0
    return {q,answer,outcome,thirds}
  })
  const sum = entries=>entries.reduce((total,row)=>total+row.thirds,0)
  const correct = rows.filter(row=>row.outcome==='correct').length
  const incorrect = rows.filter(row=>row.outcome==='incorrect').length
  return {rows,correct,incorrect,skipped:rows.length-correct-incorrect,
    thirds:sum(rows),deducted:Math.abs(sum(rows.filter(row=>row.thirds<0))),
    aptitude:sum(rows.slice(0,10)),technical:sum(rows.slice(10))}
}

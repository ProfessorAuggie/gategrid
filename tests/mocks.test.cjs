const test = require('node:test')
const assert = require('node:assert/strict')
const {loadScripts} = require('./helpers.cjs')

const start = Date.parse('2020-12-21T22:37:00Z')
const length = 180*60*1000
const code = '2026-1'
const plain = value=>JSON.parse(JSON.stringify(value))
function setup() {
  const state = {}
  const api = loadScripts(['content/exam','content/papers','content/subjects','content/syllabus',
    'study/papers','study/mock-exam','study/mocks','study/activity','progress'],
  'newMock,editMock,readMocks,mockPapers,mockScore,mockMarks,mockRemaining,mockTime,submitMock,readStudy,readProgress,readGuestStudy,mockPalette',
  {state,key:(i,j,k)=>['item',i,j,k].join('-'),localStorage:{getItem:()=>JSON.stringify(state)}})
  return {...api,state}
}

test('all six complete papers score 100 with a 15 / 85 split, including single-option MSQs',()=>{
  const {mockPapers,newMock,mockScore,submitMock} = setup()
  assert.equal(mockPapers.size,6)
  for (const [paper,questions] of mockPapers) {
    const active = newMock(paper,start)
    for (const q of questions) active.answers[q.number] = q.answer.split(':')[0]
    const score = mockScore(submitMock({active,history:[]},start+length))
    assert.equal(score.correct,65)
    assert.equal(score.thirds,300)
    assert.equal(score.aptitude,45)
    assert.equal(score.technical,255)
    assert.equal(score.deducted,0)
  }
})

test('integer thirds penalize only incorrect MCQs and leave negative totals intact',()=>{
  const {mockMarks,mockScore,newMock} = setup()
  const exam = newMock(code,start)
  assert.equal(mockScore(exam).skipped,65)
  exam.answers[1] = 'A'
  assert.equal(mockMarks(mockScore(exam).thirds),'-0.33')
  exam.answers[6] = 'A'
  exam.answers[19] = 'AC' // Incomplete MSQ
  exam.answers[58] = '4.23' // Outside the accepted numerical range
  const score = mockScore(exam)
  assert.equal(score.incorrect,4)
  assert.equal(score.skipped,61)
  assert.equal(score.thirds,-3)
  assert.equal(score.deducted,3)
  assert.equal(mockMarks(score.thirds),'-1')
  exam.answers[19] = 'DCA'
  exam.answers[58] = '4.26'
  assert.equal(mockMarks(mockScore(exam).thirds),'2')
})

test('manual submit grades saved flags, keeps unanswered flags blank and creates a single immutable snapshot',()=>{
  const {newMock,editMock,submitMock,mockScore} = setup()
  const active = newMock(code,start)
  const exams = {active,history:[]}
  editMock(active,'flag',null,start)
  editMock(active,'answer','B',start)
  editMock(active,'visit',2,start)
  editMock(active,'flag',null,start)
  editMock(active,'answer','C',start)
  editMock(active,'answer','',start)
  const result = submitMock(exams,start+92000)
  assert.equal(exams.active,undefined)
  assert.equal(result.finished,start+92000)
  assert.equal(submitMock(exams,start+93000),undefined)
  assert.equal(exams.history.length,1)
  assert.deepEqual(plain(result.flags),[1,2])
  active.answers[1]='A'
  assert.equal(mockScore(result).thirds,3)
  assert.equal(mockScore(result).skipped,64)
  assert.equal(editMock(result,'answer','C',start+94000),false)
  assert.deepEqual(plain(newMock(code,start+95000).answers),{})
})

test('the deadline survives a reload across midnight and rejects every late edit before auto-grading',()=>{
  const {newMock,editMock,readMocks,mockRemaining,mockTime,submitMock} = setup()
  const active = newMock(code,start)
  assert.equal(mockTime(mockRemaining(active,start)),'03:00:00')
  assert.equal(mockTime(mockRemaining(active,start+length-1)),'00:00:01')
  assert.equal(mockTime(mockRemaining(active,start+length)),'00:00:00')
  assert.ok(editMock(active,'answer','B',start+length-1))
  const exams = readMocks({active,history:[]},start+2*length)
  assert.equal(mockRemaining(exams.active,start+2*length),0)
  for (const [action,value] of [['answer','C'],['visit',12],['flag',null]]) {
    assert.equal(editMock(exams.active,action,value,start+length),false)
  }
  const result = submitMock(exams,start+2*length)
  assert.equal(result.finished,start+length)
  assert.deepEqual(plain(result.answers),{1:'B'})
})

test('guest and signed-in saves restore position, choices, flags and visits without changing untimed answers',()=>{
  const {state,newMock,editMock,readGuestStudy,readProgress,mockPalette} = setup()
  const active = newMock(code,start)
  state.mocks = {active,history:[]}
  state.pastAnswers = {'2026-1-1':'D'}
  editMock(active,'answer','B',start)
  editMock(active,'visit',19,start)
  editMock(active,'answer','CD',start)
  editMock(active,'flag',null,start)
  editMock(active,'visit',32,start)
  editMock(active,'answer','0',start)
  for (const study of [readGuestStudy(),readProgress({schema:1,study:state,saved:{},active:null}).study]) {
    const restored = study.mocks.active
    assert.equal(restored.current,32)
    assert.deepEqual(plain(restored.answers),{1:'B',19:'CD',32:'0'})
    assert.deepEqual(plain(restored.flags),[19])
    assert.deepEqual([...restored.visited].sort((a,b)=>a-b),[1,19,32])
    assert.equal(study.pastAnswers['2026-1-1'],'D')
    const html = mockPalette(restored,32,null)
    assert.equal(html.match(/data-jump=/g).length,65)
    assert.doesNotMatch(html,/\b(incorrect|correct)\b/i)
    assert.match(html,/Question 19, Answered, flagged/)
  }
})

test('import discards unknown exams, out-of-range positions, injected answers and claimed scores',()=>{
  const {readMocks,mockScore,editMock} = setup()
  const active = {code,started:start,current:99,visited:[3,4,66,'bad'],flags:[2,2,75],
    answers:{1:'C',6:'<b>',19:'AA',58:'12x',66:'A'},deadline:start+10*length,score:100}
  const {active:saved} = readMocks({active},start+1)
  assert.deepEqual(plain(saved.answers),{1:'C',19:'A'})
  assert.equal(saved.current,1)
  assert.deepEqual(plain(saved.flags),[2])
  assert.equal(saved.deadline,undefined)
  assert.equal(mockScore(saved).thirds,-1)
  assert.equal(editMock(saved,'visit',66,start),false)
  for (const invalid of [null,{...active,code:'unknown'},{...active,started:start+1000},
    {...active,started:'now'},{...active,finished:start+1},{...active,answers:[]}]) {
    assert.equal(readMocks({active:invalid},start+2),undefined)
  }
  assert.equal(readMocks({history:[{...active,finished:start+length+1}]},start+2*length),undefined)
})

test('recent results are bounded, deduplicated and cannot reopen a submitted exam',()=>{
  const {newMock,readMocks,submitMock} = setup()
  const exams = {history:[]}
  for (let i=0;i<16;i++) {
    exams.active = newMock(code,start+i*1000)
    submitMock(exams,start+i*1000+500)
  }
  const latest = exams.history[0]
  assert.equal(exams.history.length,12)
  assert.equal(latest.started,start+15000)
  const restored = readMocks({active:newMock(code,latest.started),history:[latest,latest]},start+20000)
  assert.equal(restored.history.length,1)
  assert.equal(restored.active,undefined)
})

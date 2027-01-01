const test = require('node:test')
const assert = require('node:assert/strict')
const {loadScripts} = require('./helpers.cjs')

const plain = value=>JSON.parse(JSON.stringify(value))
function setup() {
  const state = {}
  const api = loadScripts(['content/exam','content/papers','content/paper-guidance','content/subjects','content/syllabus','content/recall','content/drills',
    'study/papers','study/mock-exam','study/mistakes','study/notebook','progress'],
  'outline,quizOrder,quizQuestions,mistakeQuestions,mistakeExplanation,paperGuidance,mistakeDifference,trackMistake,collectMockMistakes,importMistakes,readMistakes,readGuestStudy,readProgress,mistakeSummary,resetNotebook,matchingMistakes,filters:()=>notebookFilters,newMock,submitMock,mockScore,saveStudy',
  {state,localStorage:{getItem:()=>JSON.stringify(state)},switchingStudent:false,key:(i,j,k)=>[i,j,k].join('-')})
  return {...api,state,get:id=>api.mistakeQuestions.get(id)}
}

test('all 561 items have stable IDs, explanations and a lesson for further study',()=>{
  const {mistakeQuestions,quizQuestions,mistakeExplanation,paperGuidance,outline,quizOrder,get} = setup()
  assert.equal(mistakeQuestions.size,561)
  assert.equal(quizQuestions.flat().length,33)
  for (const list of Object.values(paperGuidance)) assert.equal(list.length,65)
  for (const [id,q] of mistakeQuestions) {
    assert.equal(id,q.id)
    assert.ok(outline[q.i][q.j])
    assert.ok(mistakeExplanation(q)?.trim(),id)
    if (!q.code) {
      assert.equal(new Set(q.options).size,3)
      assert.deepEqual(plain(quizOrder().sort()),[0,1,2])
    }
  }
  assert.equal(get('2025-1-57').group,'93')
  assert.match(mistakeExplanation(get('2026-1-58')),/4\.25/)
  assert.match(mistakeExplanation(get('2026-1-19')),/HTTP/)
})

test('wrong quiz choices survive shuffling and reload, a later miss reopens the saved question',()=>{
  const {get,state,trackMistake,readGuestStudy,readProgress} = setup()
  const q = get('quiz-0-0')
  assert.equal(trackMistake(q,'0','quiz'),false)
  assert.equal(state.mistakes,undefined)
  assert.equal(trackMistake(q,'2','quiz',1),true)
  state.mistakes[q.id].memo = 'Edges = vertices − 1'
  assert.equal(trackMistake(q,'0','quiz',2),true)
  assert.equal(trackMistake(q,'0','quiz',3),false)
  assert.equal(state.mistakes[q.id].fixed,true)
  assert.equal(state.mistakes[q.id].time,2)
  assert.equal(trackMistake(q,'1','quiz',4),true)
  const saved = {wrong:'1',source:'quiz',misses:2,fixed:false,time:4,memo:'Edges = vertices − 1'}
  assert.deepEqual(plain(readGuestStudy().mistakes[q.id]),saved)
  assert.deepEqual(plain(readProgress({schema:1,active:null,study:state,saved:{}}).study.mistakes[q.id]),saved)
  assert.equal(state.score0,undefined)
})

test('only submitted mock answers count, blank answers and a running exam produce no entry',()=>{
  const {state,newMock,submitMock,importMistakes,collectMockMistakes,get,trackMistake,mockScore} = setup()
  const active = newMock('2026-1',123)
  active.answers = {1:'D',2:'C',19:'AB',58:'4.27'}
  state.mocks = {active,history:[]}
  state.score0 = '2 / 3'
  state.pastAnswers = {}
  importMistakes()
  assert.equal(state.mistakes,undefined)
  const result = submitMock(state.mocks,500)
  const score = mockScore(result).thirds
  const original = JSON.stringify(state)
  collectMockMistakes(result)
  assert.deepEqual(Object.keys(state.mistakes),['2026-1-1','2026-1-19','2026-1-58'])
  for (const [n,answer] of [[1,'B'],[19,'DCA'],[58,'4.26']]) trackMistake(get('2026-1-'+n),answer,'mock',600)
  assert.ok(Object.values(state.mistakes).every(item=>item.fixed))
  assert.equal(mockScore(result).thirds,score)
  const preserved = {...state}
  delete preserved.mistakes
  assert.equal(JSON.stringify(preserved),original)
})

test('import replays dated results in order, merges duplicate questions once and ignores historic quiz totals',()=>{
  const {state,importMistakes,mistakeSummary,readMistakes} = setup()
  state.score0 = '0 / 3'
  state.pastAnswers = {'2026-1-1':'D','2026-1-2':'C','2026-1-3':'A'}
  state.mocks = {history:[
    {code:'2026-1',finished:200,answers:{1:'A',19:'ACD'}},
    {code:'2026-1',finished:100,answers:{19:'AB'}}
  ]}
  importMistakes()
  const book = plain(state.mistakes)
  assert.equal(book['2026-1-1'].source,'both')
  assert.equal(book['2026-1-1'].misses,2)
  assert.equal(book['2026-1-19'].fixed,true)
  assert.equal(book['2026-1-3'].time,0)
  assert.equal(mistakeSummary(),'2 to retry · 1 corrected')
  state.mistakes = readMistakes(book)
  importMistakes()
  assert.deepEqual(plain(state.mistakes),book)
})

test('subject and source filters include shared entries for papers and mocks only',()=>{
  const {importMistakes,resetNotebook,matchingMistakes,filters,state,trackMistake,get} = setup()
  state.pastAnswers = {'2026-1-1':'D'}
  importMistakes()
  trackMistake(get('2026-1-1'),'A','mock',10)
  trackMistake(get('quiz-0-1'),'1','quiz',20)
  resetNotebook()
  const ids = ()=>plain(matchingMistakes().map(({q})=>q.id))
  assert.deepEqual(ids(),['quiz-0-1','2026-1-1'])
  for (const source of ['mock','paper']) {
    filters().source = source
    assert.deepEqual(ids(),['2026-1-1'])
  }
  filters().source = 'quiz'
  assert.deepEqual(ids(),['quiz-0-1'])
  filters().subject = '10'
  assert.deepEqual(ids(),[])
})

test('feedback identifies missing and extra options and compares exact numerical boundaries',()=>{
  const {get,mistakeDifference,trackMistake,state} = setup()
  const msq = get('2026-1-19'), nat = get('2026-1-58')
  assert.equal(mistakeDifference(msq,'AB'),'Missed C, D · Selected in error B')
  assert.equal(mistakeDifference(msq,'DC'),'Missed A')
  assert.match(mistakeDifference(nat,'4.260000000000000001'),/above/)
  assert.match(mistakeDifference(nat,'4.239999999999999999'),/below/)
  for (const value of ['4.24','4,26','4.25','4+2','','-']) assert.equal(trackMistake(nat,value,'paper'),false)
  trackMistake(nat,'−3,4','paper')
  assert.equal(state.mistakes[nat.id].wrong,'-3.4')
})

test('invalid records and saved answer keys are discarded, free text and counts are bounded',()=>{
  const {readMistakes} = setup()
  for (const bad of [null,12,[],{},'text',{'quiz-0-0':{wrong:1}},{'2026-1-1':{wrong:'B'}}]) {
    assert.equal(readMistakes(bad),undefined)
  }
  const book = readMistakes({
    'quiz-0-0':{wrong:'2',source:'mock',misses:1e9,time:-1,fixed:'true',why:'untrusted',memo:' word\n'+'x'.repeat(200)},
    '2026-1-19':{wrong:'BBA',source:'other',time:'0',memo:55},
    '2026-1-58':{wrong:'4.245'},
    '2026-1-2':{wrong:'<script>'},
    'quiz-11-0':{wrong:'1'}
  })
  assert.deepEqual(plain(book),{
    'quiz-0-0':{wrong:'2',source:'quiz',misses:9999,time:0,fixed:false,memo:'word '+'x'.repeat(115)},
    '2026-1-19':{wrong:'AB',source:'paper',misses:1,time:0,fixed:false}
  })
})

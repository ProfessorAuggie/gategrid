const test = require('node:test')
const assert = require('node:assert/strict')
const {loadScripts} = require('./helpers.cjs')

const plain = value=>JSON.parse(JSON.stringify(value))
const today = Date.parse('2027-01-01')
const iso = day=>new Date(day).toISOString().slice(0,10)
function setup() {
  const state = {}
  const api = loadScripts(['content/exam','content/papers','content/subjects','content/syllabus','content/recall','content/drills',
    'study/papers','study/mock-exam','study/mistakes','study/attempts','study/topics','study/activity','progress'],
    'outline,subjects,quizQuestions,topicDrills,mistakeQuestions,trackMistake,importTopicAttempts,recordAttempt,recordMockAttempts,readTopicAttempts,topicReport,topicLevel,topicAccuracy,topicPaperLink,readGuestStudy,readProgress,recordActivity,describeActivity,readActivity,submitMock,newMock',
    {state,iso,URLSearchParams,note:(i,j)=>api.subjects[i][j+2].split('|'),todayUTC:()=>today,
      key:(i,j,k)=>[i,j,k].join('-'),localStorage:{getItem:()=>JSON.stringify(state)}})
  return {...api,state,get:id=>api.mistakeQuestions.get(id),report:(subject,source)=>api.topicReport(state.topicAttempts,subject,source)}
}

test('all 57 lesson groups offer three distinct questions with feedback and working targeted links',()=>{
  const {outline,topicDrills,mistakeQuestions,quizQuestions,report,topicPaperLink} = setup()
  const ids = new Set()
  const {rows,accuracy} = report()
  assert.equal(rows.length,57)
  assert.equal(accuracy,null)
  assert.equal(rows.filter(row=>!row.papers).length,2)
  for (const [i,groups] of outline.entries()) for (const j of groups.keys()) {
    const id = String(i)+j
    const questions = topicDrills.get(id)
    assert.equal(questions.length,3)
    const row = rows.find(r=>r.id===id)
    assert.equal(row.level,'fresh')
    assert.equal(row.accuracy,null)
    if (row.papers) assert.match(topicPaperLink(row),new RegExp('subject='+i+'&topic='+id+'"'))
    else assert.equal(topicPaperLink(row),'')
    for (const q of questions) {
      assert.equal(q.i,i)
      assert.equal(q.j,j)
      assert.ok(q.title && q.why)
      assert.equal(new Set(q.options).size,3)
      for (const answer of q.options) assert.ok(answer && answer.trim()===answer,q.id)
      assert.equal(mistakeQuestions.get(q.id),q)
      assert.ok(!ids.has(q.id))
      ids.add(q.id)
    }
  }
  assert.equal(ids.size,171)
  for (const q of quizQuestions.flat()) assert.ok(ids.has(q.id))
})

test('repetition changes accuracy but cannot turn a single question into a reliable topic rating',()=>{
  const {get,recordAttempt,report} = setup()
  const q = get('2026-1-1')
  recordAttempt(q,'paper',false)
  recordAttempt(q,'paper',false)
  recordAttempt(q,'mock',true)
  const combined = report()
  assert.equal(combined.count,3)
  assert.equal(combined.right,1)
  assert.equal(combined.unique,1)
  assert.equal(combined.accuracy,33)
  assert.equal(combined.rows[0].level,'early')
  assert.equal(combined.focus,0)
  assert.equal(report('10','paper').accuracy,0)
  assert.equal(report('10','mock').accuracy,100)
  assert.equal(report('0','mock').count,0)
})

test('priority ranks reliable gaps ahead of single misses and adapts to new answers',()=>{
  const {topicDrills,recordAttempt,report,topicLevel} = setup()
  const run = (id,answers)=>answers.forEach((ok,i)=>recordAttempt(topicDrills.get(id)[i%3],'quiz',ok))
  run('00',[false])
  run('01',[true,true,false])
  run('93',[true,true,true])
  run('43',[false,true,false])
  run('35',[false,false,false])
  const summary = report()
  assert.equal(summary.focus,2)
  assert.equal(summary.attempted,5)
  assert.deepEqual(plain(summary.rows.slice(0,4).map(r=>r.id)),['35','43','01','00'])
  assert.equal(summary.accuracy,46)
  run('35',[true,true,true,true,true])
  assert.equal(report().rows[0].id,'43')
  assert.equal(report().focus,1)
  assert.equal(report('3').rows[0].level,'building')
  for (const [percent,label] of [[0,'focus'],[59,'focus'],[60,'building'],[79,'building'],[80,'steady'],[100,'steady']]) {
    assert.equal(topicLevel(3,percent),label)
    assert.equal(topicLevel(2,percent),'early')
  }
})

test('old saved paper answers and submitted mocks import exactly once without guessing older quiz answers',()=>{
  const {state,report,importTopicAttempts,readGuestStudy,readProgress} = setup()
  state.score0 = '1 / 3'
  state.pastAnswers = {'2026-1-1':'B','2026-1-58':'4.26'}
  state.mistakes = {'quiz-0-0':{wrong:'2',source:'quiz',misses:2}}
  state.mocks = {history:[
    {code:'2026-1',started:500,finished:530,answers:{1:'A',19:'ACD'}},
    {code:'2026-1',started:100,finished:200,answers:{1:'B',58:'4.23'}}
  ],active:{code:'2026-1',started:600,answers:{1:'A'}}}
  importTopicAttempts()
  assert.equal(report().count,6)
  assert.equal(report().right,4)
  assert.equal(report().unique,3)
  assert.equal(report('','quiz').count,0)
  const saved = plain(state.topicAttempts)
  state.topicAttempts = readGuestStudy().topicAttempts
  importTopicAttempts()
  assert.deepEqual(plain(state.topicAttempts),saved)
  const synced = readProgress({schema:1,study:state,saved:{},active:null})
  assert.deepEqual(plain(synced.study.topicAttempts),saved)
})

test('submitted mocks exclude blanks and preserve totals when an old result drops out of the last 12',()=>{
  const {state,newMock,submitMock,recordMockAttempts,report,importTopicAttempts} = setup()
  state.mocks = {history:[]}
  for (let n=1;n<=13;n++) {
    const active = state.mocks.active = newMock('2026-1',n*10)
    active.answers = {19:'ACD',58:n===1?'4.22':'4.24'}
    recordMockAttempts(submitMock(state.mocks,n*10+1))
  }
  assert.equal(state.mocks.history.length,12)
  importTopicAttempts()
  assert.equal(report().count,26)
  assert.equal(report().right,25)
  assert.equal(report().unique,2)
})

test('notebook corrections are separate, topic drills count once per day and do not replace subject quiz scores',()=>{
  const {state,get,trackMistake,recordAttempt,recordActivity,readActivity,describeActivity,report} = setup()
  const q = get('drill-00-0')
  recordAttempt(q,'quiz',false)
  trackMistake(q,'1','quiz')
  trackMistake(q,'0','quiz')
  assert.equal(report().count,1)
  assert.equal(report().right,0)
  recordActivity('drill:00',true)
  state.activity = readActivity(state.activity)
  recordActivity('drill:00',true)
  const {days} = state.activity
  assert.deepEqual(plain(days[iso(today)]),[0,0,0,0,0,1])
  assert.equal(describeActivity({days,rest:new Set()},today).detail,'1 topic drill')
  recordActivity('quiz:0',true,2)
  recordActivity('drill:01',true)
  assert.equal(state.activity.scores[iso(today)][0],2)
  assert.deepEqual(plain(days[iso(today)]),[0,0,1,0,0,2])
})

test('progress restore ignores invalid counts, unknown questions, extra fields and cross-source records',()=>{
  const {readTopicAttempts} = setup()
  for (const bad of [null,0,[],{},'x',{quiz:{'2026-1-1':[2,1]}},{paper:{'drill-01-0':[3,3]}}]) {
    assert.equal(readTopicAttempts(bad),undefined)
  }
  for (const pair of [[0,0],[1,-1],[1,2],[2,1,0],['1',1],[1,0.4],[1e12,0],{},'1']) {
    assert.equal(readTopicAttempts({mock:{'2026-1-1':pair}}),undefined)
  }
  const saved = readTopicAttempts({other:{},paper:{'2026-1-2':[1,1],x:[2,1]},quiz:{'quiz-1-1':[6,5]}})
  assert.deepEqual(plain(saved),{paper:{'2026-1-2':[1,1]},quiz:{'quiz-1-1':[6,5]}})
})

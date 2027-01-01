const test = require('node:test')
const assert = require('node:assert/strict')
const {loadScripts} = require('./helpers.cjs')

const start = Date.parse('2021-01-01')
const hour = 3600000
const code = '2026-1'
function setup() {
  const state = {}
  const api = loadScripts(['content/exam','content/papers','content/subjects','content/syllabus','content/recall','content/drills',
    'study/papers','study/mock-exam','study/mistakes','study/readiness','study/activity','progress'],
    'subjects,topicDrills,newMock,editMock,readMocks,submitMock,mockPapers,mockMarks,readinessReport,readinessEntry,readinessPace,readinessValue,readinessScale,readinessFocus,readGuestStudy,readProgress',
    {state,URLSearchParams,note:(i,j)=>api.subjects[i][j+2].split('|'),
      key:(i,j,k)=>[i,j,k].join('-'),localStorage:{getItem:()=>JSON.stringify(state)}})
  const result = (paper,n,day,minutes=180)=>{
    const started = start+day*24*hour
    const answers = {}
    for (const q of api.mockPapers.get(paper).slice(0,n)) answers[q.number] = q.answer.split(':')[0]
    return {code:paper,started,finished:started+minutes*60000,answers,flags:[]}
  }
  return {state,result,...api}
}

test('hourly counts survive resume and reflect the answers saved just before each boundary',()=>{
  const {state,newMock,editMock,readGuestStudy,readProgress,submitMock} = setup()
  const active = newMock(code,start)
  editMock(active,'answer','A',start+hour-1)
  assert.equal(active.checkpoints.length,0)
  editMock(active,'answer','',start+hour)
  assert.deepEqual([...active.checkpoints],[1])
  state.mocks = {active,history:[]}
  for (const study of [readGuestStudy(),readProgress({schema:1,study:state,saved:{},active:null}).study]) {
    const mocks = study.mocks
    editMock(mocks.active,'answer','B',start+2*hour)
    assert.deepEqual([...mocks.active.checkpoints],[1,0])
    editMock(mocks.active,'answer','C',start+2*hour+1)
    const result = submitMock(mocks,start+2*hour+2)
    assert.deepEqual([...result.checkpoints],[1,0])
    assert.equal(result.answers[1],'C')
  }
})

test('closing a mock before the first hour and returning after timeout preserves both snapshots',()=>{
  const {newMock,editMock,readMocks,submitMock} = setup()
  const active = newMock(code,start)
  editMock(active,'answer','B',start+1)
  const mocks = readMocks({active},start+4*hour)
  assert.equal(editMock(mocks.active,'answer','A',start+3*hour),false)
  const result = submitMock(mocks,start+4*hour)
  assert.equal(result.finished,start+3*hour)
  assert.equal(result.answers[1],'B')
  assert.deepEqual([...readMocks(mocks).history[0].checkpoints],[1,1])
  assert.deepEqual([...submitMock({active,history:[]},start+hour-1).checkpoints],[])
})

test('older mocks and invalid counts retain their scores without inventing pacing history',()=>{
  const {readMocks,submitMock,result,readinessEntry} = setup()
  const saved = result(code,65,1,100)
  for (const checkpoints of [undefined,null,[],[5,10],[-1],[66],[12.5],['2']]) {
    const attempt = readMocks({history:[{...saved,checkpoints}]}).history[0]
    assert.equal(attempt.checkpoints,undefined)
    assert.equal(readinessEntry(attempt).score.thirds,300)
    assert.equal(readinessEntry(attempt).pace,6000000/65)
  }
  const legacy = readMocks({active:{code,started:start,answers:{1:'A'}}},start+hour)
  assert.equal(submitMock(legacy,start+2*hour).checkpoints,undefined)
})

test('the chart distinguishes a negative score, a blank submission and an unavailable time',()=>{
  const {result,readinessReport,readinessScale,readinessValue,readinessPace,newMock} = setup()
  const negative = result(code,1,0)
  negative.answers[1] = 'A'
  const active = newMock(code,start+4*24*hour)
  assert.deepEqual(readinessReport({active}).attempts.length,0)
  const {attempts,average} = readinessReport({active,history:[result(code,65,2,0),result(code,0,1),negative]})
  assert.equal(average,null)
  assert.equal(attempts.length,3)
  assert.equal(readinessValue(attempts[0],'score'),'-0.33')
  assert.equal(readinessValue(attempts[1],'score'),'0')
  assert.equal(readinessValue(attempts[1],'accuracy'),'—')
  assert.equal(readinessValue(attempts[0],'pace'),'180:00')
  assert.equal(readinessPace(59999),'1:00')
  assert.equal(readinessPace(450),'<1s')
  assert.deepEqual([...readinessScale(attempts,'pace').points],[0,null,null])
  assert.deepEqual([...readinessScale(attempts,'accuracy').points],[100,null,0])
  const {points,ticks} = readinessScale(attempts,'score')
  assert.ok(points[0]>points[1] && points[0]<100)
  assert.equal(ticks.at(-1).label,'-25')
  assert.equal(points[2],0)
})

test('use the latest qualifying attempt on three distinct papers and pool accuracy and time by answer',()=>{
  const {result,readinessReport,mockMarks} = setup()
  const latest = result(code,33,5,90)
  latest.answers[1] = 'A'
  const history = [result('2024-1',32,6),latest,result('2026-2',50,4,150),result(code,65,3),
    result('2025-1',65,2),result('2024-2',65,1)]
  const before = JSON.stringify(history)
  const tooFew = readinessReport({history:history.slice(0,4)})
  assert.equal(tooFew.sample.length,2)
  assert.equal(tooFew.average,null)
  const {attempts,sample,average} = readinessReport({history})
  assert.equal(attempts.length,6)
  assert.deepEqual(Array.from(sample,item=>item.result.code),['2025-1','2026-2','2026-1'])
  assert.equal(sample[2].result,latest)
  assert.equal(mockMarks(average.thirds),'68.89')
  assert.equal(mockMarks(average.change),'-63.33')
  assert.equal(average.accuracy,100*147/148)
  assert.equal(average.pace,420*60000/148)
  assert.equal(JSON.stringify(history),before)
  latest.finished = latest.started
  assert.equal(readinessReport({history}).average.pace,null)
})

test('an actionable next step matches the selected attempt and its missed topic',()=>{
  const {result,readinessEntry,readinessFocus,mockPapers,topicDrills} = setup()
  const focus = item=>readinessFocus(readinessEntry(item))
  assert.equal(focus(result(code,0,1)).href,'#mocks')
  assert.equal(focus(result(code,65,1)).href,'#mocks')
  assert.equal(focus(result(code,40,1,100)).href,'#papers/list?year=2026&set=CS1')
  const timedOut = result(code,40,1)
  assert.equal(focus(timedOut).href,'#mocks/review-'+timedOut.started)
  const missed = result(code,65,2,100)
  missed.answers[1] = 'A'
  assert.match(focus(missed).detail,/0.33/)
  const questions = mockPapers.get(code)
  const group = questions.find(q=>questions.some(other=>other!==q && other.group===q.group)).group
  for (const q of questions.filter(q=>q.group===group)) {
    missed.answers[q.number] = q.type==='NAT'?'99999':q.answer==='A'?'B':'A'
  }
  const advice = focus(missed)
  assert.equal(advice.group,group)
  assert.equal(topicDrills.get(advice.group).length,3)
})

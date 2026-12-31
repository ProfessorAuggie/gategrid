const test = require('node:test')
const assert = require('node:assert/strict')
const {loadScripts} = require('./helpers.cjs')

const minute = 60000
const day = 86400000
const start = new Date(2025,0,6,10,0,0).getTime()
const plain = value=>JSON.parse(JSON.stringify(value))
const storage = ()=>({getItem(key){return this[key] || null}})

function tracker(localStorage=storage()) {
  const state = {}
  const sessionStorage = storage()
  const api = loadScripts([
    'content/subjects','content/syllabus','content/schedules','content/curated',
    'study/activity','planner/templates','planner/schedule','planner/weekly',
    'planner/calendar','planner/study-time','planner/focus','progress'
  ],`newFocus,focusRemaining,readFocus,readStudyTime,pendingStudyTime,studyDuration,
     addStudyTime,studyWeekTime,studyTimeLabel,makePlan,sessionRows,pauseMinutes,
     readProgress,readGuestStudy,saveFocusTime,pauseFocus,changeFocus,
     start:timer=>{focusSession=timer;storeFocus=()=>{}},
     timer:()=>focusSession,account:save=>{profile={user:accountUser,saved:{},sync:{save}}},
     leave:()=>{switchingStudent=true}`,
  {state,localStorage,sessionStorage,accountUser:{id:'student'},switchingStudent:false,
    key:(i,j,k)=>'item-'+i+'-'+j+'-'+k})
  return {api,state,sessionStorage,localStorage}
}

function running(at,minutes=25) {
  return {minutes,remaining:minutes*minute,deadline:at+minutes*minute}
}

test('time comes from a running countdown, with exact checkpoints and a hard stop at the deadline',()=>{
  const {api} = tracker()
  const timer = running(start)
  assert.equal(api.pendingStudyTime(api.newFocus(),null,start),undefined)
  assert.equal(api.pendingStudyTime(timer,null,start-1),undefined)
  assert.equal(api.pendingStudyTime(timer,null,start),undefined)
  const live = api.pendingStudyTime(timer,null,start+78002)
  assert.deepEqual(plain(live.days),{'2025-01-06':78002})
  const history = api.addStudyTime(null,live)
  assert.equal(api.pendingStudyTime(timer,history,start+78002),undefined)
  const final = api.pendingStudyTime(timer,history,start+day)
  assert.equal(final.through,timer.deadline)
  assert.equal(final.days['2025-01-06'],25*minute-78002)
  const sum = api.addStudyTime(history,final)
  assert.equal(sum.days['2025-01-06'],25*minute)
  assert.equal(api.pendingStudyTime(timer,sum,start+day),undefined)
  assert.equal(history.days['2025-01-06'],78002)
})

test('pause, break, resume, reset and switch keep only the elapsed work, including partial minutes',()=>{
  const {api,state} = tracker()
  api.start(running(start))
  api.pauseFocus(start+10055)
  assert.equal(api.timer().remaining,25*minute-10055)
  api.saveFocusTime(start+minute)
  const resume = api.timer()
  api.changeFocus({...running(start+minute,10),rest:true,resume},start+minute)
  api.saveFocusTime(start+8*minute)
  api.changeFocus(resume,start+12*minute)
  assert.equal(state.studyTime.days['2025-01-06'],10055)
  api.changeFocus({...resume,deadline:start+14*minute+resume.remaining},start+14*minute)
  api.changeFocus(api.newFocus(),start+15*minute)
  assert.equal(state.studyTime.days['2025-01-06'],70055)
  api.changeFocus(running(start+20*minute),start+20*minute)
  api.changeFocus(api.newFocus(30,{id:'another'}),start+22*minute)
  assert.equal(state.studyTime.days['2025-01-06'],190055)
  assert.equal(state.activity,undefined)
})

test('work crossing local midnight splits by date and survives a mid-session reload',()=>{
  const {api,sessionStorage} = tracker()
  const when = new Date(2024,1,28,23,55).getTime()
  const timer = running(when,15)
  sessionStorage.gategridFocus = JSON.stringify(timer)
  api.start(timer)
  api.saveFocusTime(when+4*minute)
  const saved = api.readGuestStudy()
  const pending = api.pendingStudyTime(api.readFocus(),saved.studyTime,when+20*minute)
  assert.deepEqual(plain(pending.days),{'2024-02-28':minute,'2024-02-29':10*minute})
  assert.deepEqual(plain(api.addStudyTime(saved.studyTime,pending).days),
    {'2024-02-28':5*minute,'2024-02-29':10*minute})
  assert.equal(api.studyDuration(saved.studyTime,pending,Date.parse('2024-02-28')),5*minute)
})

test('guest tabs do not duplicate an interval or overwrite newer checklist data on a timer save',()=>{
  const shared = storage()
  const a = tracker(shared), b = tracker(shared)
  a.api.start(running(start))
  b.api.start(running(start))
  a.api.saveFocusTime(start+5*minute)
  shared.gategrid = JSON.stringify({...JSON.parse(shared.gategrid),'item-0-0-0':true})
  b.api.saveFocusTime(start+7*minute)
  a.api.saveFocusTime(start+9*minute)
  const study = a.api.readGuestStudy()
  assert.equal(study.studyTime.days['2025-01-06'],9*minute)
  assert.equal(study['item-0-0-0'],true)
})

test('account snapshots keep duration and last checkpoint private, without timer payloads',()=>{
  const {api,localStorage} = tracker()
  localStorage.gategrid = JSON.stringify({score0:'0 / 3'})
  const snapshots = []
  api.account(snapshot=>snapshots.push(plain(snapshot)))
  api.start({...running(start),task:{id:'0-learn',title:'Private lesson',plan:'original'}})
  api.saveFocusTime(start+3*minute)
  api.saveFocusTime(start+3*minute)
  api.leave()
  api.saveFocusTime(start+5*minute)
  assert.equal(snapshots.length,1)
  const restored = api.readProgress(snapshots[0]).study
  assert.deepEqual(plain(restored.studyTime),{through:start+3*minute,days:{'2025-01-06':3*minute}})
  assert.equal(restored.score0,undefined)
  assert.doesNotMatch(JSON.stringify(snapshots),/Private lesson|0-learn/)
  assert.deepEqual(JSON.parse(localStorage.gategrid),{score0:'0 / 3'})
})

test('weekly comparison sums timed tasks once, excluding breaks, gaps, days off and unpaid access',()=>{
  const {api} = tracker()
  const startDay = Date.parse('2025-01-06')
  const draft = {version:2,plan:'intensive',mode:'start',start:'2025-01-06',hours:5,
    time:'08:00',week:[1,2,3,4,5],checked:{},pauseFrom:'2025-01-07',pauseTo:'2025-01-07'}
  const plan = api.makePlan(draft)
  const history = {days:{'2025-01-06':2*minute}}
  const live = {days:{'2025-01-06':4*minute}}
  const week = api.studyWeekTime(startDay,history,live,plan)
  assert.equal(week.length,7)
  assert.equal(week[0].actual,6*minute)
  assert.equal(week[0].planned,260*minute)
  assert.equal(week[1].planned,0)
  assert.equal(week[6].planned,0)
  assert.equal(api.studyWeekTime(startDay,history,live,undefined)[0].planned,null)
  assert.equal(api.makePlan({...draft,plan:'original'}).size,0)
  const slots = [[],...Array.from({length:5},()=>[[480,570],[1020,1110]]),[]]
  const split = api.makePlan({...draft,slots})
  const rows = api.sessionRows(split.get(startDay))
  const net = rows.filter(row=>row.type!=='Break').reduce((sum,row)=>sum+row.minutes,0)
  assert.equal(net+api.pauseMinutes(split.get(startDay)),180)
  assert.equal(api.studyWeekTime(startDay,history,null,split)[0].planned,net*minute)
})

test('invalid timers, history values and impossible dates cannot create time credit',()=>{
  const {api,sessionStorage} = tracker()
  for (const bad of [null,{},[],{days:{'2025-02-29':minute,'2025-02-28':-1,
    '2025-03-01':0,'2025-03-02':38*3600000,'2025-03-03':'60000','2025-03-04':0.25}}]) {
    assert.equal(api.readStudyTime(bad),undefined)
  }
  for (const bad of [{minutes:2000},{remaining:26*minute},{rest:1},{deadline:-1},
    {rest:true,resume:running(start)}]) {
    sessionStorage.gategridFocus = JSON.stringify({...running(start),...bad})
    assert.equal(api.readFocus().deadline,0)
  }
  assert.equal(api.studyTimeLabel(0),'0m')
  assert.equal(api.studyTimeLabel(59001),'59s')
  assert.equal(api.studyTimeLabel(3600123),'1h')
  assert.equal(api.studyTimeLabel(65*minute),'1h 5m')
})

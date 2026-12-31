const test = require('node:test')
const assert = require('node:assert/strict')
const {loadScripts} = require('./helpers.cjs')

const today = Date.parse('2028-03-01')
const day = 86400000
const yesterday = today - day
const tomorrow = today + day
const days = new Map([
  [today-4*day,[{id:'older',refs:[[1,1]]}]],
  [today-3*day,[]],
  [yesterday,[{id:'split',spans:[{},{}],refs:[[1,2]]},{id:'done'}]],
  [today,[{id:'now',refs:[[1,3]]}]],
  [tomorrow,[{id:'next',refs:[[1,1],[1,4]]},{id:'curated',subject:2,j:0}]]
])

function planner() {
  let saves = 0
  const state = {}
  const api = loadScripts(
    ['planner/templates','planner/plan-preview','planner/study-days','planner/calendar'],
    `timetableProgress, dateStatus, toggleTask, lessonDay, recordTopic,
     plan: value=>{config=value;agenda=value?.days}, select:d=>{selected=d},
     clock:d=>{todayUTC=()=>d}, stub:()=>{updateProgress=()=>false},
     jump:()=>{pick=date=>{selected=date};jumpOpen();return selected}`,
    {sessionStorage:{},state,recordActivity:()=>{},scheduleTopic:()=>{},key:(i,j,k)=>[i,j,k].join('-'),makePlan:c=>c.days,
      canPlan:()=>true,hasPlanAccess:plan=>plan!=='locked',saveTimetable:()=>saves++,
      feedback:()=>{},$:()=>null})
  const checked = {done:true}
  api.plan({plan:'example',days,checked})
  api.clock(today)
  api.stub()
  return {...api,checked,state,saves:()=>saves}
}

test('pending work uses actual days, skips breaks, and separates yesterday from older work',()=>{
  const {timetableProgress,checked} = planner()
  const progress = timetableProgress(days,checked,today)
  assert.equal(progress.total,6)
  assert.equal(progress.complete,1)
  assert.equal(progress.pending,2)
  assert.equal(progress.yesterday,1)
  assert.deepEqual(Array.from(progress.missed,group=>group.date),[yesterday,today-4*day])
  assert.equal(progress.missed[0].tasks.length,1)
  assert.equal(progress.next.date,today)
  checked.now = true
  assert.equal(timetableProgress(days,checked,today).next.date,yesterday)
  checked.split = true
  const older = timetableProgress(days,checked,today)
  assert.equal(older.pending,1)
  assert.equal(older.yesterday,0)
  assert.equal(older.next.date,today-4*day)
  checked.older = true
  const caughtUp = timetableProgress(days,checked,today)
  assert.equal(caughtUp.pending,0)
  assert.equal(caughtUp.next.date,tomorrow)
})

test('rest days never shift previous work into yesterday, and today becomes pending at midnight',()=>{
  const {timetableProgress,checked} = planner()
  const afterRest = timetableProgress(days,checked,yesterday)
  assert.equal(afterRest.yesterday,0)
  assert.equal(afterRest.pending,1)
  assert.equal(timetableProgress(days,checked,today-4*day).pending,0)
  const afterMidnight = timetableProgress(days,checked,tomorrow)
  assert.equal(afterMidnight.pending,3)
  assert.equal(afterMidnight.yesterday,1)
  assert.equal(afterMidnight.missed[0].tasks[0].id,'now')
})

test('task edits reject future days, unrelated IDs and stale changes without saving',()=>{
  const {toggleTask,select,checked,saves,clock,dateStatus} = planner()
  for(const date of [tomorrow,today,yesterday,today-2*day]) {
    select(date)
    const box = {checked:true}
    toggleTask('next',true,box)
    assert.equal(box.checked,false)
    assert.equal(box.disabled,true)
  }
  assert.equal(saves(),0)
  assert.equal(checked.next,undefined)
  assert.match(dateStatus(tomorrow,days.get(tomorrow),today).label,/Preview only/)
  assert.match(dateStatus(yesterday,days.get(yesterday),today).label,/1 pending/)
  select(yesterday)
  toggleTask('split',true,{})
  assert.equal(dateStatus(yesterday,days.get(yesterday),today).done,true)
  toggleTask('split',false,{})
  assert.equal(dateStatus(yesterday,days.get(yesterday),today).pending,true)
  select(today)
  toggleTask('now',true,{})
  assert.equal(checked.now,true)
  select(tomorrow)
  clock(tomorrow)
  toggleTask('next',true,{})
  assert.equal(checked.next,true)
  assert.equal(saves(),4)
})

test('next unfinished day cycles through actionable dates before looking ahead',()=>{
  const {select,jump,checked} = planner()
  select(yesterday)
  assert.equal(jump(),today)
  assert.equal(jump(),today-4*day)
  checked.older = checked.split = true
  assert.equal(jump(),today)
  assert.equal(jump(),tomorrow)
})

test('all topic editors use the first linked lesson date and recheck at save time',()=>{
  const {lessonDay,recordTopic,clock,state} = planner()
  assert.equal(lessonDay(1,1),today-4*day)
  assert.equal(lessonDay(1,4),tomorrow)
  assert.equal(lessonDay(2,0),tomorrow)
  for (const [i,j] of [[1,4],[2,0]]) {
    const box = {checked:true}
    assert.equal(recordTopic(box,i,j,0),false)
    assert.equal(box.checked,false)
    assert.equal(box.disabled,true)
  }
  assert.deepEqual(state,{})
  assert.equal(recordTopic({checked:true},1,1,0),true)
  assert.equal(recordTopic({checked:true},1,3,0),true)
  clock(tomorrow)
  assert.equal(recordTopic({checked:true},2,0,0),true)
  assert.equal(state['2-0-0'],true)
})

test('dates follow plan changes and leave unassigned topics and standalone study available',()=>{
  const {plan,lessonDay,recordTopic} = planner()
  assert.equal(lessonDay(1,4),tomorrow)
  const moved = new Map([[today,[{refs:[[1,4]]}]]])
  plan({plan:'example',days:moved})
  assert.equal(lessonDay(1,4),today)
  assert.equal(recordTopic({checked:true},9,0,0),true)
  plan({plan:'locked',days})
  assert.equal(lessonDay(1,4),undefined)
  plan(null)
  assert.equal(recordTopic({checked:true},1,4,0),true)
})

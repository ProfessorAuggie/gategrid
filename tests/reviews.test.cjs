const test = require('node:test')
const assert = require('node:assert/strict')
const {loadScripts} = require('./helpers.cjs')

const day = 86400000
const start = Date.parse('2028-02-28')
const id = 'item-0-0-0'
const schedule = {version:2,plan:'intensive',mode:'start',start:'2028-02-20',week:[1,2,3,4,5],
  time:'08:00',hours:5,checked:{}}
const plain = obj=>JSON.parse(JSON.stringify(obj))

function setup() {
  const localStorage = {getItem(name) {return this[name] || null}}
  const state = {}
  const api = loadScripts([
    'content/subjects','content/syllabus','content/schedules','content/curated','study/activity',
    'planner/templates','planner/schedule','planner/weekly','planner/calendar','planner/reviews',
    'planner/study-days','progress'
  ],`readReview,reviewDates,reviewRounds,reviewQueue,recordReview,scheduleTopic,recordTopic,
    reviewCalendar,readProgress,readGuestStudy,saveStudy,activitySummary,describeActivity,iso,
    clock:t=>{todayUTC=()=>t},plan:p=>{config=p},
    account:save=>{profile={user:accountUser,saved:{},sync:{save}}},
    switchUser:()=>{switchingStudent=true}`,
  {state,sessionStorage:{},localStorage,accountUser:{id:'student'},switchingStudent:false,
    key:(i,j,k)=>'item-'+i+'-'+j+'-'+k})
  api.clock(start)
  const check = checked=>api.recordTopic({checked},0,0,0)
  const dates = ()=>Array.from(api.reviewQueue().topics[0].rounds,r=>r.date===null?null:api.iso(r.date))
  return {api,state,check,dates}
}

test('a new topic starts five calendar intervals across leap day and repeats do not restart it',()=>{
  const {api,check,dates} = setup()
  check(true)
  assert.deepEqual(dates(),['2028-02-29','2028-03-02','2028-03-06','2028-03-14','2028-03-29'])
  assert.equal(api.recordReview(id,0),false)
  api.clock(start+day)
  check(true)
  assert.equal(api.reviewQueue().due[0].next,start+day)
  assert.equal(api.reviewCalendar(api.reviewQueue()).get(start+day)[0].id,id)
  assert.equal(api.recordReview(id,0),true)
  assert.equal(api.recordReview(id,0),false)
  assert.equal(api.recordReview(id,1),false)
  assert.deepEqual(plain(api.readGuestStudy().reviews[id]),{start:'2028-02-28',done:['2028-02-29']})
})

test('late rounds stay due and each follow-up needs its own study day',()=>{
  const {api,check,dates} = setup()
  check(true)
  api.plan(schedule)
  api.clock(Date.parse('2028-03-31'))
  assert.deepEqual(dates(),['2028-02-29','2028-04-03','2028-04-04','2028-04-05','2028-04-06'])
  assert.equal(api.reviewQueue().due.length,1)
  assert.equal(api.recordReview(id,0),true)
  assert.equal(api.recordReview(id,1),false)
  assert.equal(dates()[0],'2028-03-31')
  api.clock(Date.parse('2028-04-03'))
  assert.equal(api.recordReview(id,1,true),false)
  assert.equal(api.recordReview(id,1),true)
  assert.equal(api.recordReview(id,2),false)
})

test('weekly windows, empty weeks and pauses take precedence over the recurring weekday list',()=>{
  const {api,check,dates} = setup()
  check(true)
  const slots = (...days)=>Array.from({length:7},(_,i)=>days.includes(i)?[[540,600]]:[])
  api.plan({...schedule,slots:slots(1,3),specialWeeks:{'2028-02-28':slots(0),'2028-03-06':slots()},
    pauseFrom:'2028-03-13',pauseTo:'2028-03-15'})
  assert.deepEqual(dates(),['2028-03-05','2028-03-20','2028-03-22','2028-03-27','2028-03-29'])
})

test('changing the timetable preserves finished rounds and respects both end date modes',()=>{
  const {api,check,dates} = setup()
  check(true)
  api.clock(start+day)
  api.recordReview(id,0)
  api.plan({...schedule,mode:'exam',exam:'2028-03-06'})
  assert.deepEqual(dates(),['2028-02-29','2028-03-02',null,null,null])
  api.plan({...schedule,start:'2028-03-04',finish:'2028-03-06'})
  assert.deepEqual(dates(),['2028-02-29','2028-03-06',null,null,null])
  assert.equal(api.reviewCalendar(api.reviewQueue()).size,2)
  api.plan({...schedule,plan:'original',finish:'2028-02-29'})
  assert.equal(api.reviewQueue().upcoming[0].next,null)
  api.clock(start+45*day)
  assert.equal(api.recordReview(id,1),false)
  api.plan(schedule)
  assert.equal(api.reviewQueue().due[0].next,Date.parse('2028-03-02'))
})

test('five rounds finish the topic and same-day undo changes only the review count',()=>{
  const {api,state,check} = setup()
  check(true)
  for (const [index,days] of [1,3,7,15,30].entries()) {
    api.clock(start+days*day)
    assert.equal(api.recordReview(id,index),true)
  }
  const today = start+30*day
  assert.equal(api.reviewQueue().finished.length,1)
  assert.equal(api.reviewQueue().due.length,0)
  assert.equal(api.recordReview(id,5),false)
  const summary = api.activitySummary(state.activity,null,today)
  assert.equal(summary.active,6)
  assert.equal(api.describeActivity(summary,today).detail,'1 review')
  api.recordTopic({checked:true},0,0,1)
  assert.equal(api.recordReview(id,5,true),true)
  assert.deepEqual(plain(state.activity.days[api.iso(today)]),[0,1,0])
  assert.equal(state[id],true)
  assert.equal(api.reviewQueue().due[0].step,4)
  assert.equal(api.recordReview(id,5,true),false)
})

test('older checkmarks opt in from today and removing a topic cancels its rounds',()=>{
  const {api,state,check} = setup()
  state[id] = true
  assert.equal(api.reviewQueue().older[0].id,id)
  assert.equal(api.reviewQueue().topics.length,0)
  api.scheduleTopic(id,true)
  assert.equal(state.activity,undefined)
  api.clock(start+day)
  check(false)
  assert.equal(state.reviews,undefined)
  assert.equal(api.recordReview(id,0),false)
  check(true)
  assert.equal(api.reviewQueue().upcoming[0].next,start+2*day)
})

test('account snapshots keep valid dates and activity and stop writes while switching students',()=>{
  const {api,check} = setup()
  check(true)
  let snapshot
  api.account(data=>{snapshot=plain(data)})
  api.clock(start+day)
  api.recordReview(id,0)
  const {study} = api.readProgress(snapshot)
  assert.deepEqual(plain(study.reviews[id]),{start:'2028-02-28',done:['2028-02-29']})
  assert.deepEqual(plain(study.activity.items),['review:'+id])
  assert.equal(api.activitySummary(study.activity,null,start+day).current,2)
  api.switchUser()
  assert.equal(api.recordReview(id,1,true),false)
  api.clock(start+3*day)
  assert.equal(api.recordReview(id,1),false)
})

test('malformed, early, repeated and unchecked review entries cannot overwrite saved checkmarks',()=>{
  const {api} = setup()
  const entry = {start:'2028-02-28',done:['2028-02-29']}
  const invalid = [null,{}, {...entry,start:'2028-02-30'}, {...entry,done:['2028-02-28']},
    {...entry,done:['2028-02-29','2028-03-01']},{...entry,done:['2028-03-03','2028-03-03']},
    {...entry,done:['2028-02-29','2028-03-02','2028-03-06','2028-03-14','2028-03-29','2028-04-30']}]
  for (const value of invalid) {
    const study = {[id]:true,reviews:{[id]:value,'item-0-0-1':entry,'item-99-0-0':entry}}
    const result = api.readProgress({study,schema:1,active:null,saved:{}})
    assert.equal(result.study[id],true)
    assert.equal(result.study.reviews,undefined)
  }
  assert.deepEqual(plain(api.readReview({...entry,extra:'ignore'})),entry)
})

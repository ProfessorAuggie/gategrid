const test = require('node:test')
const assert = require('node:assert/strict')
const {loadScripts} = require('./helpers.cjs')

const day = 86400000
const friday = Date.parse('2028-02-25')
const monday = friday + 3*day
const weekdays = [1,2,3,4,5]
const daily = [0,...weekdays,6]
const schedule = {version:2,plan:'intensive',mode:'start',start:'2028-02-20',
  time:'08:00',hours:5,week:weekdays,checked:{}}
const plain = obj=>JSON.parse(JSON.stringify(obj))

function setup() {
  const localStorage = {getItem(name) {return this[name] || null}}
  const state = {}
  const api = loadScripts([
    'content/subjects','content/syllabus','content/schedules','content/curated',
    'study/library','study/activity','planner/templates','planner/calendar','planner/schedule',
    'planner/weekly','planner/reviews','planner/study-days','progress'
  ],`recordTopic,quiz,readActivity,readStudy,readProgress,readGuestStudy,saveStudy,activitySummary,
    activityRestDays,preserveRestDays,describeActivity,iso,
    setDay:day=>{todayUTC=()=>day},
    setPlan:value=>{config=value},
    check:(date,id,value)=>{
      selected=date
      const box={checked:value}
      toggleTask(id,value,box,()=>{})
      return box
    },
    setupTasks:(plan,days)=>{
      config=plan
      agenda=days
      makePlan=()=>days
      canPlan=()=>true
      saveTimetable=()=>{}
    }`,
  {sessionStorage:{},localStorage,state,switchingStudent:false,
    page:'setup',show:()=>{},key:(i,j,k)=>'item-'+i+'-'+j+'-'+k})
  api.setDay(friday)
  return {api,state,localStorage}
}

test('checklists and quiz results count once per day and persist for both storage paths',()=>{
  const {api,state,localStorage} = setup()
  const topic = checked=>api.recordTopic({checked},0,0,0)
  topic(true)
  topic(true)
  api.quiz(0,3,0)
  api.quiz(0,3,2)
  api.quiz(1,3,1)
  assert.deepEqual(plain(state.activity.days),{'2028-02-25':[0,1,2]})
  const guest = api.readGuestStudy()
  const saved = api.readProgress({schema:1,study:JSON.parse(localStorage.gategrid),saved:{},active:null})
  assert.deepEqual(plain(saved.study.activity),plain(guest.activity))
  assert.equal(saved.study.score0,'2 / 3')
  Object.assign(state,guest)
  api.quiz(0,3,1)
  topic(false)
  assert.deepEqual(plain(state.activity.days),{'2028-02-25':[0,0,2]})
  api.setDay(friday+day)
  api.quiz(0,3,0)
  assert.deepEqual(plain(state.activity.days['2028-02-26']),[0,0,1])
  assert.deepEqual(plain(state.activity.items),['quiz:0'])
})

test('only completed work counts, and reopening a past item leaves historic totals intact',()=>{
  const {api,state} = setup()
  api.recordTopic({checked:true},0,0,0)
  api.recordTopic({checked:false},0,0,0)
  assert.equal(state.activity,undefined)
  api.recordTopic({checked:true},0,0,0)
  api.setDay(monday)
  api.recordTopic({checked:true},0,0,1)
  api.recordTopic({checked:false},0,0,0)
  assert.deepEqual(plain(state.activity.days),{'2028-02-25':[0,1,0],'2028-02-28':[0,1,0]})
  assert.equal(api.activitySummary(state.activity,null,monday).current,1)
})

test('catch-up uses the actual date, future work and locked plans do not qualify',()=>{
  const {api,state} = setup()
  const tasks = new Map([[friday-day,[{id:'0-learn'}]],[monday,[{id:'1-test',refs:[[2,0]]}]]])
  api.setupTasks({...schedule,checked:{}},tasks)
  assert.equal(api.check(monday,'1-test',true).disabled,true)
  assert.equal(api.recordTopic({checked:true},2,0,0),false)
  assert.equal(api.check(friday-day,'missing',true).disabled,true)
  assert.equal(state.activity,undefined)
  api.check(friday-day,'0-learn',true)
  api.check(friday-day,'0-learn',true)
  assert.deepEqual(plain(state.activity.days),{'2028-02-25':[1,0,0]})
  state.activity = api.readStudy(state).activity
  api.check(friday-day,'0-learn',false)
  assert.equal(state.activity,undefined)
  api.setupTasks({...schedule,plan:'revision',checked:{}},tasks)
  assert.equal(api.check(friday-day,'0-learn',true).disabled,true)
  assert.equal(state.activity,undefined)
})

test('streak carries through the weekend and stays open today, missed work resets only current',()=>{
  const {api} = setup()
  const days = {'2028-02-24':[1,0,0],'2028-02-25':[2,1,1]}
  function stats(date,plan=schedule) {
    const {current,best,active} = api.activitySummary({days},plan,date)
    return [current,best,active]
  }
  assert.deepEqual(stats(friday+2*day),[2,2,2])
  assert.deepEqual(stats(monday),[2,2,2])
  assert.deepEqual(stats(monday,null),[0,2,2])
  days['2028-02-28']=[0,0,1]
  assert.deepEqual(stats(monday),[3,3,3])
  assert.deepEqual(stats(monday+day),[3,3,3])
  assert.deepEqual(stats(monday+2*day),[0,3,3])
  days['2028-03-01']=[0,1,0]
  assert.deepEqual(stats(monday+2*day),[1,3,4])
  // Studying voluntarily on a rest day adds a day. Ignore later dates when looking back.
  days['2028-02-25']=[0,1,0]
  days['2028-02-26']=[0,1,0]
  assert.deepEqual(stats(monday),[4,4,4])
})

test('rest uses pauses, changed weeks, schedule bounds and the exact exam date',()=>{
  const {api} = setup()
  const slots = daily.map(()=>[[480,720]])
  const off = slots.map(()=>[])
  const rest = api.activityRestDays(null,{...schedule,slots,finish:'2028-03-06',
    pauseFrom:'2028-02-25',pauseTo:'2028-02-27',specialWeeks:{'2028-02-28':off}},monday+15*day)
  assert.equal(rest.size,10)
  assert.equal(rest.has(friday-day),false)
  assert.equal(rest.has(friday),true)
  assert.equal(rest.has(Date.parse('2028-02-29')),true)
  assert.equal(rest.has(Date.parse('2028-03-06')),false)
  const exam = api.activityRestDays(null,{...schedule,mode:'exam',exam:'2028-02-27'},monday)
  assert.equal(exam.has(friday+day),true)
  assert.equal(exam.has(friday+2*day),false)
  assert.equal(exam.has(Date.parse('2027-11-21')),false)
  const end = api.activityRestDays(null,{...schedule,finish:'2028-02-24'},monday)
  assert.equal(end.has(friday+day),false)
})

test('switching plans freezes past rest dates and cannot retroactively erase missed study days',()=>{
  for (const [oldPlan,newPlan,expected] of [
    [schedule,{...schedule,week:daily},2],
    [{...schedule,week:daily},schedule,1],
    [null,schedule,1]
  ]) {
    const {api,state} = setup()
    api.setPlan(oldPlan)
    api.quiz(0,3,1)
    api.setDay(monday)
    api.preserveRestDays()
    api.setPlan(newPlan)
    api.quiz(0,3,1)
    const history = api.readGuestStudy().activity
    assert.deepEqual(plain(history),plain(state.activity))
    assert.equal(api.activitySummary(history,newPlan,monday).current,expected)
  }
})

test('untracked and malformed records never turn into estimated study days',()=>{
  const {api} = setup()
  const old = {score0:'3 / 3','item-0-0-0':true}
  for (const activity of [null,'bad',{days:[]},{days:{'2027-02-29':[1,1,1],
    '2028-03-01':[0,0,0],'2028-03-02':[1,-1,0],'2028-03-03':[1,2,50],
    '2028-03-04':[1,2,0.3],'2028-03-05':['1',1,1]}}]) {
    const study = api.readStudy({...old,activity})
    assert.equal(study.activity,undefined)
    assert.equal(study.score0,old.score0)
    assert.equal(study['item-0-0-0'],true)
    assert.equal(api.activitySummary(study.activity,null,monday).active,0)
  }
  const valid = api.readActivity({days:{'2028-02-25':[1,0,1]},open:'2028-02-25',
    items:['quiz:1','quiz:1','<b>','task:intensive:0-learn']})
  assert.deepEqual(plain(valid.items),['quiz:1','task:intensive:0-learn'])
  const summary = api.activitySummary(valid,schedule,monday)
  assert.equal(api.describeActivity(summary,friday+day).level,'rest')
  assert.equal(api.describeActivity(summary,friday).detail,'1 task · 0 topics · 1 quiz')
  assert.equal(api.describeActivity(summary,monday).level,'0')
})

const test = require('node:test')
const assert = require('node:assert/strict')
const {loadScripts,sampleCourse,sampleRevision} = require('./helpers.cjs')

const scripts = ['content/subjects','content/schedules','content/curated','planner/templates',
  'planner/schedule','planner/plans','planner/calendar','planner/personalize','progress']
const user = {id:'test-student'}
const draft = {plan:'original',version:2,mode:'start',week:[0,1,2,3,4,5,6],start:'2028-01-01',
  hours:4,time:'09:00',checked:{'0-0':true}}

test('the public planner starts locked and an imported timetable cannot grant paid access', () => {
  const api=loadScripts(scripts,
    'hasCurated,makePlan,calendarFile,studySequence,readTimetable,matchSchedule,recommendProfile',
    {sessionStorage:{}})
  assert.equal(api.hasCurated(),false)
  assert.equal(api.studySequence('original').length,0)
  assert.equal(api.makePlan(draft).size,0)
  assert.equal(api.makePlan({...draft,version:1}).size,0)
  assert.throws(()=>api.calendarFile(new Map(),'original'),/access required/)
  const saved=api.readTimetable('original',{...draft,paid:true,template:sampleCourse()})
  assert.equal(saved.checked['0-0'],true)
  assert.equal(saved.paid,undefined)
  assert.equal(api.makePlan(saved).size,0)
  assert(api.makePlan({...draft,plan:'annual'}).size>0)
  assert.equal(api.matchSchedule(Date.UTC(2027,0,1),'2028-02-01','guided',4),null)
  assert.equal(api.recommendProfile({},Date.UTC(2027,0,1),true),null)
})

test('only a successful private response unlocks the plan and errors clear prior access', async () => {
  let reply={data:null}
  const api=loadScripts(scripts,'hasCurated,refreshPaidPlan,makePlan',{
    sessionStorage:{},accountUser:user,testRequested:false,switchingStudent:false,
    accountClient:{rpc: async method=>{
      assert.equal(method,'gategrid_curated_plan')
      return reply
    }}
  })
  assert.equal(await api.refreshPaidPlan('original'),false)
  reply={data:sampleCourse()}
  assert.equal(await api.refreshPaidPlan('original'),true)
  assert(api.makePlan(draft).size>0)
  reply={error:{code:'42501'}}
  assert.equal(await api.refreshPaidPlan('original'),false)
  assert.equal(api.makePlan(draft).size,0)
  assert.equal(api.hasCurated(),false)
})

test('direct setup and saved calendar URLs lead to the paid gate for a free student', () => {
  const hits=[]
  const api=loadScripts(scripts,
    'setup,calendar,init:()=>{profile={user:accountUser,saved:{}};config=draft;paidGate=()=>hits.push(true)}',
    {sessionStorage:{},accountUser:user,switchingStudent:false,hits,draft})
  api.init()
  api.setup('original')
  api.calendar()
  assert.equal(hits.length,2)
})

test('one long task has timed breaks but a single progress checkbox and an unchanged daily limit',()=>{
  const api=loadScripts(scripts,'installCurated,makePlan,sessionRows,timeOf,pauseMinutes',{sessionStorage:{}})
  api.installCurated(sampleCourse())
  const tasks=api.makePlan(draft).get(Date.parse(draft.start))
  const rows=api.sessionRows(tasks)
  const breaks=rows.filter(row=>row.type==='Break')
  assert.equal(tasks.length,1)
  assert.equal(breaks.length,3)
  assert(breaks.every(r=>r.minutes===10))
  assert.equal(rows.filter(r=>r.id&&!r.more).length,1)
  assert.equal(rows.at(-1).startTime+rows.at(-1).minutes,13*60)
  assert.equal(api.timeOf(tasks)+api.pauseMinutes(tasks),240)
  assert.equal(rows[0].part,1)
})

test('a ten-minute break pauses the previous timer without losing its remaining time',()=>{
  const api=loadScripts(['content/curated','planner/schedule','planner/focus'],
    'takeStudyBreak, get:()=>focusSession,init:()=>{focusSession=newFocus(25);focusSession.remaining=90000;storeFocus=()=>{};openFocus=()=>{}}')
  api.init()
  api.takeStudyBreak()
  const rest=api.get()
  assert.equal(rest.minutes,10)
  assert.equal(rest.rest,true)
  assert.equal(rest.resume.remaining,90000)
  assert.equal(rest.resume.deadline,0)
})

test('revision stays locked for saved, imported, suggested and legacy calendars without its own purchase', async()=>{
  let data=null
  const api=loadScripts(scripts,
    'hasPlanAccess,refreshPaidPlan,installCurated,studySequence,readTimetable,makePlan,calendarFile,recommendProfile',{
      sessionStorage:{},accountUser:user,testRequested:false,switchingStudent:false,
      accountClient:{rpc:async method=>{
        assert.equal(method,'gategrid_revision_plan')
        return {data}
      }}
    })
  const saved=api.readTimetable('revision',{...draft,plan:'revision',paid:true,template:sampleRevision()})
  assert.equal(saved.paid,undefined)
  assert.equal(saved.template,undefined)
  api.installCurated(sampleCourse())
  assert.equal(api.hasPlanAccess('revision'),false)
  assert.equal(api.makePlan(saved).size,0)
  assert.equal(api.studySequence('revision').length,0)
  assert.equal(api.makePlan({...saved,version:1}).size,0)
  assert.throws(()=>api.calendarFile(new Map(),'revision'),/access required/)
  assert.equal(api.recommendProfile({stage:'Revision'},Date.parse(draft.start)).locked,true)
  data=sampleRevision()
  assert.equal(await api.refreshPaidPlan('revision'),true)
  assert.equal(api.makePlan(saved).size,31)
  data=null
  assert.equal(await api.refreshPaidPlan('revision'),false)
  assert.equal(api.makePlan(saved).size,0)
  assert.equal(api.hasPlanAccess('original'),true)
})

test('direct revision setup and saved calendar both show the revision payment gate',()=>{
  const hits=[]
  const api=loadScripts(scripts,
    'setup,calendar,init:()=>{profile={user:accountUser,saved:{}};config={plan:"revision"};paidGate=plan=>hits.push(plan)}',
    {sessionStorage:{},accountUser:user,switchingStudent:false,hits})
  api.init()
  api.setup('revision')
  api.calendar()
  assert.deepEqual(hits,['revision','revision'])
})

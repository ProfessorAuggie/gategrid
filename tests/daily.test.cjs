const test = require('node:test')
const assert = require('node:assert/strict')
const {loadScripts} = require('./helpers.cjs')

const day = 86400000
const minute = 60000
const today = Date.parse('2028-02-28')
const plain = value=>JSON.parse(JSON.stringify(value))

function setup() {
  const localStorage = {getItem(name){return this[name] || null}}
  const state = {}
  const api = loadScripts([
    'content/subjects','content/syllabus','content/schedules','content/curated',
    'study/activity','study/daily','study/dashboard','planner/calendar','planner/templates',
    'planner/schedule','planner/weekly','planner/study-time','progress'
  ],`readDailyGoals,dailyExam,dailyExamLabel,dailyFocus,readGuestStudy,readProgress,saveStudy,
     dashboardTimetable,studyWeekTime,makePlan,sessionRows,pauseMinutes,
     account:save=>{profile={user:accountUser,saved:{},sync:{save}}}`,
  {state,localStorage,sessionStorage:{},accountUser:{id:'student'},switchingStudent:false,
    key:(i,j,k)=>'item-'+i+'-'+j+'-'+k})
  return {api,state,localStorage}
}

test('the countdown follows local calendar days through leap day, exam day and the day after',()=>{
  const {api} = setup()
  const goals = {exam:'2028-03-01'}
  const label = date=>api.dailyExamLabel(api.dailyExam(date,goals))
  assert.equal(label(today),'2 days')
  assert.equal(label(today+day),'1 day')
  assert.equal(label(today+2*day),'Exam today')
  assert.equal(label(today+3*day),'Date passed')
  assert.equal(api.dailyExam(Date.parse('2027-12-31'),{exam:'2028-01-01'}).days,1)
})

test('only explicit dates start a countdown, with a separate label for 1 February planning estimates',()=>{
  const {api} = setup()
  const details = {target_year:2029}
  const plan = {mode:'start',finish:'2029-01-31',exam:'2029-02-01'}
  assert.equal(api.dailyExam(today,null,details,plan).date,null)
  assert.equal(api.dailyExamLabel(api.dailyExam(today,null,details)),'Set a date')
  plan.mode = 'exam'
  const estimated = api.dailyExam(today,null,details,plan)
  assert.equal(estimated.source,'estimate')
  assert.equal(api.dailyExamLabel(api.dailyExam(estimated.date,null,details,plan)),'Today')
  details.exam_date = '2029-02-10'
  assert.equal(api.dailyExam(today,null,details,plan).source,'profile')
  const override = api.dailyExam(today,{exam:'2028-03-08'},details,plan)
  assert.equal(override.source,'dashboard')
  assert.equal(override.automatic.date,'2029-02-10')
  assert.equal(override.days,9)
  details.exam_date = '2027-02-10'
  plan.exam = '2029-02-09'
  assert.equal(api.dailyExam(today,null,details,plan).source,'timetable')
})

test('the dashboard, timer and weekly report agree on custom study windows and planned pauses',()=>{
  const {api} = setup()
  const slots = [[],...Array.from({length:5},()=>[[480,720]]),[]]
  const custom = [[],[[480,570],[1020,1110]],...slots.slice(2)]
  const draft = {plan:'intensive',version:2,mode:'start',start:'2028-02-28',hours:4,
    time:'08:00',week:[1,2,3,4,5],slots,specialWeeks:{'2028-02-28':custom},
    pauseFrom:'2028-02-29',pauseTo:'2028-02-29',checked:{}}
  const days = api.makePlan(draft)
  const tasks = days.get(today)
  const net = api.sessionRows(tasks).filter(t=>t.type!=='Break').reduce((sum,t)=>sum+t.minutes,0)
  const week = api.studyWeekTime(today,null,null,days)
  const personal = {minutes:25}
  assert.equal(net+api.pauseMinutes(tasks),180)
  assert.equal(api.dailyFocus(today,days,personal).minutes,net)
  assert.equal(week[0].planned,net*minute)
  assert.equal(api.dailyFocus(today+day,days,personal).percent,null)
  assert.equal(api.dailyFocus(today+2*day,days,personal).minutes,210)
  assert.equal(api.dailyFocus(today+6*day,days,personal).label,'No tasks today')
  assert.equal(api.dailyFocus(today,new Map([[today,[{minutes:0}]]]),personal).label,'Untimed tasks')
})

test('time credit includes a running timer and excludes other dates, with no early success or goal overflow',()=>{
  const {api} = setup()
  const history = {days:{'2028-02-27':5*minute,'2028-02-28':12*minute}}
  const goals = {minutes:25}
  const live = ms=>({days:{'2028-02-28':ms}})
  const current = ms=>api.dailyFocus(today,null,goals,history,live(ms))
  assert.deepEqual(plain(current(0)),{minutes:25,actual:12*minute,label:'13m left',percent:48})
  assert.equal(current(13*minute-1).percent,99)
  assert.equal(current(13*minute-1).label,'1m left')
  assert.equal(current(13*minute).label,'Goal reached')
  assert.equal(current(35*minute).percent,100)
  assert.equal(current(35*minute).actual,47*minute)
  assert.equal(api.dailyFocus(today+day,null,goals,history).percent,0)
  assert.equal(api.dailyFocus(today,null,null,history).percent,null)
})

test('unavailable paid schedules never contribute a time goal or lesson data',()=>{
  const {api} = setup()
  for (const plan of ['revision','original']) {
    const timetable = api.dashboardTimetable({plan})
    assert.equal(timetable.days,undefined)
    assert.equal(api.dailyFocus(today,timetable.days,{}).minutes,0)
    assert.equal(api.dailyFocus(today,timetable.days,{minutes:60}).minutes,60)
  }
})

test('personal goals persist in guest and account snapshots independently of profile or timetable',()=>{
  const {api,state,localStorage} = setup()
  const guest = {exam:'2029-02-11',minutes:90}
  state.dailyGoals = guest
  api.saveStudy()
  assert.deepEqual(plain(api.readGuestStudy().dailyGoals),guest)
  let snapshot
  api.account(data=>{snapshot=plain(data)})
  state.dailyGoals = {exam:'2028-03-09',minutes:50}
  api.saveStudy()
  assert.deepEqual(plain(api.readProgress(snapshot).study.dailyGoals),state.dailyGoals)
  assert.equal(snapshot.active,null)
  assert.deepEqual(snapshot.saved,{})
  delete state.dailyGoals
  api.saveStudy()
  assert.equal(api.readProgress(snapshot).study.dailyGoals,undefined)
  assert.deepEqual(JSON.parse(localStorage.gategrid).dailyGoals,guest)
})

test('damaged settings cannot inject dates, inflate time or discard unrelated progress',()=>{
  const {api} = setup()
  for (const dailyGoals of [null,[],{minutes:0},{minutes:'60'},{minutes:12.4},{minutes:1441},
    {exam:'2029-02-29'},{exam:'<b>2028-03-02</b>'},{exam:'2028-01-01T00:00:00Z'}]) {
    const {study} = api.readProgress({schema:1,study:{dailyGoals,score0:'3 / 3'},saved:{},active:null})
    assert.equal(study.dailyGoals,undefined)
    assert.equal(study.score0,'3 / 3')
  }
  assert.deepEqual(plain(api.readDailyGoals({minutes:25,exam:'wrong',extra:42})),{minutes:25})
  assert.deepEqual(plain(api.readDailyGoals({exam:'2028-02-29',minutes:-1})),{exam:'2028-02-29'})
})

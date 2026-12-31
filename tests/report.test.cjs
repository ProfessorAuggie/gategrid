const test = require('node:test')
const assert = require('node:assert/strict')
const {loadScripts} = require('./helpers.cjs')

const minute = 60000
const day = 86400000
const start = Date.parse('2026-12-28')
const date = n=>new Date(start+n*day).toISOString().slice(0,10)
const plain = value=>JSON.parse(JSON.stringify(value))

function setup() {
  const state = {}
  const localStorage = {getItem(key){return this[key] || null}}
  const api = loadScripts([
    'content/subjects','content/syllabus','content/schedules','content/curated',
    'study/library','study/activity','study/reviews','study/report','study/dashboard',
    'planner/templates','planner/schedule','planner/weekly','planner/calendar','planner/study-time','progress'
  ],`reportWeek,reportFocus,reportGraph,readActivity,readProgress,readGuestStudy,quiz,recordActivity,
     dashboardTimetable,clock:t=>{todayUTC=()=>t},
     account:save=>{profile={user:accountUser,saved:{},sync:{save}}}`,
  {state,sessionStorage:{},localStorage,accountUser:{id:'student'},switchingStudent:false,
    page:'setup',key:(i,j,k)=>'item-'+i+'-'+j+'-'+k,show:()=>{},celebrate:()=>{},$:()=>null})
  api.clock(start)
  return {api,state}
}

test('weekly totals include live time, stop at today and compare the same weekdays across a new year',()=>{
  const {api} = setup()
  const days = {[date(-7)]:80*minute,[date(-4)]:40*minute,[date(-3)]:510*minute,
    [date(0)]:45*minute,[date(3)]:15*minute,[date(5)]:80*minute,[date(7)]:130*minute}
  const schedule = new Map([[start,[{id:'a',minutes:50},{id:'b',minutes:60}]],
    [start+6*day,[{id:'c',minutes:30}]]])
  const week = api.reportWeek(start,start+3*day,{studyTime:{days}},{days:{[date(3)]:90000}},schedule)
  assert.equal(week.actual,61.5*minute)
  assert.equal(week.previous,120*minute)
  assert.equal(week.planned,140*minute)
  assert.equal(week.days[5].actual,0)
  assert.equal(week.days[6].planned,30*minute)
  assert.equal(week.upcoming,1)
  const graph = api.reportGraph(week,start+3*day)
  assert.equal(graph.graph.match(/class="focusDot"/g).length,4)
  assert.equal(graph.graph.match(/class="goalDot"/g).length,7)
  assert.match(graph.comparison,/less focus.*same days/)
})

test('completion dates, current schedule, overdue tasks and future work have separate totals',()=>{
  const {api,state} = setup()
  const schedule = new Map(Array.from({length:9},(_,i)=>[start+(i-1)*day,
    [{id:'a'+i,minutes:25},{id:'b'+i,minutes:45}]]))
  api.recordActivity('task:intensive:a0',true)
  api.recordActivity('task:intensive:a1',true)
  api.recordActivity('review:item-0-0-0',true)
  api.clock(start+day)
  api.recordActivity('item-0-0-0',true)
  const week = api.reportWeek(start,start+2*day,state,null,schedule,{a0:true,a1:true,a3:true})
  assert.equal(week.completed,2)
  assert.equal(week.activeDays,2)
  assert.equal(week.topics,1)
  assert.equal(week.reviews,1)
  assert.equal(week.finished,2)
  assert.equal(week.overdue,3)
  assert.deepEqual(plain(week.pending),[{date:start,count:1,minutes:45},{date:start+day,count:2,minutes:70}])
  assert.equal(week.openToday,1)
  assert.equal(week.upcoming,8)
  assert.equal(week.assigned,week.finished+week.overdue+week.openToday+week.upcoming)
  assert.equal(api.reportFocus(week).date,start)
  api.recordActivity('item-0-0-0',false)
  assert.equal(api.reportWeek(start,start+2*day,state).activeDays,1)
})

test('each weekly score uses the latest attempt per subject and independent guest dates survive reload',()=>{
  const {api} = setup()
  api.quiz(1,3,2)
  api.quiz(1,3,0)
  api.quiz(0,3,1)
  api.clock(start+6*day)
  api.quiz(0,3,3)
  api.clock(start+7*day)
  api.quiz(1,3,2)
  const saved = api.readGuestStudy()
  const week = api.reportWeek(start,start+7*day,saved)
  assert.deepEqual(plain(week.results),[{i:1,score:0,date:start},{i:0,score:3,date:start+6*day}])
  assert.equal(week.quizzes,3)
  assert.equal(week.questions,6)
  assert.equal(week.correct,3)
  assert.equal(week.accuracy,50)
  assert.equal(api.reportFocus(week).quiz,1)
  assert.equal(api.reportWeek(start+7*day,start+7*day,saved).accuracy,67)
  assert.equal(api.reportWeek(start,start,saved).accuracy,17)
  assert.equal(saved.score1,'2 / 3')
})

test('saved account activity keeps the new score after a same-day retry without another streak credit',()=>{
  const {api} = setup()
  let snapshot
  api.account(data=>{snapshot=plain(data)})
  api.quiz(0,3,1)
  api.quiz(0,3,2)
  const {study} = api.readProgress(snapshot)
  assert.deepEqual(plain(study.activity.days),{[date(0)]:[0,0,1]})
  assert.deepEqual(plain(study.activity.scores),{[date(0)]:{0:2}})
  assert.equal(api.reportWeek(start,start,study).accuracy,67)
})

test('older quiz activity stays visible without attributing undated or malformed results',()=>{
  const {api} = setup()
  for (const results of [undefined,[],{0:'3'},{1:-1},{2:4},{3:0.5},{99:2},{0:1,1:2},{bad:1}]) {
    const activity = {days:{[date(0)]:[1,0,1],[date(1)]:[0,1,0]},
      scores:{[date(0)]:results,[date(1)]:{0:2},[date(2)]:{0:1},bad:{1:3}}}
    const {study} = api.readProgress({schema:1,study:{score0:'3 / 3',activity},active:null,saved:{}})
    const week = api.reportWeek(start,start+5*day,study)
    assert.equal(week.unscored,1)
    assert.equal(week.quizzes,1)
    assert.equal(week.accuracy,null)
    assert.equal(study.activity.scores,undefined)
    assert.equal(study.score0,'3 / 3')
  }
})

test('an empty report has no fabricated goals or quiz marks, including for locked paid courses',()=>{
  const {api} = setup()
  for (const plan of [null,'original','revision']) {
    const timetable = api.dashboardTimetable(plan?{plan,checked:{}}:null)
    const week = api.reportWeek(start,start,{},null,timetable.days)
    assert.equal(week.accuracy,null)
    assert.equal(week.days[0].planned,null)
    assert.equal(week.pending.length,0)
    assert.equal(api.reportFocus(week).href,'#syllabus')
    const {graph} = api.reportGraph(week,start)
    assert.doesNotMatch(graph,/goalLine|NaN|Infinity/)
  }
})

test('next-week suggestions respond to topics, quiz scores, reviews and missed targets',()=>{
  const {api,state} = setup()
  const focus = plan=>api.reportFocus(api.reportWeek(start,start+7*day,state,null,plan,{a:true}))
  api.recordActivity('task:intensive:a',true)
  assert.equal(focus(new Map([[start,[{id:'a',minutes:50}]]])).href,'#calendar')
  api.recordActivity('item-0-0-0',true)
  assert.equal(focus().href,'#practice')
  api.quiz(2,3,0)
  assert.equal(focus().quiz,2)
  api.quiz(2,3,3)
  assert.equal(focus().href,'#reviews')
})

test('a missed checklist item without a duration gets a usable recommendation',()=>{
  const {api} = setup()
  const days = new Map([[start,[{id:'weekly-0',minutes:0}]]])
  const advice = api.reportFocus(api.reportWeek(start,start+day,{},null,days))
  assert.equal(advice.date,start)
  assert.match(advice.text,/Finish the 1 remaining task from 28 Dec/)
  assert.doesNotMatch(advice.text,/Set aside|next day/)
})

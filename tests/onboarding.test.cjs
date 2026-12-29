const test = require('node:test')
const assert = require('node:assert/strict')
const { loadScripts, sampleCourse, sampleRevision } = require('./helpers.cjs')

const modules = [
  'content/subjects','content/schedules','content/curated','planner/templates',
  'planner/schedule','planner/calendar','planner/personalize','profile','progress','onboarding','insights'
]
const api = loadScripts(modules,
  'installRevision,installCurated,studentQuestions,profileDraft,stageFor,planningDeadline,recommendProfile,allocateTime,makePlan,readTimetable,profileDisplay,iso',
  {sessionStorage:{}})
const today = Date.parse('2027-01-01')

test('the first profile suggests planner settings, then preserves cleared answers', () => {
  const user = {user_metadata:{name:'  Test   Student '}}
  const timetable = {hours:4.5,time:'11:00',mode:'exam',exam:'2028-02-04',week:[1,2,3]}
  const draft = api.profileDraft(user,null,timetable,'basics',38)
  assert.equal(draft.full_name,'Test Student')
  assert.equal(draft.coverage,38)
  assert.equal(draft.stage,'Intermediate')
  assert.equal(draft.target_year,2028)
  assert.equal(draft.study_hours,4.5)
  const saved = {...draft,onboarded:true,coverage:null,exam_date:null,study_hours:null}
  const edit = api.profileDraft(user,saved,timetable,'revision',45)
  assert.equal(edit.coverage,null)
  assert.equal(edit.exam_date,null)
  assert.equal(edit.study_hours,null)
  assert.equal(api.studentQuestions(edit).length,5)
})

test('explicit preparation level wins over reported coverage and all five plans are available', () => {
  assert.equal(api.stageFor({coverage:0}),'beginner')
  assert.equal(api.stageFor({coverage:50}),'basics')
  assert.equal(api.stageFor({coverage:99}),'revision')
  assert.equal(api.recommendProfile({stage:'Revision',coverage:10},today).plan,'revision')
  assert.equal(api.recommendProfile({stage:'Intermediate',study_hours:7},today).plan,'intensive')
  assert.equal(api.recommendProfile({stage:'Intermediate',study_hours:5},today).plan,'structured')
  assert.equal(api.recommendProfile({},today).plan,'annual')
  assert.equal(api.recommendProfile({},today,true),null)
  api.installCurated(sampleCourse())
  assert.equal(api.recommendProfile({},today,true).plan,'original')
  api.installCurated(null)
})

test('a planning estimate is distinguished from the confirmed date and respects the deadline', () => {
  const profile = {target_year:2028,stage:'Beginner'}
  const choice = api.recommendProfile(profile,today)
  assert.equal(choice.deadline,'2028-02-01')
  assert.equal(choice.tentative,true)
  assert.equal(profile.exam_date,undefined)
  const confirmed = api.recommendProfile({...profile,exam_date:'2028-02-10'},today)
  assert.equal(confirmed.tentative,false)
  assert.equal(confirmed.settings.exam,'2028-02-10')
  assert.equal(api.planningDeadline({target_year:2026},today),'')
  assert.equal(api.recommendProfile({exam_date:'2027-01-02'},today),null)
})

test('rest days and the entire break survive reload and keep the exam free', () => {
  api.installRevision(sampleRevision())
  const options = {stage:'Revision',study_hours:5,start_time:'16:30',exam_date:'2027-02-01',
    study_days:[1,2,3,4,5,6],pause_from:'2027-01-11',pause_to:'2027-01-13',weak_subjects:[4]}
  const result = api.recommendProfile(options,today)
  const saved = {version:2,plan:result.plan,...result.settings,checked:{'day-1':true}}
  const restored = api.readTimetable(result.plan,JSON.parse(JSON.stringify(saved)))
  assert.deepEqual(Array.from(restored.focus),[4])
  assert.equal(restored.checked['day-1'],true)
  const days = api.makePlan(restored)
  assert.equal(days.size,23)
  for (const date of days.keys()) {
    assert.notEqual(new Date(date).getUTCDay(),0)
    assert.ok(api.iso(date)<'2027-01-11' || api.iso(date)>'2027-01-13')
    assert.ok(api.iso(date)<'2027-02-01')
  }
  assert.equal(api.recommendProfile({...options,pause_from:'2027-01-01',pause_to:'2027-01-31'},today),null)
})

test('weak subjects receive more flexible minutes, while full mocks and total hours stay fixed', () => {
  const tasks = [{id:'1-a',refs:[[4,0]]},{id:'1-b',subject:2},{id:'1-mock',type:'Test'}]
  api.allocateTime(tasks,300,480,[4])
  assert.ok(tasks[0].minutes > tasks[1].minutes)
  assert.equal(tasks[2].minutes,180)
  assert.equal(tasks[2].startTime,600)
  assert.equal(tasks.reduce((n,t)=>n+t.minutes,0),300)
})

test('skipping questions does not manufacture scores and the number zero is preserved', () => {
  class SampleForm {
    constructor(values) { this.values = values }
    get(key) { return this.values[key] ?? null }
    getAll(key) { return this.values[key] || [] }
  }
  const {answersFromForm} = loadScripts(modules,'answersFromForm',{sessionStorage:{},FormData:SampleForm})
  const basic = answersFromForm({full_name:' Sam '})
  assert.equal(basic.full_name,'Sam')
  assert.equal(basic.coverage,null)
  assert.equal(basic.mock_marks,null)
  assert.equal(basic.study_days,null)
  const scores = answersFromForm({full_name:'Sam',mock_marks:'0',coverage:'0',subject_4:'Weak',rest:['0']})
  assert.equal(api.profileDisplay('mock_marks',scores.mock_marks),'0 / 100')
  assert.equal(api.profileDisplay('coverage',scores.coverage),'0%')
  assert.equal(api.profileDisplay('weak_subjects',scores.weak_subjects),'Algorithms')
  assert.deepEqual(Array.from(scores.study_days),[1,2,3,4,5,6])
})

test('student preview never writes answers to the real profile', async () => {
  const storage = new Map()
  const context = {profile:{preview:true},accountUser:{id:'owner'},switchingStudent:false,
    sessionStorage:{setItem:(key,value)=>storage.set(key,value)}}
  const {storeAnswers} = loadScripts(['onboarding'],'storeAnswers',context)
  await storeAnswers({full_name:'Practice'})
  assert.equal(JSON.parse(storage.get('gategridTestDetails-owner')).full_name,'Practice')
  assert.equal(storage.size,1)
})

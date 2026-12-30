const test = require('node:test')
const assert = require('node:assert/strict')
const {loadScripts} = require('./helpers.cjs')

function dashboard(state = {}) {
  const {outline} = loadScripts(['content/syllabus'],'outline')
  const counts = outline.map(rows=>rows.flat().length)
  const key = (i,j,k) => 'item-' + i + '-' + j + '-' + k
  const done = i => outline[i].reduce((n,row,j)=>n+row.filter((_,k)=>state[key(i,j,k)]).length,0)
  return loadScripts(
    ['content/subjects','content/schedules','content/curated','study/learn','study/dashboard',
      'planner/templates','planner/weekly','planner/schedule','planner/plan-preview','planner/calendar'],
    'studySummary, matchesProgress, dashboardTimetable, nextLessonLink, syllabusPercent, makePlan',
    {state, outline, counts, key, done, pct:i=>Math.floor(100*done(i)/counts[i]),
      total:counts.reduce((a,b)=>a+b), sessionStorage:{}}
  )
}

test('the Progress tab distinguishes unchecked topics, unattempted quizzes and zero scores', () => {
  const state = {}
  const {studySummary,matchesProgress,syllabusPercent} = dashboard(state)
  const start = studySummary()
  assert.equal(start.rows.length,11)
  assert.equal(start.topics,0)
  assert.equal(start.quizzes,0)
  assert.equal(syllabusPercent(start.topics),0)
  assert.ok(start.rows.every(row=>matchesProgress(row,'new') && matchesProgress(row,'untaken')))
  Object.assign(state,{'item-0-0-0':true,score0:'0 / 3',score1:'3 / 3',score2:'invalid'})
  const edited = studySummary()
  assert.equal(edited.topics,1)
  assert.equal(syllabusPercent(edited.topics),1)
  assert.equal(edited.subjectsDone,0)
  assert.equal(edited.quizzes,2)
  assert.equal(edited.correct,3)
  assert.ok(matchesProgress(edited.rows[0],'started'))
  assert.equal(edited.rows.filter(row=>matchesProgress(row,'review')).length,1)
  assert.equal(edited.rows.filter(row=>matchesProgress(row,'untaken')).length,9)
  state.score0 = '3 / 3'
  assert.equal(studySummary().correct,6)
  assert.equal(studySummary().quizzes,2)
  assert.equal(studySummary().rows.filter(row=>matchesProgress(row,'review')).length,0)
})

test('resuming skips completed lessons and switches to practice after the last topic', () => {
  const {outline} = loadScripts(['content/syllabus'],'outline')
  const state = {}
  const {studySummary,nextLessonLink,syllabusPercent,matchesProgress} = dashboard(state)
  assert.equal(nextLessonLink().href,'#lesson-0-0')
  outline[0][0].forEach((_,k)=>{ state['item-0-0-'+k] = true })
  assert.equal(nextLessonLink().href,'#lesson-0-1')
  outline.forEach((rows,i)=>rows.forEach((row,j)=>row.forEach((_,k)=>{
    state['item-'+i+'-'+j+'-'+k] = true
  })))
  const full = studySummary()
  assert.equal(full.topics,156)
  assert.equal(syllabusPercent(full.topics),100)
  assert.equal(full.subjectsDone,11)
  assert.ok(full.rows.every(row=>matchesProgress(row,'completed')))
  assert.equal(nextLessonLink().href,'#practice')
  state['item-4-0-0'] = false
  assert.equal(nextLessonLink().href,'#lesson-4-0')
  assert.equal(studySummary().subjectsDone,10)
})

test('timetable totals use the active schedule and never count inaccessible or obsolete tasks', () => {
  const {dashboardTimetable,makePlan} = dashboard()
  assert.equal(dashboardTimetable(null).href,'#plans')
  for (const plan of ['revision','original']) {
    const locked = dashboardTimetable({plan,checked:{'0-learn':true}})
    assert.equal(locked.href,'#setup/'+plan)
    assert.equal(locked.date,undefined)
    assert.doesNotMatch(locked.detail,/tasks/)
  }
  const schedule = {plan:'intensive',version:2,start:'2027-01-04',time:'08:00',
    week:[1,2,3,4,5],hours:4,checked:{obsolete:true}}
  const tasks = [...makePlan(schedule).values()].flat()
  schedule.checked[tasks[0].id] = true
  const active = dashboardTimetable(schedule)
  assert.equal(active.href,'#calendar')
  assert.equal(active.detail,'1 of '+tasks.length+' tasks done')
  assert.ok(Number.isFinite(active.date))
  tasks.forEach(task=>{schedule.checked[task.id] = true})
  assert.equal(dashboardTimetable(schedule).date,undefined)
})

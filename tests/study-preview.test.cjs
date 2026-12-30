const test = require('node:test')
const assert = require('node:assert/strict')
const {loadScripts,sampleCourse,sampleRevision} = require('./helpers.cjs')

const api = loadScripts([
  'content/subjects','content/schedules','content/curated','planner/templates','planner/weekly',
  'planner/schedule','planner/plan-preview','planner/calendar','planner/personalize'
], 'sampleWeek,sessionRows,installRevision,installCurated,nextStudy,makePlan,mondayOf,weekLabel,calendarFile', {sessionStorage:{},TextEncoder})
const start='2028-02-27'

test('all three free previews follow the planner across the leap day and include real breaks',()=>{
  for(const plan of ['intensive','structured','annual']){
    const week=api.sampleWeek(plan,start)
    assert.equal(week.length,7)
    assert.equal(week[2][0],Date.parse('2028-02-29'))
    const rows=api.sessionRows(week[0][1])
    assert.equal(rows[0].startTime,480)
    assert.ok(rows.some(r=>r.type==='Break' && r.minutes===10))
  }
})

test('a custom sample exports one week with the selected hours and ten-minute breaks',()=>{
  const week=api.sampleWeek('structured',start,3.5,'16:30')
  for(const [,tasks] of week){
    const rows=api.sessionRows(tasks)
    assert.equal(rows[0].startTime,990)
    assert.equal(rows.at(-1).startTime+rows.at(-1).minutes,1200)
    assert.equal(rows.filter(row=>row.type==='Break' && row.minutes===10).length,3)
  }
  const ics=api.calendarFile(new Map(week),'structured').replace(/\r\n /g,'')
  assert.equal(ics.match(/BEGIN:VEVENT/g).length,7)
  assert.match(ics,/DTSTART:20280227T163000/)
  assert.match(ics,/DTEND:20280304T200000/)
  assert.match(ics,/10-minute break/)
  assert.equal(api.sampleWeek('structured',start,3.5,'21:00').length,0)
})

test('a plan preview never includes private study sessions even on an unlocked account',()=>{
  api.installCurated(sampleCourse())
  api.installRevision(sampleRevision())
  for(const id of ['original','revision','missing','__proto__','constructor'])
    assert.equal(api.sampleWeek(id,start).length,0)
})

test('continue prefers today, then overdue work, then future previews and handles completion',()=>{
  const schedule={version:2,mode:'start',start,plan:'structured',hours:5,time:'08:00',week:[1,2,3,4,5],checked:{}}
  const days=[...api.makePlan(schedule)]
  const today=days[1][0]
  const tasks=days.flatMap(([,tasks])=>tasks)
  assert.equal(api.nextStudy(schedule,today).next.date,today)
  for(const task of days[1][1]) schedule.checked[task.id]=true
  assert.equal(api.nextStudy(schedule,today).next.date,days[0][0])
  for(const task of days[0][1]) schedule.checked[task.id]=true
  assert.equal(api.nextStudy(schedule,today).next.date,days[2][0])
  delete schedule.checked[tasks[0].id]
  for(const task of tasks.slice(1)) schedule.checked[task.id]=true
  assert.equal(api.nextStudy(schedule,today).next.date,days[0][0])
  schedule.checked[tasks[0].id]=true
  const result=api.nextStudy(schedule,today)
  assert.equal(result.complete,tasks.length)
  assert.equal(result.total,tasks.length)
  assert.equal(result.next,undefined)
})

test('weekly view uses Monday through Sunday across month and year boundaries',()=>{
  const jan=Date.parse('2027-01-01')
  assert.equal(api.weekLabel(api.mondayOf(jan)),'28 Dec – 3 Jan')
  assert.equal(api.weekLabel(api.mondayOf(Date.parse('2027-01-10'))),'4 – 10 Jan')
})

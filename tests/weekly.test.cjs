const test = require('node:test')
const assert = require('node:assert/strict')
const { loadScripts, sampleCourse, sampleRevision } = require('./helpers.cjs')

const modules = [
  'content/subjects','content/schedules','content/curated','planner/templates',
  'planner/weekly','planner/availability','planner/schedule','planner/calendar',
  'planner/personalize','progress','profile','onboarding','insights'
]
const api = loadScripts(modules,
  'makePlan, readTimetable, sessionRows, slotsOn, slotSettings, checkedWeek, weekTotal, iso, ' +
  'calendarFile, fitStudyWindows, recommendProfile, profileDisplay, installCurated, installRevision, studyDates',
  {sessionStorage:{},TextEncoder})
api.installRevision(sampleRevision())
const usual = [[],[[370,445],[1115,1206]],[[1159,1260]],[],[[540,615]],[],[[990,1200]]]
const off = () => Array.from({length:7},()=>[])
const draft = {version:2,plan:'revision',start:'2027-01-04',...api.slotSettings(usual)}
const monday = Date.parse(draft.start)
const day = 86400000

test('the profile and recommendation use actual weekdays and minutes', () => {
  const pick = api.recommendProfile({weekly_slots:usual,stage:'Revision'},monday-day)
  assert.equal(pick.start,monday)
  assert.equal(pick.settings.time,'06:10')
  assert.deepEqual(Array.from(pick.settings.week),[1,2,4,6])
  assert.equal(api.weekTotal(usual),'9h 12m')
  assert.match(api.profileDisplay('weekly_slots',usual),/Mon 6:10 am–7:25 am, 6:35 pm–8:06 pm/)
})

test('per-day times are sorted and incomplete, overlapping or reversed times are rejected', () => {
  const slots = off()
  assert.ok(api.checkedWeek(slots).error)
  assert.ok(api.checkedWeek(slots,true).slots)
  slots[1] = [[1301,1440],[335,451]]
  assert.equal(api.checkedWeek(slots).slots[1][0][0],335)
  for (const pair of [[450,510],[410,405],[null,550],[510,513],[1400,1441]]) {
    slots[1] = [[335,451],pair]
    assert.ok(api.checkedWeek(slots).error)
    assert.equal(api.makePlan({...draft,slots}).size,0)
  }
})

test('an exception can replace one week or take it off, with pauses taking priority', () => {
  const changed = off()
  changed[0] = [[1395,1440]]
  changed[3] = [[357,432]]
  const saved = {...draft,checked:{'0-learn':true},
    specialWeeks:{'2027-01-11':changed,'2027-01-18':off()},
    pauseFrom:'2027-01-13',pauseTo:'2027-01-13'}
  const restored = api.readTimetable('revision',JSON.parse(JSON.stringify(saved)))
  const calendar = api.makePlan(restored)
  assert.equal(restored.checked['0-learn'],true)
  assert.equal(calendar.has(monday+7*day),false)
  assert.equal(calendar.has(monday+9*day),false)
  assert.equal(calendar.get(monday+13*day)[0].startTime,1395)
  assert.equal(calendar.has(monday+14*day),false)
  assert.equal(calendar.get(monday+21*day)[0].startTime,370)
  assert.match(api.calendarFile(calendar,'revision'),/DTSTART:20270117T231500\r\nDTEND:20270118T000000/)
  assert.throws(()=>api.readTimetable('revision',{...saved,specialWeeks:{'2027-01-12':changed}}))
})

test('all courses stay inside the chosen windows and keep a single final checkbox for each task', () => {
  assert.equal(api.makePlan({...draft,plan:'original'}).size,0)
  api.installCurated(sampleCourse())
  for (const plan of ['revision','intensive','structured','annual','original']) {
    const calendar = api.makePlan({...draft,plan})
    assert.ok(calendar.size)
    for (const [date,tasks] of calendar) {
      if (!tasks.length) continue
      const slots = api.slotsOn(draft,date)
      const ends = slots.map(([start])=>start)
      const rows = api.sessionRows(tasks)
      for (const row of rows) {
        if (row.startTime===undefined) continue
        assert.equal(row.startTime,ends[row.windowIndex])
        assert.ok(row.minutes>0)
        ends[row.windowIndex] += row.minutes
        assert.ok(ends[row.windowIndex]<=slots[row.windowIndex][1])
        if (row.type==='Break') assert.equal(row.minutes,10)
      }
      if (!tasks.some(t=>t.group==='Final day')) assert.deepEqual(ends,slots.map(pair=>pair[1]))
      for (const task of tasks) assert.equal(rows.filter(r=>r.id===task.id && !r.more).length,1)
    }
  }
})

test('export leaves gaps free and assigns a unique UID to each session', () => {
  const calendar = api.makePlan(draft)
  const first = calendar.get(monday)
  const file = api.calendarFile(new Map([[monday,first]]),'revision')
  assert.equal((file.match(/BEGIN:VEVENT/g)||[]).length,2)
  assert.equal(new Set(file.match(/^UID:.+/gm)).size,2)
  assert.match(file,/DTSTART:20270104T061000\r\nDTEND:20270104T072500/)
  assert.match(file,/DTSTART:20270104T183500\r\nDTEND:20270104T200600/)
  assert.match(file.replace(/\r\n /g,''),/10-minute break/)
})

test('mock exams require a continuous three hours and time for review', () => {
  const makeTasks = ()=>[
    {id:'1-learn',title:'Study',minutes:60},
    {id:'1-mock',title:'Full mock',minutes:180},
    {id:'1-analysis',title:'Review',minutes:150}
  ]
  const long = makeTasks()
  assert.ok(api.fitStudyWindows(long,[[390,450],[930,1140]],[]))
  assert.equal(long[1].spans.length,1)
  assert.equal(long[1].startTime,930)
  assert.equal(long[1].minutes,180)
  assert.ok(long[2].startTime>=1110)
  const split = makeTasks()
  assert.ok(api.fitStudyWindows(split,[[390,530],[960,1100]],[]))
  assert.equal(split[1].title,'Timed practice from a past paper')
})

test('a short day uses nearby capacity and the final checklist stays light', () => {
  const slots = usual.slice()
  slots[1] = [[401,406]]
  const calendar = api.makePlan({...draft,slots})
  assert.equal(calendar.get(monday).length,1)
  assert.equal(calendar.get(monday)[0].minutes,5)
  assert.ok([...calendar.values()].at(-1)[0].minutes<=30)
})

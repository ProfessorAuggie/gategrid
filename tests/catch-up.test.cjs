const test = require('node:test')
const assert = require('node:assert/strict')
const {loadScripts,sampleCourse,sampleRevision} = require('./helpers.cjs')

const modules = ['content/subjects','content/schedules','content/curated','planner/templates',
  'planner/weekly','planner/schedule','planner/calendar','planner/plan-preview','planner/catch-up',
  'planner/reschedule','progress','app-tools','preview']
const api = loadScripts(modules,
  'makePlan,proposeCatchUp,readTimetable,readCatchUp,sessionRows,calendarFile,timetableProgress,'+
  'catchUpWindows,slotSettings,installRevision,installCurated,reminderDays,iso,sameCatchUpSchedule,'+
  'createProgressSync,fitCatchUp,remainingTasks,previewSync',
  {sessionStorage:{getItem:()=>null,setItem(){}},TextEncoder,structuredClone,crypto})

const day = 86400000
const today = Date.parse('2027-01-04')
const draft = (plan='intensive')=>({version:2,plan,mode:'start',start:'2027-01-01',
  week:[0,1,2,3,4,5,6],time:'08:00',hours:5,checked:{}})
const all = days=>Array.from(days.values()).flat()
const ids = days=>all(days).map(t=>t.id).sort()

function checkChanges(config,preview) {
  const original = api.makePlan(config)
  const saved = api.readTimetable(config.plan,JSON.parse(JSON.stringify(preview.next)))
  const days = api.makePlan(saved)
  const progress = api.timetableProgress(days,saved.checked,preview.today)
  assert.deepEqual(ids(days),ids(original))
  assert.equal(new Set(ids(days)).size,ids(days).length)
  assert.equal(preview.pending-preview.moved,progress.pending)
  assert.equal(preview.unplaced.length,progress.pending)
  assert.deepEqual(days.get(preview.finish),original.get(preview.finish))
  assert.equal([...days.keys()].at(-1),preview.finish)
  for (const {date,task} of preview.unplaced)
    assert.ok(days.get(date).some(t=>t.id===task.id))
  const notifications = api.reminderDays(days)
  for (const {date,additions,revised} of preview.changes) {
    assert.deepEqual(days.get(date),revised)
    assert.ok(date>=preview.today && date<preview.finish)
    for (const task of additions) {
      assert.ok(task.movedFrom<preview.today && !config.checked[task.id])
      assert.ok(!days.get(task.movedFrom).some(t=>t.id===task.id))
      assert.ok(Object.values(notifications[api.iso(date)]).some(slot=>slot[1]===task.id))
    }
    const windows = api.catchUpWindows(config,date)
    const rows = api.sessionRows(revised)
    let end = -1
    for (const row of rows) {
      assert.ok(row.startTime>=end)
      end = row.startTime+row.minutes
      assert.ok(windows.some(([a,b])=>row.startTime>=a && end<=b))
      if (row.type==='Break') assert.equal(row.minutes,10)
    }
    for (const task of revised) {
      assert.ok(task.minutes>=Math.ceil(task.originalMinutes/2))
      if (task.id.endsWith('-mock') && task.originalMinutes===180) {
        assert.equal(task.minutes,180)
        assert.equal(task.spans?.length || 1,1)
      }
    }
  }
  assert.ok(api.calendarFile(days,config.plan).includes('END:VCALENDAR'))
  return saved
}

test('three missed days preview without mutation and round-trip through progress, export and reminders',()=>{
  const config = draft()
  const done = api.makePlan(config).values().next().value[0]
  config.checked[done.id] = true
  const before = JSON.stringify(config)
  const preview = api.proposeCatchUp(config,today,500)
  assert.equal(JSON.stringify(config),before)
  assert.ok(preview.moved>0 && preview.changes.length>1)
  assert.equal(preview.moved,preview.pending)
  assert.ok(preview.changes.every(c=>c.date>today))
  const saved = checkChanges(config,preview)
  const complete = api.makePlan(saved).get(today-3*day)
  assert.equal(complete.length,1)
  assert.equal(complete[0].id,done.id)
  assert.equal(complete[0].startTime,done.startTime)
  assert.ok(saved.checked[done.id])
  assert.equal(api.proposeCatchUp(saved,today,500).moved,0)
  assert.equal(api.sameCatchUpSchedule(saved,config),true)
  assert.equal(api.sameCatchUpSchedule(saved,{...config,hours:6}),false)
})

test('respects exact study windows, exam deadline, rest days, special weeks and pauses',()=>{
  const off = Array.from({length:7},()=>[])
  const slots = [[],[[420,505],[750,850]],[[730,880]],[],[[480,680]],[[390,590]],[]]
  const config = {...draft(),mode:'exam',exam:'2027-04-01',...api.slotSettings(slots),
    specialWeeks:{'2027-01-04':off},pauseFrom:'2027-01-11',pauseTo:'2027-01-12'}
  const preview = api.proposeCatchUp(config,today,0)
  assert.ok(preview.moved)
  assert.ok(preview.changes.every(c=>c.date>=Date.parse('2027-01-14')))
  assert.ok(preview.finish<Date.parse(config.exam))
  checkChanges(config,preview)
})

test('use today only before its first window and never change a partially checked destination',()=>{
  const config = draft()
  assert.equal(api.proposeCatchUp(config,today,479).changes[0].date,today)
  assert.ok(api.proposeCatchUp(config,today,480).changes[0].date>today)
  const task = api.makePlan(config).get(today)[0]
  config.checked[task.id] = true
  assert.ok(api.proposeCatchUp(config,today,479).changes[0].date>today)
})

test('a second catch-up preserves earlier history, stable task IDs and completed work',()=>{
  const config = draft('structured')
  const first = api.proposeCatchUp(config,today,470)
  const next = first.next
  const dates = first.changes.map(change=>change.date)
  const done = first.changes[0].revised.at(-1)
  next.checked[done.id] = true
  const later = api.proposeCatchUp(next,dates.at(-1)+day,550)
  assert.ok(later.moved)
  const restored = checkChanges(next,later)
  assert.ok(api.makePlan(restored).get(dates[0]).some(t=>t.id===done.id))
})

test('partial and expired plans leave work pending, with mocks intact and paid access enforced',()=>{
  const config = draft('revision')
  assert.equal(api.proposeCatchUp(config,today,520),null)
  api.installRevision(sampleRevision())
  const preview = api.proposeCatchUp(config,today,520)
  assert.ok(preview.moved && preview.unplaced.length)
  const saved = checkChanges(config,preview)
  assert.doesNotMatch(JSON.stringify(saved.catchUp),/Example|title|subject|minutes/)
  const expired = api.proposeCatchUp(saved,preview.finish,0)
  assert.equal(expired.moved,0)
  assert.equal(expired.unplaced.length,expired.pending)
  api.installRevision(null)
  assert.equal(api.makePlan(saved).size,0)
  assert.equal(api.proposeCatchUp(saved,today,0),null)
  api.installCurated(sampleCourse())
  const original = draft('original')
  const moves = api.proposeCatchUp(original,today,510)
  assert.ok(moves.moved)
  checkChanges(original,moves)
  api.installCurated(null)
  assert.equal(api.makePlan(moves.next).size,0)
})

test('orphan breaks do not start calendar events when a preceding task moves',()=>{
  const tasks = [{id:'test',minutes:50,startTime:480},{id:'checked',title:'Done',group:'Day',
    minutes:15,startTime:540,spans:[{startTime:540,minutes:15,rest:true}]}]
  const remaining = api.remainingTasks(tasks,new Set(['test']))
  assert.equal(api.sessionRows(remaining).length,1)
  assert.equal(tasks[1].spans[0].rest,true)
  const file = api.calendarFile(new Map([[today,remaining]]),'annual')
  assert.ok(file.includes('DTSTART:20270104T090000'))
  assert.ok(!file.includes('10-minute break'))
})

test('invalid date or task data cannot inject tasks or duplicate or remove the originals',()=>{
  const config = draft()
  const days = api.makePlan(config)
  const id = days.get(today)[0].id
  for (const move of [{'2027-02-29':[id]},{'2027-01-05':[id,id]},{'2027-01-05':['<b>']},
    {'2027-01-03':[id]},{'2029-01-01':[id]},{'2027-01-06':['missing']}]) {
    assert.deepEqual(api.makePlan({...config,catchUp:move}),days)
  }
  assert.equal(api.proposeCatchUp({...config,version:1},today,0),null)
})

test('a preview commits once against its revision, and conflicts or failures never retry silently',async()=>{
  let writes = 0
  const responses = [{error:Error('offline')},{data:{revision:'r2'}},{data:null}]
  const events = []
  const client = {from:()=>({
    update(){writes++;return this},eq(){return this},select(){return this},
    maybeSingle:async()=>responses.shift()
  })}
  const sync = api.createProgressSync(client,'uid','r1',event=>events.push(event))
  assert.equal(await sync.commit({},'old'),false)
  await assert.rejects(sync.commit({},'r1'),/offline/)
  assert.equal(sync.dirty(),false)
  await sync.retry()
  assert.equal(writes,1)
  const save = sync.commit({},'r1')
  assert.equal(sync.dirty(),true)
  assert.equal(await sync.commit({},'r1'),false)
  assert.equal(await save,true)
  assert.equal(sync.current('r2'),true)
  assert.equal(await sync.commit({},'r2'),false)
  assert.equal(events.at(-1),'conflict')
  await sync.retry()
  assert.equal(writes,3)
})

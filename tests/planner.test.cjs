const test = require('node:test')
const assert = require('node:assert/strict')
const { loadPlanner } = require('./helpers.cjs')
const {
  makePlan,
  plans,
  calendarFile,
  iso,
  studySequence,
  timeOf,
  sessionRows,
  pauseMinutes,
  template,
  legacyPlan,
  matchSchedule,
  timerText,
  focusRemaining,
  newFocus
} = loadPlanner()

const options = {
  version: 2,
  plan: 'structured',
  start: '2027-02-01',
  mode: 'start',
  hours: 4,
  week: [1, 2, 3, 4, 5, 6, 0],
  time: '08:30'
}
function schedule(changes) {
  return makePlan({ ...options, ...changes })
}

for (const [plan, info] of Object.entries(plans)) {
  test(plan + ' covers the full window and reserves the final checklist', () => {
    const days = schedule({ plan, hours: info.hours })
    const dates = [...days.keys()]
    assert.equal(dates[0], Date.UTC(2027, 1, 1))
    assert.equal(dates.at(-1), Date.UTC(2027, 1 + info.months, 0))
    assert.equal(days.get(dates.at(-1)).length, 3)
    assert.equal(timeOf(days.get(dates.at(-1))), 30)
    const tasks = [...days.values()].flat()
    assert.equal(new Set(tasks.map((t) => t.id)).size, tasks.length)
    assert(tasks.some((t) => t.title === 'Full mock'))
    assert(tasks.filter((t) => t.title === 'Full mock').every((t) => t.minutes === 180))
  })
  test(plan + ' honors chosen weekdays, start time and daily limit', () => {
    for (const hours of [1, 2.5, 4, 8]) {
      const week = [1, 2, 3, 4, 5]
      const days = schedule({ plan, hours, week, mode: 'exam', exam: '2028-03-01' })
      assert(days.size > 0)
      for (const [date, tasks] of days) {
        assert(week.includes(new Date(date).getUTCDay()))
        assert(date < Date.UTC(2028, 2, 1))
        assert(timeOf(tasks) <= hours * 60)
        assert(timeOf(tasks)+pauseMinutes(tasks) <= hours*60)
        let clock = 510
        const rows = sessionRows(tasks)
        for (const [index,t] of rows.entries()) {
          if (t.type === 'Break') {
            assert.equal(t.minutes,10)
            assert(index > 0 && index < rows.length-1)
            assert.notEqual(rows[index-1].type,'Break')
          }
          if (t.startTime === undefined) {
            assert.equal(t.minutes, 0)
            continue
          }
          assert.equal(t.startTime, clock)
          assert(t.minutes >= 5)
          if (hours < 4) assert.notEqual(t.title, 'Full mock')
          clock += t.minutes
        }
        assert.equal(clock,510+timeOf(tasks)+pauseMinutes(tasks))
        for (const task of tasks) {
          const parts = rows.filter(r=>r.id===task.id)
          assert.equal(timeOf(parts),task.minutes)
          assert.equal(parts.filter(r=>!r.more).length,1)
          if (task.title==='Full mock') assert.equal(parts.length,1)
        }
      }
    }
  })
}

test('curated course preserves the original, then adds the annual final phase', () => {
  const days = studySequence('original')
  assert.equal(template.length, 328)
  assert.equal(days.length, 365)
  for (const [index, tasks] of template.entries()) {
    assert.deepEqual(
      days[index].map((t) => t.title),
      tasks.map((t) => t.title)
    )
  }
  const final = days.slice(template.length)
  assert.equal(final.length, 37)
  assert(final.flat().every((t) => t.extension))
  assert.equal(
    new Set(
      days
        .flat()
        .map((t) => t.title.match(/Round (\d+)/)?.[1])
        .filter(Boolean)
    ).size,
    9
  )
})
test('leap days, month ends, and an earlier finish date', () => {
  const feb = schedule({ plan: 'revision', mode: 'exam', exam: '2028-03-01' })
  assert.equal(feb.size, 29)
  assert.equal(iso([...feb.keys()].at(-1)), '2028-02-29')
  const month = schedule({ plan: 'revision', start: '2028-01-31' })
  assert.equal(month.size, 29)
  const range = schedule({ finish: '2027-06-01' })
  assert.equal(iso([...range.keys()].at(-1)), '2027-06-01')
})
test('invalid study windows and time budgets do not produce schedules', () => {
  for (const opts of [
    { week: [] },
    { time: '22:00' },
    { hours: 0 },
    { mode: 'exam', exam: '' },
    { finish: '2027-01-01' },
    { finish: '2027-02-02', hours: 2 }
  ]) {
    assert.equal(schedule(opts).size, 0)
  }
})
test('old saves retain the authored schedule and checkboxes', () => {
  const old = { plan: 'original', start: '2027-02-07', week: options.week, checked: { '0-0': true } }
  const result = makePlan(old)
  assert.deepEqual(result, legacyPlan(old))
  assert.equal(result.size, 328)
  assert(old.checked[result.get(Date.parse(old.start))[0].id])
  assert.match(calendarFile(result, old.plan), /DTSTART;VALUE=DATE:20270207/)
})
test('calendar exports use local times, valid line folding, and a single event per study day', () => {
  const days = schedule({ plan: 'revision', time: '19:30', hours: 4.5 })
  const file = calendarFile(days, 'revision')
  assert(file.startsWith('BEGIN:VCALENDAR\r\n'))
  assert(file.endsWith('END:VCALENDAR\r\n'))
  assert.equal((file.match(/BEGIN:VEVENT/g) || []).length, days.size)
  assert(file.includes('DTSTART:20270201T193000'))
  assert(file.replace(/\r\n /g,'').includes('10-minute break'))
  assert(file.includes('DTEND:20270202T000000'))
  assert(file.split('\r\n').every((line) => Buffer.byteLength(line) <= 75))
})

test('finder matches available calendar months, study stage and daily hours', () => {
  const now = Date.UTC(2027, 0, 1)
  const samples = [
    ['2027-03-31', 'beginner', 4, 'revision'],
    ['2027-04-01', 'beginner', 5, 'intensive'],
    ['2027-07-01', 'beginner', 5.5, 'structured'],
    ['2028-01-01', 'beginner', 4, 'annual'],
    ['2028-01-01', 'guided', 4, 'original'],
    ['2028-01-01', 'revision', 8, 'revision'],
    ['2027-08-01', 'basics', 7, 'intensive']
  ]
  for (const [exam, stage, hours, expected] of samples) {
    const { plan, start, settings } = matchSchedule(now, exam, stage, hours)
    assert.equal(plan, expected)
    assert.equal(settings.hours, hours)
    assert.equal(settings.exam, exam)
    const dates = [...schedule({ plan, ...settings }).keys()]
    assert.equal(dates[0], start)
    assert(start >= now)
    assert.equal(dates.at(-1), Date.parse(exam) - 86400000)
  }
})

test('finder adjusts a short revision window and keeps the exam day free', () => {
  const now = Date.UTC(2028, 1, 15)
  const { plan, start, settings } = matchSchedule(now, '2028-03-01', 'beginner', 4)
  assert.equal(start, now)
  assert.equal(plan, 'revision')
  assert.equal(settings.finish, '2028-02-29')
  assert.equal(settings.mode, 'start')
  assert.equal(schedule({ plan, ...settings }).size, 15)
})

test('finder skips invalid deadlines and revision plans that cannot fit', () => {
  const now = Date.UTC(2027, 1, 1)
  for (const exam of ['', 'invalid', '2027-01-31', '2027-02-03', '2027-02-04']) {
    assert.equal(matchSchedule(now, exam, 'revision', 1), null)
  }
  assert(matchSchedule(now, '2027-02-04', 'revision', 5))
})

test('timer displays partial seconds, long tasks and an expired countdown', () => {
  assert.equal(timerText(0), '00:00')
  assert.equal(timerText(59999), '01:00')
  assert.equal(timerText(1001), '00:02')
  assert.equal(timerText(180 * 60000), '180:00')
})

test('running timer uses the deadline across refreshes while a paused timer stays fixed', () => {
  const countdown = newFocus(15, { title: 'Revise' })
  const now = Date.UTC(2027, 1, 1)
  assert.equal(focusRemaining(countdown, now), 900000)
  countdown.deadline = now + countdown.remaining
  const restored = JSON.parse(JSON.stringify(countdown))
  assert.equal(restored.task.title, 'Revise')
  assert.equal(focusRemaining(restored, now + 10000), 890000)
  assert.equal(focusRemaining(restored, now + 910000), 0)
  restored.remaining = focusRemaining(restored, now + 20000)
  restored.deadline = 0
  assert.equal(focusRemaining(restored, now + 910000), 880000)
})

const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { runInNewContext } = require('node:vm')

// Exercise the exact scripts loaded by the browser without introducing a bundler.
const sources = ['data', 'schedules', 'timetable', 'planner', 'calendar']
const scripts = sources.map((name) => readFileSync(name + '.js', 'utf8'))
const { makePlan, plans, calendarFile, iso, studySequence, timeOf, template, legacyPlan } =
  runInNewContext(
    scripts.join('\n;\n') +
      '\n;({makePlan,plans,calendarFile,iso,studySequence,timeOf,template,legacyPlan})',
    { localStorage: { getItem: () => null }, sessionStorage: {}, TextEncoder }
  )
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
        let clock = 510
        for (const t of tasks) {
          if (t.startTime === undefined) {
            assert.equal(t.minutes, 0)
            continue
          }
          assert.equal(t.startTime, clock)
          assert(t.minutes >= 5)
          if (hours < 4) assert.notEqual(t.title, 'Full mock')
          clock += t.minutes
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
  assert(file.includes('DTEND:20270202T000000'))
  assert(file.split('\r\n').every((line) => Buffer.byteLength(line) <= 75))
})

const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { runInNewContext } = require('node:vm')

const source = join(__dirname, '..', 'src')
const read = file => readFileSync(join(source, file), 'utf8')

// Exercise browser scripts in the order declared in index.html.
function loadScripts(files, names, context = {}) {
  const order = [...read('index.html').matchAll(/<script src="js\/(.+?)\.js">/g)].map(m => m[1])
  const code = order.filter(name => files.includes(name)).map(name => read('js/' + name + '.js'))
  return runInNewContext(code.join('\n;\n') + '\n;({' + names + '})', context)
}

function loadPlanner() {
  return loadScripts(
    [
      'content/subjects', 'content/schedules', 'content/curated', 'planner/templates',
      'planner/schedule', 'planner/calendar', 'planner/focus'
    ],
    'makePlan, plans, calendarFile, iso, studySequence, timeOf, template, legacyPlan, matchSchedule, timerText, focusRemaining, newFocus',
    { localStorage: { getItem: () => null }, sessionStorage: {}, TextEncoder }
  )
}

module.exports = { source, read, loadScripts, loadPlanner }

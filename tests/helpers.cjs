const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { runInNewContext } = require('node:vm')

const source = join(__dirname, '..', 'src')
const read = file => readFileSync(join(source, file), 'utf8')

// Artificial two-unit courses for offline planner tests. The real free catalog
// is checked independently by running the same suite against a Vercel build.
function exampleFreeTemplates() {
  const course = (days,mocks) => {
    const lessons = days - mocks - 5
    return [
      [Math.floor(lessons/2),'Digital logic','Topic tests','10 11'],
      [Math.ceil(lessons/2),'Revision 1: all subjects','Topic tests','30 31'],
      [1,'Example test','Sectional','00'],
      [mocks-2,'Example paper','Daily full mock',''],
      [5,'Example review','2 full mocks',''],
      [1,'Example final day','None','']
    ]
  }
  return {intensive:course(92,32), structured:course(184,35), annual:course(365,37)}
}

// Exercise browser scripts in the order declared in index.html.
function loadScripts(files, names, context = {}) {
  const order = [...read('index.html').matchAll(/<script src="js\/(.+?)\.js">/g)].map(m => m[1])
  const code = order.filter(name => files.includes(name)).map(name => {
    const file = 'js/' + name + '.js'
    if (name !== 'content/schedules') return read(file)
    if (process.env.GATEGRID_TEST_BUILD === '1') return readFileSync(join(source, '../dist', file), 'utf8')
    return read(file) + '\nObject.assign(schedules,' + JSON.stringify(exampleFreeTemplates()) + ')'
  })
  return runInNewContext(code.join('\n;\n') + '\n;({' + names + '})', context)
}

// Synthetic course only. The live plan never belongs in a public test fixture.
function sampleCourse() {
  return {
    courses:[['Example course',0]],
    blocks:[[[207,1231,'Example topic',32800,0]]],
    rounds:Array.from({length:9},(_,i)=>[[301+i,0,-1]])
  }
}

// A synthetic month with equivalent row shapes for mock, topic and final days.
function sampleRevision() {
  return Array.from({length:31},(_,index)=>{
    const mock = index<25 || index===25 || index===27
    const topic = index<25 ? 'Example '+index+(mock?' + full mock':'') :
      mock ? 'Full mock' : 'Review'
    return [1,topic,'',index<24?'01':'']
  })
}

function loadPlanner() {
  const api = loadScripts(
    [
      'content/subjects', 'content/schedules', 'content/curated', 'planner/templates',
      'planner/schedule', 'planner/calendar', 'planner/focus'
    ],
    'makePlan, plans, calendarFile, iso, studySequence, timeOf, get template(){return template}, installRevision, installCurated, sessionRows, pauseMinutes, legacyPlan, matchSchedule, timerText, focusRemaining, newFocus',
    { localStorage: { getItem: () => null }, sessionStorage: {}, TextEncoder }
  )
  api.installCurated(sampleCourse())
  api.installRevision(sampleRevision())
  return api
}

module.exports = { source, read, exampleFreeTemplates, loadScripts, loadPlanner, sampleCourse, sampleRevision }

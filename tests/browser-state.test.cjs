const test = require('node:test')
const assert = require('node:assert/strict')
const { loadScripts } = require('./helpers.cjs')

function browserState(saved = {}) {
  const storage = {getItem: key => saved[key] ?? null}
  return loadScripts([
    'content/subjects','content/syllabus','content/schedules','content/curated',
    'planner/templates','planner/schedule','planner/personalize','planner/weekly',
    'planner/calendar','planner/focus','planner/plans','progress'
  ], 'readGuestStudy, guestSnapshot, readFocus, restoredDay, updateWeekBounds', {
    localStorage:storage, sessionStorage:storage, state:{},
    key:(i,j,k)=>'item-'+i+'-'+j+'-'+k
  })
}

test('malformed browser records do not interrupt study or timer startup', () => {
  const storage = {}
  const {readGuestStudy,readFocus,restoredDay} = browserState(storage)
  for (const value of ['{','null','false','[]','"old"','{"last":98,"read":-2}']) {
    storage.gategrid = storage.gategridFocus = value
    assert.deepEqual(Object.keys(readGuestStudy()), [])
    assert.equal(readFocus().remaining, 25*60000)
    assert.equal(storage.gategrid, value)
    assert.equal(restoredDay(value), null)
  }
  for (const value of [undefined,'',' ','123','Infinity','9000000000000000']) {
    assert.equal(restoredDay(value), null)
  }
  const day = Date.parse('2027-03-01')
  assert.equal(restoredDay(String(day)), day)
})

test('guest progress keeps valid scores, bookmarks and lesson steps while migrating old checks', () => {
  const {readGuestStudy} = browserState({gategrid:JSON.stringify({
    '0-0':true, read:0, last:999, score1:'2 / 3', score2:'unknown', b0:true,
    place:{0:0,1:300}, step:{'0-0':2,'1-0':15}
  })})
  const clean = readGuestStudy()
  assert.equal(clean['item-0-0-0'], true)
  assert.equal(clean['0-0'], undefined)
  assert.equal(clean.read, 0)
  assert.equal(clean.last, undefined)
  assert.equal(clean.b0, true)
  assert.equal(clean.score1, '2 / 3')
  assert.equal(clean.score2, undefined)
  assert.deepEqual({...clean.place}, {0:0})
  assert.deepEqual({...clean.step}, {'0-0':2})
})

test('a broken legacy calendar does not block the optional import of usable copies', () => {
  const plan = id => JSON.stringify({plan:id,start:'2027-03-01',week:[1,2,3,4,5]})
  const storage = {
    gategridSchedule:'{"plan":"intensive"}',
    'gategridSchedule-intensive':plan('intensive'),
    'gategridSchedule-structured':'{',
    'gategridSchedule-annual':plan('annual')
  }
  const {guestSnapshot} = browserState(storage)
  const imported = guestSnapshot()
  assert.equal(imported.active, 'intensive')
  assert.deepEqual(Object.keys(imported.saved).sort(), ['annual','intensive'])
  storage.gategridSchedule = '{'
  assert.equal(guestSnapshot().active, null)
  assert.equal(guestSnapshot().saved.annual.plan, 'annual')
})

test('a running break restores its task and rejects damaged resume data', () => {
  const storage = {}
  const {readFocus} = browserState(storage)
  const task = {title:'Practice', id:'2-1', date:Date.parse('2027-03-01'), plan:'annual'}
  const timer = {minutes:10, rest:true, remaining:600000, deadline:123456789,
    resume:{minutes:30,remaining:61000,deadline:0,task}}
  storage.gategridFocus = JSON.stringify(timer)
  assert.equal(readFocus().resume.task.id, '2-1')
  assert.equal(readFocus().resume.remaining, 61000)
  for (const resume of [{}, {...timer.resume, remaining:-1}, {...timer.resume, task:{}}]) {
    storage.gategridFocus = JSON.stringify({...timer,resume})
    assert.equal(readFocus().minutes, 25)
  }
})

test('progress and quiz dialogs preserve the page underneath while updating visible scores', () => {
  const calls = []
  const context = {
    page:'setup', state:{}, recordActivity:()=>{}, $:()=>null, subjects:[['Maths']],
    render:()=>calls.push('render'), saveStudy:()=>calls.push('save'), show:()=>{}
  }
  const api = loadScripts(['study/library'],
    'saveSubjectProgress, quiz, bindGrid:fn=>{showSubjects=fn}', context)
  api.bindGrid(()=>calls.push('grid'))
  for (const page of ['plans','setup','calendar','admin','plan-request']) {
    context.page = page
    api.saveSubjectProgress()
    api.quiz(0,3,2)
    assert.deepEqual(calls.splice(0), ['save','save'])
  }
  assert.equal(context.state.score0, '2 / 3')
  context.page = 'practice'
  api.quiz(0,3,1)
  assert.deepEqual(calls.splice(0), ['save','grid'])
  context.page = 'syllabus'
  api.saveSubjectProgress()
  assert.deepEqual(calls, ['save','grid'])
})

test('custom week bounds follow new start dates, shorter plans and exam mode', () => {
  const {updateWeekBounds} = browserState()
  const field = {}
  const plan = {plan:'intensive', start:'2027-03-01'}
  updateWeekBounds(field,plan)
  assert.deepEqual(field,{min:'2027-03-01',max:'2027-06-06'})
  updateWeekBounds(field,{...plan,start:'2027-07-01',finish:'2027-07-13'})
  assert.deepEqual(field,{min:'2027-06-28',max:'2027-07-18'})
  updateWeekBounds(field,{...plan,mode:'exam',exam:'2027-06-01'})
  assert.deepEqual(field,{min:'2027-03-01',max:'2027-06-06'})
})

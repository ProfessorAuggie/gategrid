const test = require('node:test')
const assert = require('node:assert/strict')
const { existsSync } = require('node:fs')
const { read, loadScripts } = require('./helpers.cjs')
const { accountAssets, withAccounts } = require('../scripts/accounts.cjs')

test('builds keep guest mode and expose only a validated public project and key', () => {
  const html = read('index.html')
  const config = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' }
  assert.equal(accountAssets({}), null)
  assert.doesNotMatch(withAccounts(html, null), /id="supabaseSdk"/)
  for (const bad of [
    { SUPABASE_URL: 'https://example.supabase.co/"' },
    { SUPABASE_PUBLISHABLE_KEY: 'sb_secret_private' },
    { SUPABASE_PUBLISHABLE_KEY: '' }
  ]) assert.throws(() => accountAssets({ ...config, ...bad }))
  const assets = accountAssets({ ...config, SUPABASE_SERVICE_ROLE_KEY: 'private-value' })
  assert.ok(existsSync(assets.sdk))
  const output = withAccounts(html, assets)
  assert.ok(output.includes('data-key="sb_publishable_test"'))
  assert.ok(output.indexOf('js/supabase.js') < output.indexOf('js/app.js'))
  assert.doesNotMatch(output, /private-value/)
})

test('the public GateGrid config only loads for its own Vercel production build', () => {
  const env = { VERCEL_ENV: 'production', VERCEL_PROJECT_PRODUCTION_URL: 'gategrid.vercel.app' }
  assert.match(accountAssets(env).tag, /data-key="sb_publishable_/)
  assert.equal(accountAssets({ ...env, VERCEL_ENV: 'preview' }), null)
  assert.equal(accountAssets({ ...env, VERCEL_PROJECT_PRODUCTION_URL: 'fork.vercel.app' }), null)
  assert.equal(accountAssets({ ...env, SUPABASE_URL: '', SUPABASE_PUBLISHABLE_KEY: '' }), null)
  assert.throws(() => accountAssets({ ...env, SUPABASE_URL: 'https://other.supabase.co' }))
  const own = { SUPABASE_URL: 'https://other.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_demo' }
  assert.match(accountAssets({ ...env, ...own }).tag, /data-key="sb_publishable_demo"/)
})

function progress() {
  return loadScripts(
    ['content/syllabus', 'content/subjects', 'content/curated', 'content/schedules',
      'planner/templates', 'planner/schedule', 'planner/calendar', 'progress'],
    'readProgress, createProgressSync, fetchProgress, plans',
    { key: (i,j,k) => 'item-' + i + '-' + j + '-' + k, localStorage: { getItem: () => null },
      sessionStorage: {}, structuredClone }
  )
}

test('progress round-trips all five plans, study results and legacy timetables', () => {
  const { readProgress, plans } = progress()
  const saved = {}
  for (const plan of Object.keys(plans)) saved[plan] = {
    plan, version: 2, start: '2027-02-12', time: '07:00', mode: 'start', hours: 8,
    week: [1, 2, 3, 4, 5, 6, 0], checked: { '0-learn': true }
  }
  const study = { score0: '2 / 3', 'item-0-0-0': true, b3: true, read: 3, place: { 3: 0 }, step: { '3-0': 2 } }
  const payload = { schema: 1, active: 'revision', study, saved }
  const clean = readProgress(payload)
  assert.equal(Object.keys(clean.saved).length, 5)
  assert.equal(clean.config.plan, 'revision')
  assert.equal(clean.config.checked['0-learn'], true)
  assert.deepEqual(JSON.parse(JSON.stringify(clean.study)), study)
  delete saved.original.version
  assert.ok(readProgress(payload).saved.original)
})

test('unknown or malformed remote values cannot enter rendered scores or plan settings', () => {
  const { readProgress } = progress()
  const payload = { schema: 1, active: null, study: { score0: '<img>', read: -1 }, saved: {} }
  assert.equal(readProgress(payload).study.score0, undefined)
  assert.equal(readProgress(payload).study.read, undefined)
  assert.throws(() => readProgress({ ...payload, active: 'constructor' }))
  assert.throws(() => readProgress({ ...payload, schema: 2 }))
  assert.throws(() => readProgress({ ...payload, saved: { annual: { plan: 'annual', week: [] } } }))
})

function mockClient(responses) {
  const requests = []
  return {
    requests,
    from(table) {
      assert.equal(table, 'gategrid_progress')
      const request = { filters: {} }
      requests.push(request)
      return {
        update(value) { request.update = value; return this },
        insert(value) { request.insert = value; return this },
        eq(key, value) { request.filters[key] = value; return this },
        select(fields) { request.fields = fields; return this },
        maybeSingle() { return responses.shift() }
      }
    }
  }
}

test('reads and inserts specify the student and concurrent edits wait for the latest revision', async () => {
  const { createProgressSync, fetchProgress } = progress()
  const client = mockClient([{ data: null }, { data: { revision: 'r1' } }, { data: { revision: 'r2' } }])
  assert.equal(await fetchProgress(client, 'student'), null)
  assert.equal(client.requests[0].filters.user_id, 'student')
  const sync = createProgressSync(client, 'student', null, () => {})
  const pending = sync.save({ n: 1 })
  sync.save({ n: 2 })
  sync.save({ n: 3 })
  assert.equal(client.requests.length, 2)
  await pending
  assert.equal(client.requests[1].insert.user_id, 'student')
  assert.equal(client.requests[2].update.progress.n, 3)
  assert.deepEqual(client.requests[2].filters, { user_id: 'student', revision: 'r1' })
  assert.equal(sync.dirty(), false)
})

test('failed saves can retry and a stale tab cannot overwrite another session', async () => {
  const { createProgressSync } = progress()
  const client = mockClient([{ error: { code: 'offline' } }, { data: null }])
  const statuses = []
  const sync = createProgressSync(client, 'student', 'r1', status => statuses.push(status))
  await sync.save({ n: 1 })
  assert.equal(statuses.at(-1), 'error')
  assert.ok(sync.dirty())
  await sync.retry()
  assert.equal(statuses.at(-1), 'conflict')
  await sync.save({ n: 2 })
  assert.equal(client.requests.length, 2)
  assert.ok(sync.dirty())
  sync.stop()
  assert.equal(sync.dirty(), false)
})

test('account actions use the Supabase SDK and return to the current origin', async () => {
  const calls = []
  const auth = {}
  for (const method of ['signInWithPassword', 'signUp', 'resetPasswordForEmail', 'updateUser'])
    auth[method] = (...args) => calls.push([method, ...args])
  const { init, submitAccount: submit } = loadScripts(['account'], 'submitAccount, init: c => { accountClient = c }',
    { location: { origin: 'https://gategrid.vercel.app' } })
  init({ auth })
  for (const mode of ['login', 'signup', 'reset', 'change']) await submit(mode, 'test@example.com', 'test-password')
  assert.deepEqual(calls.map(c => c[0]), ['signInWithPassword', 'signUp', 'resetPasswordForEmail', 'updateUser'])
  assert.equal(calls[1][1].options.emailRedirectTo, 'https://gategrid.vercel.app/')
  assert.equal(calls[2][2].redirectTo, 'https://gategrid.vercel.app/')
  assert.equal(calls[3][1].password, 'test-password')
})

test('an account never inherits guest progress without consent or writes to guest storage', async () => {
  for (const copy of [false, true]) {
    const values = {
      gategrid: JSON.stringify({ b0: true }),
      gategridSchedule: JSON.stringify({ plan: 'revision', start: '2027-02-12', week: [1, 2, 3], checked: {} })
    }
    const storage = {
      ...values,
      getItem: name => values[name] || null,
      setItem: () => assert.fail('unexpected guest timetable write')
    }
    const client = mockClient([{ data: null }, ...['r1', 'r2', 'r3'].map(revision => ({ data: { revision } }))])
    const api = loadScripts(
      ['content/syllabus', 'content/subjects', 'content/curated', 'content/schedules',
        'planner/templates', 'planner/schedule', 'planner/calendar', 'progress', 'account'],
      `loadStudent, saveStudy, saveTimetable, progressSnapshot,
       init: client => {
         accountClient = client
         accountUser = { id: 'student' }
         updateSync = () => {}
         offerImport = async () => consent
       }`,
      { key: (i,j,k) => 'item-' + i + '-' + j + '-' + k, localStorage: storage,
        sessionStorage: {}, structuredClone, state: JSON.parse(values.gategrid), consent: copy }
    )
    api.init(client)
    await api.loadStudent()
    assert.equal(!!api.progressSnapshot().study.b0, copy)
    assert.equal(api.progressSnapshot().active, copy ? 'revision' : null)
    assert.equal(!!client.requests[1].insert.progress.study.b0, copy)
    api.saveStudy()
    api.saveTimetable()
    assert.equal(storage.gategrid, values.gategrid)
  }
})

test('signed-out visitors cannot use a saved browser plan, create, save, mark tasks or export', async () => {
  const gate = []
  const storage = {
    getItem: () => assert.fail('a guest must not read old timetables outside the import flow'),
    setItem: () => assert.fail('guest timetable write')
  }
  const api = loadScripts(
    ['content/schedules', 'planner/plans', 'planner/calendar', 'progress', 'account'],
    `canPlan, setup, calendar, savedPlan, toggleTask, saveTimetable, exportPlan,
     init: () => { plannerLogin = plan => gates.push(plan) },
     getConfig: () => config`,
    { localStorage: storage, sessionStorage: {}, gates: gate }
  )
  api.init()
  assert.equal(api.canPlan(), false)
  for (const plan of ['revision', 'intensive', 'structured', 'annual', 'original']) {
    assert.equal(api.savedPlan(plan), null)
    api.setup(plan)
  }
  api.calendar()
  assert.deepEqual(gate, ['revision', 'intensive', 'structured', 'annual', 'original', undefined])
  api.toggleTask('0-learn', true, {})
  await api.saveTimetable()
  await api.exportPlan({})
  assert.equal(api.getConfig(), null)
})

test('signed-in timetable saves include task, syllabus and archived plan progress in the private row', async () => {
  const client = mockClient([{ data: { revision: 'r2' } }])
  const api = loadScripts(['progress', 'account'],
    `saveTimetable, canPlan, init: client => {
      accountUser = {id: 'student'}
      profile = { user: accountUser, saved: { annual: {plan:'annual'} },
        sync: createProgressSync(client, 'student', 'r1', () => {}) }
    }, endSession: () => { accountUser = null }`,
    { structuredClone, state: {'item-0-0-0':true, score0:'2 / 3'},
      config: {plan:'revision', checked:{'0-learn':true}} })
  api.init(client)
  assert.ok(api.canPlan())
  await api.saveTimetable()
  const write = client.requests[0]
  assert.deepEqual(write.filters, {user_id:'student', revision:'r1'})
  assert.equal(write.update.progress.active, 'revision')
  assert.equal(write.update.progress.saved.revision.checked['0-learn'], true)
  assert.equal(write.update.progress.saved.annual.plan, 'annual')
  assert.equal(write.update.progress.study['item-0-0-0'], true)
  assert.equal(write.update.progress.study.score0, '2 / 3')
  api.endSession()
  assert.equal(api.canPlan(), false)
  await api.saveTimetable()
  assert.equal(client.requests.length, 1)
})

test('export requires a fresh read of the same private revision before making an ICS file', async () => {
  const timetable = {plan:'revision', start:'2027-02-12', week:[1,2,3,4,5], checked:{}}
  const progress = {schema:1, active:'revision', study:{}, saved:{revision:timetable}}
  const client = mockClient([
    { data: { progress, revision:'r1' } },
    { error: {code:'42501'} },
    { data: { progress, revision:'r2' } }
  ])
  const files = [], alerts = []
  const api = loadScripts(
    ['content/subjects', 'content/curated', 'content/schedules', 'planner/templates',
      'planner/schedule', 'planner/calendar', 'progress', 'account'],
    `exportPlan, init: client => {
      accountClient = client
      accountUser = {id:'student'}
      profile = {user:accountUser, sync:createProgressSync(client, 'student', 'r1', () => {})}
      config = {plan:'revision'}
      syncState = 'saved'
      accountPage = () => {}
      updateSync = status => alerts.push(status)
    }`,
    { localStorage:{}, sessionStorage:{}, TextEncoder, Blob, alerts, testRequested:false,
      show: () => alerts.push('unavailable'),
      URL: {createObjectURL: file => { files.push(file); return 'blob:test' }},
      document: {createElement: () => ({click(){}})}, setTimeout: () => {} }
  )
  client.rpc = async name=>{
    assert.equal(name,'gategrid_revision_plan')
    return {data:require('./helpers.cjs').sampleRevision()}
  }
  api.init(client)
  const button = {isConnected:true}
  await api.exportPlan(button)
  assert.equal(client.requests[0].filters.user_id,'student')
  assert.match(await files[0].text(), /^BEGIN:VCALENDAR/)
  await api.exportPlan(button)
  await api.exportPlan(button)
  assert.deepEqual(alerts, ['unavailable','conflict'])
  assert.equal(files.length,1)
})

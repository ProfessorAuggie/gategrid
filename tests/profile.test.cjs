const test = require('node:test')
const assert = require('node:assert/strict')
const { loadScripts } = require('./helpers.cjs')

const user = { id:'student-one', email:'student@example.test', user_metadata:{ name:'  Sam   Rao  ' } }

test('signup passes a student name and keeps college and year outside Auth', async () => {
  const { init, submitAccount } = loadScripts(['account'], 'submitAccount, init: c => { accountClient = c }',
    { location:{ origin:'https://gategrid.vercel.app' } })
  let options
  init({ auth:{ signUp:async values => { options = values.options } } })
  await submitAccount('signup', user.email, 'example-password', 'Sam Rao')
  assert.equal(options.data.full_name, 'Sam Rao')
  assert.deepEqual(Object.keys(options.data), ['full_name'])
  assert.equal(options.emailRedirectTo, 'https://gategrid.vercel.app/')
})

test('saved profile overrides a suggested Google name and optional fields can be empty', () => {
  const api = loadScripts(['profile'], 'profileValues, profileSummary, cleanField')
  assert.equal(api.profileValues(user, null).full_name, 'Sam Rao')
  assert.equal(api.profileValues({user_metadata:{name:123}}, null).full_name, '')
  assert.equal(api.cleanField('  \n '), '')
  const saved = {full_name:'Sam R',college:'Example University',target_year:2028}
  assert.equal(api.profileValues(user, saved).full_name, saved.full_name)
  assert.equal(api.profileSummary(saved.college, saved.target_year), 'Example University · GATE 2028')
  assert.equal(api.profileSummary('', 2027), 'GATE 2027')
  assert.equal(api.profileSummary(null, null), '')
})

test('a missing profile prompts once per tab without interrupting other dialogs or student preview', async () => {
  const storage = new Map()
  const shown = []
  let response = { error:{code:'offline'} }
  const ctx = {
    profile:{ preview:false }, modal:{ open:false }, accountUser:user,
    accountClient:{ from(table) {
      assert.equal(table, 'gategrid_profiles')
      return {
        select(){return this}, eq(field,id){
          assert.equal(field,'user_id')
          assert.equal(id,user.id)
          return this
        }, maybeSingle:async()=>response
      }
    } },
    sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}
  }
  const api = loadScripts(['profile'], 'loadProfile,promptForProfile,stub: fn=>{editProfile=fn}',ctx)
  api.stub(welcome=>shown.push(welcome))
  await api.loadProfile()
  api.promptForProfile()
  response = {data:null}
  await api.loadProfile()
  ctx.profile.preview = true
  api.promptForProfile()
  ctx.profile.preview = false
  ctx.modal.open = true
  api.promptForProfile()
  assert.equal(shown.length, 0)
  ctx.modal.open = false
  api.promptForProfile()
  api.promptForProfile()
  assert.deepEqual(shown, [true])
})

test('only the signed-in owner can submit an email confirmation and the server must supply a deletion date', async () => {
  const calls = []
  const deadline = '2028-02-01T10:00:00+00:00'
  let response = {data:deadline}
  const ctx = {
    accountUser:user, profile:{preview:true}, switchingStudent:false,
    accountClient:{rpc:async (method, params) => { calls.push([method, params]); return response }}
  }
  const { deleteOwnAccount } = loadScripts(['profile'], 'deleteOwnAccount',ctx)
  await assert.rejects(deleteOwnAccount(user.email))
  ctx.profile.preview = false
  await assert.rejects(deleteOwnAccount('someone@example.test'))
  await assert.rejects(deleteOwnAccount(''))
  ctx.switchingStudent = true
  await assert.rejects(deleteOwnAccount(user.email))
  assert.equal(calls.length, 0)
  ctx.switchingStudent = false
  assert.equal(await deleteOwnAccount('  STUDENT@example.test  '),deadline)
  assert.equal(calls[0][0], 'gategrid_request_deletion')
  assert.deepEqual(Object.keys(calls[0][1]), ['p_confirmation'])
  assert.equal(calls[0][1].p_confirmation,'STUDENT@example.test')
  response = {data:true}
  await assert.rejects(deleteOwnAccount(user.email))
  response = {data:null}
  await assert.rejects(deleteOwnAccount(user.email))
  response = {error:{code:'GG401'}}
  await assert.rejects(deleteOwnAccount(user.email), {code:'GG401'})
  ctx.accountUser = null
  await assert.rejects(deleteOwnAccount(user.email))
})

test('deletion clears this student’s scratch work and preserves guest and other account data', () => {
  const { clearMyDrafts } = loadScripts(['profile'],'clearMyDrafts')
  const storage = {
    'student-student-one-working-0-1':'my work',
    'student-student-one-working-1-2':'more work',
    'student-other-working-0-1':'other work',
    'working-1-2':'guest work',
    gategrid:'guest progress',
    removeItem(key){delete this[key]}
  }
  clearMyDrafts(storage,user.id)
  assert.deepEqual(Object.keys(storage),['student-other-working-0-1','working-1-2','gategrid','removeItem'])
})

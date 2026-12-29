const test = require('node:test')
const assert = require('node:assert/strict')
const { loadScripts } = require('./helpers.cjs')

test('deletion notice includes 30 days, the India date and immediate deletion contact', () => {
  const {deletionNotice} = loadScripts(['profile'],'deletionNotice')
  const html = deletionNotice('2028-01-31T21:00:00Z')
  assert.match(html,/within 30 days/)
  assert.match(html,/1 February 2028/)
  assert.match(html,/mailto:devbyauggie@gmail\.com/)
  assert.ok(!deletionNotice('<img>').includes('<img>'))
})

test('deleting early requires admin access, a pending ticket, matching email and server confirmation', async () => {
  const calls = []
  const request = {ticket:'example-ticket',email:'test@example.test'}
  let result = false
  const api = loadScripts(['admin','profile','deletions'],
    'deletePendingNow,grant:()=>{adminAccess=true},stop:()=>{switchingStudent=true}',{
      profile:{preview:false},switchingStudent:false,
      accountClient:{rpc:async(method,parameters)=>{calls.push({method,parameters});return {data:result}}}
    })
  await assert.rejects(api.deletePendingNow(request,request.email))
  api.grant()
  await assert.rejects(api.deletePendingNow({},request.email))
  await assert.rejects(api.deletePendingNow(request,'other@example.test'))
  assert.equal(calls.length,0)
  await assert.rejects(api.deletePendingNow(request,request.email))
  result=true
  await api.deletePendingNow(request,'  TEST@example.test ')
  assert.equal(calls[1].method,'gategrid_admin_delete_now')
  assert.equal(calls[1].parameters.p_ticket,request.ticket)
  assert.equal(calls[1].parameters.p_confirmation,'TEST@example.test')
  api.stop()
  await assert.rejects(api.deletePendingNow(request,request.email))
  assert.equal(calls.length,2)
})

test('student test mode cannot request a permanent deletion',async()=>{
  const api=loadScripts(['profile','deletions'],'deletePendingNow,deleteOwnAccount',{
    adminAccess:true,switchingStudent:false,profile:{preview:true},
    accountUser:{email:'test@example.test'}
  })
  await assert.rejects(api.deletePendingNow({ticket:'ticket',email:'test@example.test'},'test@example.test'), /Confirmation required/)
  await assert.rejects(api.deleteOwnAccount('test@example.test'),/Account confirmation required/)
})

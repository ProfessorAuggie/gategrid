const test = require('node:test')
const assert = require('node:assert/strict')
const {loadScripts,read} = require('./helpers.cjs')

const modules = ['requests','admin-requests']
test('the three curated packages use fixed INR prices and a single urgent contact',()=>{
  const api = loadScripts(modules,'planPackages,packageFor,planPrice,urgentHelp')
  assert.deepEqual(Array.from(api.planPackages,p=>p.price),[599,999,1599])
  assert.equal(api.planPrice(1599),'₹1,599')
  assert.equal(api.packageFor(0),undefined)
  assert.match(api.packageFor(999).detail,/book recommendations/)
  assert.doesNotMatch(api.packageFor(999).detail,/notes/)
  assert.match(api.packageFor(1599).detail,/study notes/)
  assert.match(api.urgentHelp,/mailto:devbyauggie@gmail.com.*urgent help/i)
  assert.equal((read('js/requests.js').match(/mailto:/g)||[]).length,1)
  assert.doesNotMatch(read('js/content/curated.js'),/mailto:/)
})

test('admin approval, payment confirmation and revocation are separate actions',()=>{
  const {orderActions} = loadScripts(modules,'orderActions')
  for (const [status,actions] of Object.entries({
    pending:['approve','decline'],approved:['confirm','decline'],reported:['confirm','decline'],
    paid:['revoke'],declined:[],revoked:[],unknown:[]
  })) assert.deepEqual(Array.from(orderActions(status)),actions)
})

test('the banner points students to their details and gives admins counts only',()=>{
  const {orderNoticeText} = loadScripts(modules,'orderNoticeText')
  const order = {status:'approved',instructions:'private',email:'test@example.test',pending:1,reported:2}
  assert.equal(orderNoticeText(order,true),'1 new plan request · 2 payments to verify')
  assert.equal(orderNoticeText({pending:0,reported:0},true),'')
  assert.match(orderNoticeText(order,false),/approved.*Payment details/)
  assert.doesNotMatch(orderNoticeText(order,false),/private|@/)
  assert.match(orderNoticeText({status:'paid'},false),/confirmed/)
  assert.equal(orderNoticeText(null,false),'')
})

test('order submissions never use preview, guest, admin or switching sessions',async()=>{
  for (const extra of [{profile:{preview:true}},{accountUser:null},{adminAccess:true},
    {switchingStudent:true},{testRequested:true}]) {
    let calls = 0
    const api = loadScripts(modules,'orderOperation',{
      accountUser:{id:'student'},profile:{},testRequested:false,adminAccess:false,switchingStudent:false,
      accountClient:{rpc:()=>{calls++}},...extra
    })
    await assert.rejects(api.orderOperation({p_action:'apply',p_price:599}))
    assert.equal(calls,0)
  }
})

test('the portal submits a package through the student RPC and drops stale responses',async()=>{
  const context = {accountUser:{id:'student'},profile:{},testRequested:false,adminAccess:false,
    switchingStudent:false,accountClient:{rpc:async (name,args)=>{
      assert.equal(name,'gategrid_plan_request')
      assert.equal(args.p_price,999)
      return {data:{status:'pending'}}
    }}}
  const {orderOperation} = loadScripts(modules,'orderOperation',context)
  assert.equal((await orderOperation({p_action:'apply',p_price:999})).status,'pending')
  context.accountClient.rpc=async()=>{
    context.accountUser={id:'another'}
    return {data:{instructions:'private'}}
  }
  await assert.rejects(orderOperation({p_action:'read'}))
})

test('only standalone HTTPS links are clickable in private messages',()=>{
  const output = []
  const {privateMessage} = loadScripts(modules,'privateMessage',{
    insightText:(_,tag,text)=>{const node={tag,text};output.push(node);return node}
  })
  privateMessage({},'Notes','<img src=x>\njavascript:example\nhttps://example.test/files')
  const links = output.filter(node=>node.tag==='a')
  assert.equal(links.length,1)
  assert.equal(links[0].href,'https://example.test/files')
  assert.equal(links[0].rel,'noopener noreferrer')
  assert.ok(output.some(node=>node.tag==='div' && node.text==='<img src=x>'))
})

test('revision is a separate ₹299 request with its own student status',async()=>{
  const api=loadScripts(modules,'orderOperation,packageFor,orderNoticeText',{
    accountUser:{id:'student'},profile:{},testRequested:false,adminAccess:false,switchingStudent:false,
    accountClient:{rpc:async (name,args)=>{
      assert.equal(name,'gategrid_revision_request')
      assert.equal(args.p_price,299)
      return {data:{status:'pending'}}
    }}
  })
  assert.equal(api.packageFor(299).title,'1 Month · Revision')
  assert.equal((await api.orderOperation({p_action:'apply',p_price:299},'revision')).status,'pending')
  assert.match(api.orderNoticeText({status:'approved'},false,'revision'),/1 Month Revision/)
})

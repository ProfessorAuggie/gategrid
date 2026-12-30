const test = require('node:test')
const assert = require('node:assert/strict')
const {loadScripts} = require('./helpers.cjs')
const {checkPaytmQr, originalFile, paymentImageSource, studentInitials, loadPaymentQr, qrSession} = loadScripts(
  ['requests','payments','admin-qr','admin-requests'],
  'checkPaytmQr,originalFile,paymentImageSource,studentInitials,loadPaymentQr,qrSession',
  {URL,URLSearchParams,accountUser:{id:'student'},adminAccess:false,profile:{},testRequested:false,
    switchingStudent:false,accountClient:{rpc(method,args) {
      assert.equal(method,'gategrid_payment_qr')
      assert.deepEqual(Object.keys(args),['p_order'])
      assert.equal(args.p_order,'order')
      return {data:{mime:'image/png',data:'AAECAw=='}}
    }}}
)

for (const price of [299,599,999,1599]) {
  test('₹'+price+' uses the original bytes, regardless of legacy payment instructions',async()=>{
    const order={price,id:'order',status:'approved',instructions:'https://example.test/old'}
    const file=await loadPaymentQr(order,false)
    assert.equal(paymentImageSource(file),'data:image/png;base64,AAECAw==')
  })
}

test('the student QR is available for one approved request only',async()=>{
  for(const status of ['pending','declined','reported','paid','revoked'])
    await assert.rejects(loadPaymentQr({status,id:'order'},false),/No approved request/)
  await assert.rejects(loadPaymentQr({status:'approved'},false),/No approved request/)
  assert.equal(qrSession('student',false),true)
  assert.equal(qrSession('student',true),false)
  assert.equal(qrSession('other',false),false)
})

test('the reader accepts the configured recipient without a fixed amount',()=>{
  for (const extra of ['','&cu=INR&am=0.00','&am=&pn=Example'])
    checkPaytmQr('upi://pay?pa=Example%40bank'+extra,'example@bank')
})

test('the reader rejects unreadable, alternate and ambiguous payment destinations',()=>{
  for (const text of [undefined,'https://example.test','upi://pay?pa=wrong@bank',
    'upi://pay?pa=example@bank&PA=other@bank','upi://pay?pa=example@bank&am=599',
    'upi://pay?pa=example@bank&am=0&AM=100','upi://pay?pa=example@bank&cu=USD',
    'upi://other?pa=example@bank','upi://user@pay?pa=example@bank'])
    assert.throws(()=>checkPaytmQr(text,'example@bank'))
})

test('only JPEG or PNG originals up to 3 MiB are accepted',async()=>{
  for(const type of ['image/svg+xml','text/html','image/gif','']){
    await assert.rejects(originalFile({type,size:50}),/PNG or JPG/)
    assert.throws(()=>paymentImageSource({mime:type,data:'AA=='}))
  }
  await assert.rejects(originalFile({type:'image/png',size:3145729}),/PNG or JPG/)
  assert.equal(paymentImageSource({mime:'image/jpeg',data:'AA=='}),'data:image/jpeg;base64,AA==')
})

test('request initials handle missing names',()=>{
  assert.equal(studentInitials({name:' Aditi  Rao ' }),'AR')
  assert.equal(studentInitials({email:'demo@example.test'}),'D')
  assert.equal(studentInitials({}),'S')
})

const test = require('node:test')
const assert = require('node:assert/strict')
const {PNG} = require('pngjs')
const jsQR = require('jsqr')
const {loadScripts} = require('./helpers.cjs')

// A small in-memory canvas lets the real encoder and an independent reader
// round-trip the PNG without a browser or any external payment service.
function canvas() {
  let png
  return {
    getContext() {
      png = new PNG({width:this.width,height:this.height})
      return {
        fillRect(x,y,w,h) {
          const value = this.fillStyle==='#fff' ? 255 : 0
          for (let i=y; i<y+h; i++) for (let j=x; j<x+w; j++) {
            const offset = (i*png.width+j)*4
            png.data.fill(value,offset,offset+3)
            png.data[offset+3] = 255
          }
        }
      }
    },
    toDataURL(type) {
      assert.equal(type,'image/png')
      return 'data:image/png;base64,'+PNG.sync.write(png).toString('base64')
    }
  }
}
const recipient = {payee:'example@bank',payeeName:'Example A & B'}
function checkoutScripts(details) {
  const response = (name,args) => {
    assert.equal(name,'gategrid_payment_qr')
    assert.deepEqual(Object.keys(args),['p_order'])
    assert.equal(args.p_order,'order')
    return details
  }
  return loadScripts(['requests','payments','admin-requests'],
    'upiPaymentUri,paymentQrImage,studentInitials,loadPaymentQr,qrSession',{
      accountUser:{id:'student'},adminAccess:false,profile:{},testRequested:false,switchingStudent:false,
      adminOperation:response,accountClient:{rpc:(name,args)=>({data:response(name,args)})},
      window:{qrcode:require('qrcode-generator')},Image:class {async decode(){}},
      document:{createElement:tag=>tag==='canvas'?canvas():{},head:{append:script=>script.onload()}}
    })
}

for (const price of [299,599,999,1599]) {
  test('₹'+price+' approval preview and student QR encode only the authorized payment fields',async()=>{
    const {loadPaymentQr,paymentQrImage} = checkoutScripts({...recipient,orderId:'order',price})
    const order = {id:'order',price,instructions:'https://example.invalid/old'}
    const admin = await loadPaymentQr({...order,status:'pending'},true)
    const student = await loadPaymentQr({...order,status:'approved'},false)
    assert.deepEqual(admin,student)
    const image = await paymentQrImage(student,price)
    const png = PNG.sync.read(Buffer.from(image.src.split(',')[1],'base64'))
    const decoded = jsQR(new Uint8ClampedArray(png.data),png.width,png.height)
    const uri = new URL(decoded.data)
    assert.equal(uri.protocol,'upi:')
    assert.equal(uri.hostname,'pay')
    assert.deepEqual([...uri.searchParams],[
      ['pa',recipient.payee],['pn',recipient.payeeName],['am',price+'.00'],['cu','INR']
    ])
  })
}

const {loadPaymentQr,upiPaymentUri,qrSession,studentInitials} = checkoutScripts({...recipient,orderId:'order',price:299})

test('invalid packages, sessions and unapproved requests cannot open a student QR',async()=>{
  for(const status of ['pending','declined','reported','paid','revoked'])
    await assert.rejects(loadPaymentQr({status,id:'order',price:299},false),/Invalid request/)
  await assert.rejects(loadPaymentQr({status:'approved',price:299},false),/Invalid request/)
  for(const price of [0,300,1.99,'299',null]) assert.throws(()=>upiPaymentUri(recipient,price))
  assert.equal(qrSession('student',false),true)
  assert.equal(qrSession('student',true),false)
  assert.equal(qrSession('other',false),false)
})

test('fail closed when the order ID or amount has changed',async()=>{
  const order = {status:'approved',id:'order',price:599}
  await assert.rejects(loadPaymentQr(order,false),/Request changed/)
  const other = checkoutScripts({...recipient,orderId:'another-order',price:599})
  await assert.rejects(other.loadPaymentQr(order,false),/Request changed/)
})

test('reject missing payees and additional UPI parameters',()=>{
  for(const payee of ['','example@bank&am=5','example@bank?cu=USD',null])
    assert.throws(()=>upiPaymentUri({...recipient,payee},299))
  assert.throws(()=>upiPaymentUri({...recipient,payeeName:''},299))
})

test('request initials handle missing names',()=>{
  assert.equal(studentInitials({name:' Aditi  Rao ' }),'AR')
  assert.equal(studentInitials({email:'demo@example.test'}),'D')
  assert.equal(studentInitials({}),'S')
})

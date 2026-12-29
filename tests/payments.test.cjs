const test = require('node:test')
const assert = require('node:assert/strict')
const {loadScripts} = require('./helpers.cjs')
const {paymentDraft, readPayment, validPaymentLink, studentInitials, legacyCopyValue} = loadScripts(
  ['requests','payments','admin-requests'],
  'paymentDraft,readPayment,validPaymentLink,studentInitials,legacyCopyValue',{URL}
)

const fields = {upi:'  example@bank ',payee:'  A & B Academy ',note:'Use the reference number.'}
for (const price of [299,599,999,1599]) {
  test('UPI payment uses the '+price+' INR order price and encodes payee text',()=>{
    const draft = paymentDraft('upi',fields,price)
    const details = readPayment(draft.text,price)
    const uri = new URL(details.uri)
    assert.equal(uri.protocol,'upi:')
    assert.equal(uri.hostname,'pay')
    assert.equal(uri.searchParams.get('pa'),'example@bank')
    assert.equal(uri.searchParams.get('pn'),'A & B Academy')
    assert.equal(uri.searchParams.get('am'),price.toFixed(2))
    assert.equal(uri.searchParams.get('cu'),'INR')
    assert.equal(details.note,fields.note)
    assert.equal(readPayment(draft.text,price===599?999:599),null)
  })
}

test('the editor rejects incomplete UPI details and ambiguous parameters',()=>{
  for (const bad of ['not an ID','name@','user@bank&am=10','someone@bank\nPayee · other','a@b'])
    assert.ok(paymentDraft('upi',{...fields,upi:bad},599).error)
  for (const bad of ['  ','Name\nDifferent payee'])
    assert.ok(paymentDraft('upi',{...fields,payee:bad},599).error)
  assert.ok(paymentDraft('upi',fields,5).error)
  assert.ok(paymentDraft('upi',{...fields,note:'a'.repeat(1500)},599).error)
})

test('link mode allows only HTTPS destinations without embedded credentials',()=>{
  for (const link of ['javascript:alert(1)','https://','https://a:b@example.test',
    'https://example.test\\@two.example','https://test.example\ncustom','http://example.test'])
    assert.equal(validPaymentLink(link),false)
  const link = 'https://example.test/request?id=12&more=yes'
  const draft = paymentDraft('link',{link,note:'Thanks!'},1599)
  assert.equal(readPayment(draft.text,1599).link,link)
  assert.equal(readPayment(draft.text,1599).note,'Thanks!')
  assert.equal(readPayment(draft.text,599),null)
})

test('custom instructions and existing requests stay readable without automatic payment actions',()=>{
  const note = 'Transfer using your bank app.\nAdd the reference when done.'
  assert.equal(readPayment(note,599),null)
  assert.equal(paymentDraft('custom',{note},599).text,note)
  assert.ok(paymentDraft('custom',{note:'  '},599).error)
  assert.ok(paymentDraft('custom',{note:'x'.repeat(1501)},599).error)
  assert.equal(readPayment('UPI ID · fake@bank&am=0\nPayee · Test\nAmount · ₹599',599),null)
})

test('a single legacy UPI instruction offers the address for copying only',()=>{
  for (const [text,price] of [
    ['Pay 599 example@bank',599],
    ['Pay Rs. 999.00 to example@bank',999],
    ['Pay ₹1,599 example@bank',1599],
    ['UPI ID: example@bank',599]
  ]) {
    assert.equal(legacyCopyValue(text,price),'example@bank')
    assert.equal(readPayment(text,price),null)
  }
})

test('ambiguous or mismatched messages keep the entire instruction intact',()=>{
  for (const text of [
    'Pay 999 example@bank','Pay 599.10 example@bank','Pay 599 example@bank&am=1',
    'Pay 599 example@bank or other@bank','Pay 599\nexample@bank','Pay 599 user@example.test',
    'UPI ID: example@bank\nWait for approval','Email example@bank','example@bank'
  ]) assert.equal(legacyCopyValue(text,599),null)
  assert.equal(legacyCopyValue('UPI ID: example@bank',1),null)
})

test('request initials handle missing names',()=>{
  assert.equal(studentInitials({name:' Aditi  Rao ' }),'AR')
  assert.equal(studentInitials({email:'demo@example.test'}),'D')
  assert.equal(studentInitials({}),'S')
})

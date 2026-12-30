function copyDetail(parent, label, value) {
  const button = insightText(parent,'button','','copyDetail')
  button.type = 'button'
  button.innerHTML = icon('copy')
  insightText(button,'span',label)
  button.setAttribute('aria-live','polite')
  const original = button.innerHTML
  let timer
  button.onclick = async () => {
    clearTimeout(timer)
    try {
      await navigator.clipboard.writeText(value)
      button.textContent = 'Copied ✓'
      feedback(button,true)
    } catch {
      button.textContent = 'Select the text to copy'
    }
    timer = setTimeout(()=>{button.innerHTML=original},2200)
  }
}

function requestSteps(parent,status) {
  const position = ['pending','approved','reported','paid'].indexOf(status)
  if (position<0) return
  const steps = insightText(parent,'ol','','requestSteps')
  steps.setAttribute('aria-label','Request progress')
  for (const [index,label] of ['Requested','Approved','Verification','Unlocked'].entries()) {
    const item = insightText(steps,'li','')
    const done = index<=position
    item.classList.toggle('reached',done)
    if (index===position) item.setAttribute('aria-current','step')
    const dot = insightText(item,'i','')
    const verifying = index===position && status==='reported'
    dot.innerHTML = done ? icon(verifying?'clock':'check') : String(index+1)
    insightText(item,'span',label)
    if (done) moveElement(dot,[{scale:0.7},{scale:1}],250,index*60)
  }
}

function qrSession(user,admin) {
  return user && accountUser?.id===user && !switchingStudent && !profile?.preview &&
    !testRequested && adminAccess===admin
}

// Both previews and checkouts are bound to a server-side order. Neither a
// redirect nor an old payment instruction can supply a recipient or price.
async function loadPaymentQr(order,admin) {
  if (!order.id || !packageFor(order.price) || order.status!==(admin?'pending':'approved'))
    throw Error('Invalid request')
  const params = {p_order:order.id}
  let details
  if (admin) details = await adminOperation('gategrid_payment_qr',params)
  else {
    const {data,error} = await accountClient.rpc('gategrid_payment_qr',params)
    if (error) throw error
    details = data
  }
  if (details?.orderId!==order.id || details.price!==order.price) throw Error('Request changed')
  return details
}

function upiPaymentUri(recipient,price) {
  if (!packageFor(price) || typeof recipient?.payee!=='string' ||
      !/^[a-z0-9._-]+@[a-z0-9.-]+$/i.test(recipient.payee) ||
      typeof recipient.payeeName!=='string' || !recipient.payeeName.trim())
    throw Error('Invalid payment details')
  return 'upi://pay?pa='+recipient.payee+'&pn='+encodeURIComponent(recipient.payeeName)+
    '&am='+price.toFixed(2)+'&cu=INR'
}

// Load the bundled encoder only for authorized payment screens.
let qrEncoder
function loadQrEncoder() {
  if (!qrEncoder) qrEncoder = new Promise((resolve,reject)=>{
    const script = document.createElement('script')
    script.src = 'js/qrcode.js'
    script.onload = () => resolve(Reflect.get(window,'qrcode'))
    script.onerror = () => { qrEncoder=undefined; reject(Error('QR encoder unavailable')) }
    document.head.append(script)
  })
  return qrEncoder
}

async function paymentQrImage(recipient,price) {
  const uri = upiPaymentUri(recipient,price)
  const encoder = await loadQrEncoder()
  const qr = encoder(0,'M')
  qr.addData(uri,'Byte')
  qr.make()
  // Keep a four-module white margin and whole pixels in the downloaded PNG.
  const count = qr.getModuleCount()
  const scale = 12
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = (count+8)*scale
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.fillStyle = '#000'
  for (let y=0; y<count; y++) {
    for (let x=0; x<count; x++) {
      if (qr.isDark(y,x)) ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale)
    }
  }
  const image = new Image()
  image.alt = 'UPI QR to pay '+planPrice(price)+' to '+recipient.payeeName
  image.src = canvas.toDataURL('image/png')
  await image.decode()
  return image
}

function savePaymentQr(parent,image,price) {
  const save = insightText(parent,'a','Save '+planPrice(price)+' QR','saveQr')
  save.insertAdjacentHTML('afterbegin',icon('download'))
  save.href = image.src
  save.download = 'GateGrid-UPI-'+price+'-INR.png'
}

function paymentCard(parent,order,preview=false) {
  const user = accountUser?.id
  const pack = packageFor(order.price)
  if (!pack) throw Error('Unknown package')
  const amount = planPrice(pack.price)
  const box = insightText(parent,'section','','paymentCard')
  const total = insightText(box,'div','','checkoutTotal')
  insightText(total,'small',preview?'Student pays':'Amount due')
  insightText(total,'b',amount,'paymentAmount')
  insightText(total,'span',pack.title)
  const area = insightText(box,'div','','scanArea')
  area.setAttribute('role','status')
  const active = () => area.isConnected && qrSession(user,preview)
  let ready = false
  async function load() {
    if (!active()) return
    area.textContent = 'Preparing UPI QR…'
    try {
      const details = await loadPaymentQr(order,preview)
      if (!active()) return
      const image = await paymentQrImage(details,pack.price)
      if (!active()) return
      area.replaceChildren(image)
      const guide = insightText(area,'div','','qrGuide')
      insightText(guide,'strong',details.payeeName)
      insightText(guide,'span',details.payee,'upiAddress')
      if (preview) {
        insightText(guide,'span','The student’s QR includes '+amount+'. Verify the amount received before unlocking access.')
      } else {
        insightText(guide,'span','Scan or import this QR in your UPI app. Check that it shows '+amount+' and the recipient above before paying.')
        savePaymentQr(guide,image,pack.price)
      }
      ready = true
      if (preview) parent.querySelector('button[type=submit]').disabled = false
    } catch {
      if (!active()) return
      area.textContent = 'Couldn’t verify the payment details. Refresh the request or try again.'
      const retry = insightText(area,'button','Retry','ghost')
      retry.type = 'button'
      retry.onclick = load
    }
  }
  load()
  return () => ready && active()
}

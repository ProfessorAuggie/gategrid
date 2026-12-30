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

// The same private file is displayed and downloaded. The price belongs to
// the order and is never added to the original image or its encoded data.
function paymentImageSource(file) {
  if (!['image/png','image/jpeg'].includes(file?.mime) || typeof file.data!=='string' || !file.data) throw Error('Invalid image')
  return 'data:'+file.mime+';base64,'+file.data
}

async function paymentImage(file) {
  const image = new Image()
  image.alt = 'Paytm QR for Vaibhav Kushwaha'
  image.src = paymentImageSource(file)
  await image.decode()
  return image
}

function qrSession(user,admin) {
  return user && accountUser?.id===user && !switchingStudent && !profile?.preview &&
    !testRequested && Boolean(adminAccess)===admin
}

async function loadPaymentQr(order,admin) {
  if (admin) return adminOperation('gategrid_payment_qr',{})
  if (order.status!=='approved' || !order.id) throw Error('No approved request')
  const {data,error} = await accountClient.rpc('gategrid_payment_qr',{p_order:order.id})
  if (error) throw error
  return data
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
    area.textContent = 'Loading Paytm QR…'
    try {
      const file = await loadPaymentQr(order,preview)
      if (!active()) return
      if (!file?.data) {
        area.textContent = preview ? 'Add your Paytm QR in Plan requests before approving.' :
          'Payment is unavailable. Please wait for the admin to add the QR.'
        return
      }
      const image = await paymentImage(file)
      if (!active()) return
      area.replaceChildren(image)
      const guide = insightText(area,'div','','qrGuide')
      insightText(guide,'strong',preview?'Student preview':'Pay Vaibhav Kushwaha')
      insightText(guide,'span',preview?'Students enter '+amount+' after scanning this QR.':
        'Scan or import the saved QR in your UPI app. Enter '+amount+' and check the recipient before you pay.')
      if (!preview) {
        const save = insightText(guide,'a','Save original QR','saveQr')
        save.insertAdjacentHTML('afterbegin',icon('download'))
        save.href = image.src
        save.download = 'GateGrid-Paytm-'+pack.price+'-INR.'+(file.mime==='image/png'?'png':'jpg')
      }
      ready = true
      if (preview) parent.querySelector('button[type=submit]').disabled = false
    } catch {
      if (!active()) return
      area.textContent = 'Couldn’t load the original QR. Please try again.'
      const retry = insightText(area,'button','Retry','ghost')
      retry.type = 'button'
      retry.onclick = load
    }
  }
  load()
  return () => ready && active()
}

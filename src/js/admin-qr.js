// Read only for the one-time admin check. Never export the canvas.
async function scanOriginalQr(image) {
  if (!Reflect.get(window,'jsQR')) await new Promise((resolve,reject)=>{
    const script = document.createElement('script')
    script.src = 'js/jsQR.js'
    script.onload = () => resolve(true)
    script.onerror = () => reject(Error('Couldn’t load the QR reader. Please try again.'))
    document.head.append(script)
  })
  const canvas = document.createElement('canvas')
  const scale = Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight))
  canvas.width = Math.round(image.naturalWidth*scale)
  canvas.height = Math.round(image.naturalHeight*scale)
  const ctx = canvas.getContext('2d')
  ctx.drawImage(image,0,0,canvas.width,canvas.height)
  const pixels = ctx.getImageData(0,0,canvas.width,canvas.height)
  return Reflect.get(window,'jsQR')(pixels.data,pixels.width,pixels.height)?.data
}

function checkPaytmQr(text,expected) {
  let url
  try { url = new URL(text) } catch { throw Error('Couldn’t read a UPI QR. Choose the original Paytm image.') }
  const params = new URLSearchParams()
  url.searchParams.forEach((value,key)=>params.append(key.toLowerCase(),value))
  if (url.protocol!=='upi:' || url.host!=='pay' || url.username || url.password ||
      (url.pathname && url.pathname!=='/') || url.hash || !expected ||
      params.getAll('pa').length!==1 || params.get('pa').toLowerCase()!==expected.toLowerCase()) {
    throw Error('The QR must pay '+expected+'. Choose the original Paytm image.')
  }
  if (params.getAll('am').length>1 || !/^(?:0+(?:\.0+)?)?$/.test(params.get('am') || '') ||
      params.getAll('cu').some(value=>value.toUpperCase()!=='INR')) {
    throw Error('Choose your original QR without a fixed amount so it works for every plan.')
  }
}

async function originalFile(file) {
  if (!['image/png','image/jpeg'].includes(file.type) || file.size>3145728 || !file.size)
    throw Error('Choose a PNG or JPG file up to 3 MB.')
  const data = await new Promise((resolve,reject)=>{
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(Error('Couldn’t read this file. Try again.'))
    reader.readAsDataURL(file)
  })
  return {mime:file.type,data}
}

async function setupPaymentQr(panel) {
  const user = accountUser?.id
  const active = () => panel.isConnected && qrSession(user,true)
  if (!active()) return
  panel.textContent = 'Checking payment QR…'
  const amounts = [revisionPackage,...planPackages].map(pack=>planPrice(pack.price)).join(' · ')
  let saved
  try {
    saved = await loadPaymentQr(null,true)
    if (!active()) return
    if (saved.data) {
      const image = await paymentImage(saved)
      if (!active()) return
      panel.replaceChildren()
      const details = insightText(panel,'details','','qrCurrent')
      const summary = insightText(details,'summary','')
      summary.innerHTML = icon('scan')+'View saved Paytm QR'
      insightText(summary,'span',amounts)
      details.append(image)
      return
    }
    if (!saved.payee) throw Error('Payment settings missing')
  } catch {
    if (!active()) return
    panel.textContent = 'Couldn’t load your payment QR.'
    insightText(panel,'button','Retry','ghost').onclick = () => setupPaymentQr(panel)
    return
  }
  panel.innerHTML = `<div class="qrIntro">
    <div><strong>One Paytm QR for all paid plans</strong>
    <p>Upload the original once to enable approvals. PNG or JPG up to 3 MB.</p></div>
    <input type="file" accept="image/png,image/jpeg" aria-label="Original Paytm image" hidden>
    <button class="ghost" type="button">${icon('scan')} Add payment QR</button>
  </div><div class="qrStage" role="status"></div>`
  const input = panel.querySelector('input')
  const choose = panel.querySelector('button')
  const stage = panel.querySelector('.qrStage')
  choose.onclick = () => input.click()
  input.onchange = async () => {
    const file = input.files[0]
    if (!file || !active()) return
    input.value = ''
    choose.disabled = true
    stage.textContent = 'Checking QR on this device…'
    try {
      const original = await originalFile(file)
      const image = await paymentImage(original)
      checkPaytmQr(await scanOriginalQr(image),saved.payee)
      if (!active()) return
      stage.replaceChildren(image)
      choose.textContent = 'Choose another file'
      const info = insightText(stage,'div','','qrGuide')
      insightText(info,'strong','UPI ID matches · '+saved.payee)
      insightText(info,'span',amounts)
      insightText(info,'span','Check the original image. Once saved, it cannot be replaced in the portal.')
      const confirm = insightText(info,'button','Save original QR','primary')
      confirm.onclick = async () => {
        if (!active() || !confirm.isConnected || confirm.disabled) return
        confirm.disabled = choose.disabled = true
        confirm.textContent = 'Saving…'
        try {
          const inserted = await adminOperation('gategrid_set_payment_qr',{p_data:original.data,p_mime:original.mime})
          if (!active()) return
          await setupPaymentQr(panel)
          if (active() && inserted===false) insightText(panel,'p','A QR was already saved. It hasn’t been replaced.')
        } catch {
          if (!active()) return
          stage.textContent = 'Couldn’t confirm the upload. Recheck the saved QR before trying again.'
          insightText(stage,'button','Check saved QR','ghost').onclick = () => setupPaymentQr(panel)
        }
      }
    } catch (error) {
      if (active()) stage.textContent = error.message || 'Couldn’t verify this image.'
    } finally {
      choose.disabled = false
    }
  }
}

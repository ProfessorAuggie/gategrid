// Admin-only gallery. The original image is a separate backup and is never
// substituted for a failed payment code.
function setupPaymentQr(panel) {
  const user = accountUser?.id
  const active = () => panel.isConnected && qrSession(user,true)
  const packages = [revisionPackage,...planPackages]
  const details = insightText(panel,'details','','qrCurrent')
  const summary = insightText(details,'summary','')
  summary.innerHTML = icon('scan')+'Plan QR codes'
  insightText(summary,'span',packages.map(pack=>planPrice(pack.price)).join(' · '))
  summary.insertAdjacentHTML('beforeend',icon('chevron'))
  const body = insightText(details,'div','','qrGallery')
  let sequence = 0

  async function load() {
    const current = ++sequence
    const visible = () => active() && details.open && current===sequence
    body.textContent = 'Preparing QR previews…'
    try {
      const recipient = await adminOperation('gategrid_payment_qr',{})
      if (!visible()) return
      body.replaceChildren()
      const picker = insightText(body,'div','','qrPicker')
      picker.setAttribute('role','group')
      picker.setAttribute('aria-label','Preview a plan amount')
      const stage = insightText(body,'div','','qrStage')
      stage.setAttribute('aria-live','polite')
      let selected, firstPreview = true
      async function preview(pack) {
        selected = pack
        for (const button of picker.querySelectorAll('button'))
          button.setAttribute('aria-pressed',String(button.value===String(pack.price)))
        stage.textContent = 'Preparing '+planPrice(pack.price)+' QR…'
        try {
          const image = await paymentQrImage(recipient,pack.price)
          if (!visible() || selected!==pack) return
          stage.replaceChildren(image)
          const guide = insightText(stage,'div','','qrGuide')
          insightText(guide,'strong',planPrice(pack.price)+' · '+pack.title)
          insightText(guide,'span',pack.detail)
          insightText(guide,'b',recipient.payeeName)
          insightText(guide,'span',recipient.payee,'upiAddress')
          savePaymentQr(guide,image,pack.price)
          if (firstPreview && image.getBoundingClientRect().bottom>window.innerHeight-80)
            panel.scrollIntoView({block:'start'})
          firstPreview = false
        } catch {
          if (visible() && selected===pack) stage.textContent = 'Couldn’t create this QR. Select the amount to retry.'
        }
      }
      for (const pack of packages) {
        const button = insightText(picker,'button',planPrice(pack.price))
        button.value = String(pack.price)
        button.onclick = () => preview(pack)
      }
      if (recipient.data && ['image/png','image/jpeg'].includes(recipient.mime)) {
        const backup = insightText(body,'a','Download original Paytm QR (no amount)','qrBackup')
        backup.download = 'GateGrid-Paytm-original.'+(recipient.mime==='image/png'?'png':'jpg')
        backup.href = 'data:'+recipient.mime+';base64,'+recipient.data
      }
      preview(packages[0])
    } catch {
      if (!visible()) return
      body.textContent = 'Couldn’t load QR previews.'
      insightText(body,'button','Retry','ghost').onclick = load
    }
  }
  details.ontoggle = () => {
    if (details.open && active()) load()
    else {
      sequence++
      body.replaceChildren()
    }
  }
}

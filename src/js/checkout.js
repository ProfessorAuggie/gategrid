// This view reports an external payment. Only an admin can verify receipt.
function requestSummary(body,order,pack) {
  const gate = body.closest('.orderGate')
  const active = ['pending','approved','reported','paid'].includes(order.status)
  gate.classList.toggle('trackedOrder',active)
  gate.dataset.status = order.status
  if (!active) {
    const card = insightText(body,'div','','requestState')
    insightText(card,'strong',requestStatus[order.status])
    insightText(card,'span',pack.detail+' · '+planPrice(pack.price))
    return
  }
  const heading = gate.querySelector('.paidTitle')
  heading.querySelector('.orderBadge')?.remove()
  const badge = insightText(heading,'div','','orderBadge')
  badge.innerHTML = icon(['pending','reported'].includes(order.status)?'clock':'check')
  insightText(badge,'span',requestStatus[order.status])
  requestSteps(body,order.status)
}

function checkoutStep(parent,number,title) {
  const section = insightText(parent,'section','','checkoutStep')
  const heading = insightText(section,'h2','')
  insightText(heading,'i',String(number))
  insightText(heading,'span',title)
  return section
}

function checkout(body,order,send) {
  const panel = insightText(body,'div','','checkout')
  const payment = checkoutStep(panel,1,'Make your payment')
  paymentCard(payment,order)
  const report = checkoutStep(panel,2,'Request verification')
  const form = insightText(report,'form','','paymentForm reportForm')
  form.innerHTML = `<div class="enterReference">
    <p>Already paid? Add a reference to help the admin find your payment.</p>
    <label for="paymentReference">Transaction reference <small>Optional</small></label>
    <input name="reference" id="paymentReference" placeholder="Enter the UTR or transaction ID" autocomplete="off" spellcheck="false" maxlength="80">
    <details class="referenceHelp">
      <summary>${icon('bulb')} Where do I find it? ${icon('chevron')}</summary>
      <p>Open the payment in your bank or UPI app’s history. Look for the UTR, UPI reference number or transaction ID. You can leave this field blank.</p>
    </details>
    <button type="submit" class="primary">I’ve paid ${icon('arrow')}</button>
  </div>
  <div class="reviewReference" hidden>
    <p>Confirm that you’ve already paid <strong>${planPrice(order.price)}</strong>. This message won’t charge you.</p>
    <div class="referenceSummary"><small>Transaction reference</small><strong></strong></div>
    <button class="primary" type="button" data-confirm>${icon('send')} Send for verification</button>
    <button class="editReference" type="button">${icon('back')} Edit details</button>
  </div>`
  const entry = form.querySelector('.enterReference')
  const review = form.querySelector('.reviewReference')
  const confirm = form.querySelector('[data-confirm]')
  const input = form.elements.reference
  const summary = review.querySelector('.referenceSummary strong')
  let reference = null
  form.onsubmit = event => {
    event.preventDefault()
    if (entry.hidden || body.inert) return
    reference = input.value.trim() || null
    summary.textContent = reference || 'Not provided'
    entry.hidden = true
    review.hidden = false
    reveal(review)
    confirm.focus()
  }
  form.querySelector('.editReference').onclick = () => {
    review.hidden = true
    entry.hidden = false
    input.focus()
  }
  confirm.onclick = async () => {
    if (review.hidden || body.inert || confirm.disabled) return
    confirm.disabled = true
    const label = confirm.innerHTML
    confirm.textContent = 'Sending…'
    try {
      await send({p_action:'report',p_id:order.id,p_reference:reference})
    } finally {
      if (confirm.isConnected) {
        confirm.disabled = false
        confirm.innerHTML = label
      }
    }
  }
  const safety = insightText(payment.querySelector('.scanArea') ? report : body,'aside','','paymentSafety')
  safety.innerHTML = icon('lock')
  insightText(safety,'span','Pay only once. Check the recipient and amount first. Never share your PIN, OTP or card details.')
  reveal(panel)
}

function orderResult(body,order) {
  const states = {
    pending:['clock','Your request is with the admin','We’ll show payment instructions here as soon as your request is approved.'],
    reported:['check','Payment report sent','The admin will check your payment and unlock your package here. Please don’t pay again.'],
    paid:['crown','Your plan is ready','Payment verified. You can now open your timetable.']
  }
  const [symbol,title,note] = states[order.status]
  const panel = insightText(body,'section','','orderResult')
  const mark = insightText(panel,'div','','resultMark')
  mark.innerHTML = icon(symbol)
  insightText(panel,'h2',title)
  insightText(panel,'p',note)
  const date = new Date(order.updatedAt)
  const when = Number.isFinite(date.getTime()) ? ' · '+date.toLocaleString('en-IN',{
    day:'numeric',month:'short',hour:'numeric',minute:'2-digit'
  }) : ''
  insightText(panel,'small',packageFor(order.price).title+' · '+planPrice(order.price)+when)
  feedback(mark,true)
  return panel
}

// Keep the stored instructions readable for existing versions of the portal.
// The order itself is the only source of the price, including in the UPI URI.
function validPaymentLink(value) {
  if (!/^https:\/\/[^\s\\]+$/i.test(value)) return false
  try {
    const url = new URL(value)
    return !!url.hostname && !url.username && !url.password
  } catch { return false }
}

function paymentDraft(method, fields, price) {
  if (!packageFor(price)) return {error:'Unknown package.'}
  const note = fields.note?.trim() || ''
  let text = note
  if (method==='upi') {
    const name = fields.payee.trim(), id = fields.upi.trim()
    if (!name || name.length>80 || /[\r\n]/.test(name))
      return {field:'payee',error:'Enter the name shown by your UPI app.'}
    if (!/^[a-z0-9][a-z0-9._-]{1,127}@[a-z0-9][a-z0-9.-]{1,62}$/i.test(id))
      return {field:'upi',error:'Use a UPI ID in the format name@bank.'}
    text = 'UPI ID · '+id+'\nPayee · '+name+'\nAmount · '+planPrice(price)
  } else if (method==='link') {
    const url = fields.link.trim()
    if (!validPaymentLink(url)) return {field:'link',error:'Enter a valid HTTPS payment link.'}
    text = 'Payment link · '+planPrice(price)+'\n'+url
  } else if (method!=='custom' || !note) {
    return {field:'note',error:'Enter payment instructions for the student.'}
  }
  if (method!=='custom' && note) text += '\n\n'+note
  if (text.length>1500) return {field:'note',error:'Shorten the instructions by '+(text.length-1500)+' characters.'}
  return {text}
}

function readPayment(text, price) {
  if (!packageFor(price)) return null
  const upi = text.match(/^UPI ID · (.+)\nPayee · (.+)\nAmount · [^\n]+(?:\n\n([\s\S]*))?$/)
  const link = text.match(/^Payment link · [^\n]+\n([^\n]+)(?:\n\n([\s\S]*))?$/)
  // A previous free-text message must never become an arbitrary payment URI.
  if (upi) {
    const fields = {upi:upi[1],payee:upi[2],note:upi[3] || ''}
    if (paymentDraft('upi',fields,price).text!==text) return null
    const uri = 'upi://pay?pa='+encodeURIComponent(fields.upi)+'&pn='+encodeURIComponent(fields.payee)+
      '&am='+price.toFixed(2)+'&cu=INR&tn=GateGrid%20'+(price===revisionPackage.price?'revision':'curated')+'%20plan'
    return {...fields,uri}
  }
  if (link) {
    const fields = {link:link[1],note:link[2] || ''}
    if (paymentDraft('link',fields,price).text===text) return fields
  }
  return null
}

let qrLoading
function localQr() {
  if (!qrLoading) qrLoading = new Promise((resolve,reject)=>{
    const script = document.createElement('script')
    script.src = 'js/qrcode.js'
    script.onload = () => resolve(Reflect.get(window,'qrcode'))
    script.onerror = () => { qrLoading = undefined; reject(Error('QR unavailable')) }
    document.head.append(script)
  })
  return qrLoading
}

async function drawPaymentCode(box, uri) {
  try {
    const generator = await localQr()
    if (!box.isConnected) return
    const code = generator(0,'M')
    code.addData(uri)
    code.make()
    const count = code.getModuleCount()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = (count+8)*6
    canvas.setAttribute('role','img')
    canvas.setAttribute('aria-label','QR code for this UPI payment')
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.fillStyle = '#0d2620'
    for (let row=0;row<count;row++)
      for (let col=0;col<count;col++)
        if (code.isDark(row,col)) ctx.fillRect((col+4)*6,(row+4)*6,6,6)
    box.replaceChildren(canvas)
  } catch {
    box.textContent = 'QR unavailable. You can still use the UPI ID.'
  }
}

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

// Old approvals can contain a single payment instruction typed by the admin.
// Only extract an unambiguous ID for copying. Never synthesize a payment
// destination, payee name or QR code from an unstructured message.
function legacyCopyValue(text,price) {
  if (!packageFor(price)) return null
  const line = text.trim()
  if (/[\r\n]/.test(line)) return null
  const match = line.match(/^(?:pay\s+(?:(?:₹|INR|Rs\.?)\s*)?((?:\d+|\d,\d{3})(?:\.00)?)\s+(?:to\s+)?|UPI\s+ID\s*[:·-]\s*)(\S+)$/i)
  if (!match || (match[1] && Number(match[1].replace(',',''))!==price)) return null
  return /^[a-z0-9][a-z0-9._-]{1,127}@[a-z0-9]{2,63}$/i.test(match[2]) ? match[2] : null
}

function studentQr(box,uri) {
  const toggle = insightText(box,'button','','showQr')
  toggle.type = 'button'
  const area = insightText(box,'div','','scanArea')
  area.id = 'scanPayment'
  toggle.setAttribute('aria-controls',area.id)
  const qr = insightText(area,'div','','qrBox')
  insightText(area,'small','Scan with your UPI app. Check the recipient and amount before paying.')
  let generated = false
  function showCode(show) {
    area.hidden = !show
    toggle.setAttribute('aria-expanded',String(show))
    toggle.innerHTML = icon('scan')+(show?'Hide QR code':'Show QR code')+icon('chevron')
    if (!show || generated) return
    generated = true
    drawPaymentCode(qr,uri).then(()=>{
      const canvas = qr.querySelector('canvas')
      if (!canvas) {
        generated = false
        return
      }
      if (!area.isConnected) return
      const download = insightText(area,'a','','saveQr')
      download.innerHTML = icon('download')+'Save QR image'
      download.download = 'GateGrid-UPI.png'
      download.href = canvas.toDataURL('image/png')
    })
  }
  toggle.onclick = () => {
    showCode(area.hidden)
    if (!area.hidden) reveal(area)
  }
  showCode(matchMedia('(min-width: 780px)').matches)
}

function paymentCard(parent, order, preview=false) {
  const details = readPayment(order.instructions,order.price)
  const box = insightText(parent,'section','','paymentCard')
  const total = preview ? box : insightText(box,'div','','checkoutTotal')
  insightText(total,'small','Amount due')
  insightText(total,'b',planPrice(order.price),'paymentAmount')
  insightText(total,'span',packageFor(order.price).title)
  if (!details) {
    privateMessage(box,preview?'Payment instructions':'Instructions from the admin',order.instructions)
    if (preview) {
      for (const link of box.querySelectorAll('a')) link.removeAttribute('href')
    } else {
      const id = legacyCopyValue(order.instructions,order.price)
      copyDetail(box,id?'Copy UPI ID':'Copy instructions',id || order.instructions)
    }
    return
  }
  if ('uri' in details) {
    if (preview) drawPaymentCode(insightText(box,'div','','qrBox'),details.uri)
    insightText(box,'strong',details.payee)
    insightText(box,'div',details.upi,'payAddress')
    if (!preview) {
      const actions = insightText(box,'div','','payActions')
      copyDetail(actions,'Copy UPI ID',details.upi)
      const pay = insightText(actions,'a','Open UPI app','row paymentLink')
      pay.insertAdjacentHTML('beforeend',icon('external'))
      pay.href = details.uri
      studentQr(box,details.uri)
    }
  } else {
    insightText(box,'strong',new URL(details.link).hostname)
    if (preview) insightText(box,'div',details.link,'payAddress')
    else {
      const link = insightText(box,'a','Open payment link','row paymentLink')
      link.insertAdjacentHTML('beforeend',icon('external'))
      link.href = details.link
      link.target='_blank'
      link.rel='noopener noreferrer'
    }
  }
  if (details.note) insightText(box,'div',details.note,'payNote')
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

// Reuse only the payee fields, only by explicit choice and only in memory.
// Never carry a message, payment link, reference or price to another order.
let recentPayee
function approvalEditor(form, order) {
  form.classList.add('approvalEditor')
  const grid = insightText(form,'div','','paymentGrid')
  grid.innerHTML = `<section class="paymentCompose">
    <h3>Payment method</h3>
    <div class="paymentMethods" role="group" aria-label="Payment method">
      <button type="button" data-method="upi">${icon('scan')} UPI</button>
      <button type="button" data-method="link">${icon('chain')} Payment link</button>
      <button type="button" data-method="custom">${icon('note')} Custom</button>
    </div>
    <div class="payFields" data-inputs="upi">
      <label>Payee name<input name="payee" maxlength="80" placeholder="Name shown in your UPI app" autocomplete="off"></label>
      <label>UPI ID<input name="upi" placeholder="name@bank" maxlength="192" autocapitalize="none" spellcheck="false" autocomplete="off"></label>
      <label class="verifyReceipt"><input type="checkbox" name="reuse">Reuse this payee in this tab</label>
    </div>
    <div class="payFields" data-inputs="link" hidden>
      <label>Payment link<input name="link" type="url" placeholder="https://" maxlength="1100" autocomplete="off" spellcheck="false"></label>
      <small>Use a payment link for ${planPrice(order.price)}. Verify the destination before sending.</small>
    </div>
    <label class="messageField"><span></span>
      <textarea name="instructions" rows="3" maxlength="1500" placeholder="Add a note for the student"></textarea>
    </label>
    <div class="quickText">
      <button type="button" data-insert="amount">+ Amount</button>
      <button type="button" data-insert="next">+ Next steps</button>
      <small class="messageCount"></small>
    </div>
    <span class="draftHint" aria-live="polite"></span>
  </section>
  <section class="paymentPreview" aria-label="Student preview">
    <div class="previewCaption">${icon('eye')} Student preview <span>Live</span></div>
    <div class="previewCard"></div>
  </section>`
  const toggle = insightText(grid,'button','','previewToggle')
  toggle.type = 'button'
  toggle.innerHTML = icon('eye')+'Preview as student'
  toggle.setAttribute('aria-pressed','false')
  toggle.onclick = () => {
    const showPreview = grid.classList.toggle('showPreview')
    toggle.setAttribute('aria-pressed',String(showPreview))
    toggle.innerHTML = showPreview ? icon('note')+'Edit payment details' : icon('eye')+'Preview as student'
    modal.scrollTop = 0
    reveal(grid.querySelector(showPreview?'.paymentPreview':'.paymentCompose'))
  }
  const pick = selector => grid.querySelector(selector)
  const {payee,upi,link,reuse,instructions} = form.elements
  const target = pick('.previewCard')
  const hint = pick('.draftHint')
  const methods = grid.querySelectorAll('[data-method]')
  let method = 'upi', message = '', custom = ''
  if (recentPayee?.owner===accountUser.id) {
    payee.value = recentPayee.payee
    upi.value = recentPayee.upi
    reuse.checked = true
  }
  reuse.onchange = () => { if (!reuse.checked) recentPayee = null }
  function update() {
    const draft = paymentDraft(method,{payee:payee.value,upi:upi.value,link:link.value,note:instructions.value},order.price)
    const field = draft.field==='note' ? instructions : form.elements[draft.field]
    hint.textContent = draft.error && field?.value ? draft.error : ''
    pick('.messageCount').textContent = instructions.value.length+' / 1500'
    const submit = form.querySelector('[type=submit]')
    if (submit) submit.disabled = !draft.text
    target.replaceChildren()
    if (draft.text) {
      paymentCard(target,{...order,instructions:draft.text},true)
    } else {
      const card = insightText(target,'div','','paymentCard')
      insightText(card,'small','Amount due')
      insightText(card,'b',planPrice(order.price),'paymentAmount')
      insightText(card,'span',packageFor(order.price).title)
      const missing = insightText(card,'div','','previewEmpty')
      missing.innerHTML = icon({upi:'scan',link:'chain',custom:'note'}[method])
      insightText(missing,'span',method==='upi'?'Enter the payee and UPI ID to generate a QR code.':
        method==='link'?'The payment destination will appear here.':'Your instructions will appear here.')
      if (method!=='custom' && instructions.value.trim())
        insightText(card,'div',instructions.value.trim(),'payNote')
    }
    return draft.text
  }
  function select(next) {
    if (method==='custom') custom = instructions.value
    else message = instructions.value
    method = next
    for (const option of methods)
      option.setAttribute('aria-pressed',String(option.dataset.method===method))
    for (const group of grid.querySelectorAll('[data-inputs]')) {
      group.hidden = group.dataset.inputs!==method
      for (const input of group.querySelectorAll('input')) input.disabled = group.hidden
    }
    const plain = method==='custom'
    pick('.messageField span').textContent = plain?'Payment instructions':'Message (optional)'
    instructions.rows = plain ? 6 : 3
    instructions.placeholder = plain?'Write instructions or add a link on its own line.':'Add a note for the student'
    instructions.value = plain ? custom : message
    update()
    reveal(target)
  }
  for (const option of methods) option.onclick = () => select(option.dataset.method)
  for (const button of grid.querySelectorAll('[data-insert]')) {
    button.onclick = () => {
      const addition = button.dataset.insert==='amount' ? planPrice(order.price) :
        'After payment, add your transaction reference here and request verification.'
      const start = instructions.selectionStart
      const space = start && !/\s/.test(instructions.value[start-1]) ? ' ' : ''
      if (instructions.value.length+space.length+addition.length-(instructions.selectionEnd-start)>1500) return
      instructions.setRangeText(space+addition,start,instructions.selectionEnd,'end')
      instructions.focus()
      feedback(button,true)
      update()
    }
  }
  grid.oninput = update
  select(method)
  return {
    update,
    remember(){
      if (method==='upi' && reuse.checked && accountUser && !switchingStudent)
        recentPayee = {owner:accountUser.id,payee:payee.value.trim(),upi:upi.value.trim()}
    }
  }
}

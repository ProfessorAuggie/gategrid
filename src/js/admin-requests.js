// The inbox shows status and payment references only to a verified admin.
// A pending request cannot be turned into a grant by the approval action.
function orderActions(status) {
  if (status==='pending') return ['approve','decline']
  if (status==='approved' || status==='reported') return ['confirm','decline']
  if (status==='paid') return ['revoke']
  return []
}

function requestPanel(panel) {
  if (!adminAccess || switchingStudent || profile?.preview || !panel) return
  panel.innerHTML = `<article class="orderInbox">
    <div class="orderTools"><div><h2>Plan requests</h2>
      <p id="queueSummary" role="status">Checking for requests…</p></div>
      <div class="row"><select id="orderFilter" aria-label="Filter by request status">
        <option value="all">All requests</option>
        ${Object.entries(requestStatus).map(([key,label])=>`<option value="${key}">${label}</option>`).join('')}
      </select>
      <button class="tool" id="refreshOrders" aria-label="Refresh requests">${icon('reset')}</button></div>
    </div>
    <div class="queueShortcuts" role="group" aria-label="Quick filters">
      <button data-status="pending">${icon('clock')} To approve <b>—</b></button>
      <button data-status="reported">${icon('check')} To verify <b>—</b></button>
    </div>
    <div class="orderFeedback" role="status" hidden></div>
    <div id="requestList"></div>
    <div class="adminPages row" hidden><button class="ghost">Previous</button><span></span><button class="ghost">Next</button></div>
  </article>`
  const list = panel.querySelector('#requestList')
  const filter = panel.querySelector('#orderFilter')
  const summary = panel.querySelector('#queueSummary')
  const pager = panel.querySelector('.adminPages')
  const [back,next] = pager.querySelectorAll('button')
  const shortcuts = panel.querySelectorAll('[data-status]')
  for (const button of shortcuts) {
    button.onclick = () => {
      filter.value = filter.value===button.dataset.status ? 'all' : button.dataset.status
      index = 0
      load()
    }
  }
  let index = 0, sequence = 0
  async function load() {
    const request = ++sequence
    try {
      const data = await adminOperation('gategrid_admin_plan_requests',{p_status:filter.value,p_page:index})
      if (request!==sequence || !list.isConnected || switchingStudent || !adminAccess) return
      if (index && !data.orders.length) {
        index--
        return load()
      }
      summary.textContent = data.total+' matching request'+(data.total===1?'':'s')+' · Updates automatically'
      for (const button of shortcuts) {
        button.querySelector('b').textContent = button.dataset.status==='pending' ? data.pending : data.reported
        button.setAttribute('aria-pressed',String(filter.value===button.dataset.status))
      }
      list.replaceChildren()
      if (!data.orders.length) insightText(list,'p','No requests here yet.','adminEmpty')
      for (const order of data.orders) {
        const pack = packageFor(order.price)
        if (!pack || !Object.hasOwn(requestStatus,order.status)) continue
        const row = insightText(list,'section','','orderRow')
        reveal(row,Math.min(5,list.children.length-1)*30)
        const who = insightText(row,'div','','requestPerson')
        insightText(who,'i',studentInitials(order))
        insightText(who,'strong',order.name || 'Student')
        insightText(who,'span',order.email)
        const what = insightText(row,'div','')
        insightText(what,'b',planPrice(order.price)+' · '+pack.title)
        insightText(what,'span',new Date(order.updatedAt).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'}))
        const state = insightText(row,'strong',requestStatus[order.status],'statusChip')
        state.dataset.state = order.status
        const buttons = insightText(row,'div','','orderActions')
        for (const action of orderActions(order.status)) {
          const label = {approve:'Approve',decline:'Decline',confirm:'Verify payment',revoke:'Revoke'}[action]
          const button = insightText(buttons,'button',label,action==='approve'||action==='confirm'?'primary':'ghost')
          button.onclick = () => reviewPlanRequest(order,action,()=>{
            const notice = panel.querySelector('.orderFeedback')
            if (!notice) return
            const name = order.name || order.email
            notice.textContent = {
              approve:'Payment instructions sent to '+name+'. Access stays locked until you verify payment.',
              confirm:'Payment confirmed. '+name+' can now open their package.',
              decline:'Request declined for '+name+'.',revoke:'Access revoked for '+name+'.'
            }[action]
            notice.hidden = false
            reveal(notice)
            const revision = notice.textContent
            setTimeout(()=>{if (notice.textContent===revision) notice.hidden=true},6500)
            load()
          })
        }
      }
      pager.hidden = data.total<=20
      back.disabled = index===0
      next.disabled = (index+1)*20>=data.total
      pager.querySelector('span').textContent = 'Page '+(index+1)+' of '+Math.ceil(data.total/20)
    } catch {
      if (list.isConnected && request===sequence) {
        list.textContent = 'Couldn’t load requests. Use Refresh to try again.'
        summary.textContent = 'Requests unavailable'
        pager.hidden = true
      }
    }
  }
  back.onclick = ()=>{index--; load()}
  next.onclick = ()=>{index++; load()}
  filter.onchange = ()=>{index=0; load()}
  panel.querySelector('#refreshOrders').onclick = ()=>{load(); refreshOrderNotice()}
  load()
}

function studentInitials(order) {
  const name = order.name?.trim() || order.email?.split('@')[0] || 'Student'
  return name.split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]).join('').toUpperCase()
}

function reviewPlanRequest(order,action,reload) {
  if (!orderActions(order.status).includes(action) || !adminAccess || profile?.preview) return
  const options = {
    approve:['Approve request','Send payment details','Access stays locked until you verify payment.'],
    confirm:['Verify payment','Confirm receipt & unlock','Check the payment in your own account. A student’s reference alone does not confirm receipt.'],
    decline:['Decline request','Decline request','The student will see that the request was declined and can apply again.'],
    revoke:['Revoke access','Revoke access','This removes the student’s access to the package. They can keep any copies already downloaded.']
  }
  const [heading,buttonLabel,note] = options[action]
  show(order.price===revisionPackage.price?'Admin · 1 Month Revision':'Admin · 1 Year Curated',heading,'<form id="orderReview" class="paymentForm"></form>')
  const form = $('#orderReview')
  const person = insightText(form,'section','','reviewPerson')
  insightText(person,'i',studentInitials(order))
  const who = insightText(person,'div','')
  insightText(who,'strong',order.name || 'Student')
  insightText(who,'span',order.email)
  const pack = insightText(person,'div','','reviewPackage')
  insightText(pack,'strong',planPrice(order.price))
  insightText(pack,'span',packageFor(order.price).title)
  if (action!=='approve') insightText(form,'p',note)
  const addField = (name,title,placeholder,limit)=>{
    const label = insightText(form,'label',title)
    const area = insightText(label,'textarea','')
    area.required = true
    area.name = name
    area.rows = 4
    area.maxLength = limit
    area.placeholder = placeholder
    area.oninput = () => area.setCustomValidity('')
  }
  const editor = action==='approve' ? approvalEditor(form,order) : null
  if (action==='confirm') {
    const receipt = insightText(form,'div','','receiptInfo')
    insightText(receipt,'small','Student reference')
    insightText(receipt,'strong',order.reference || 'No reference provided')
    if (order.reference) copyDetail(receipt,'Copy',order.reference)
    if (order.instructions) {
      const details = insightText(form,'details','','sentDetails')
      insightText(details,'summary','View instructions sent')
      privateMessage(details,'Payment instructions',order.instructions)
    }
    if (order.price>=999) addField('books','Book recommendations','List titles and authors or add a private HTTPS link on its own line.',6000)
    if (order.price===1599) addField('notes','Study notes','Enter your notes or a private HTTPS link on its own line.',6000)
    const label = insightText(form,'label','I have verified receipt of '+planPrice(order.price)+'.','verifyReceipt')
    const checkbox = document.createElement('input')
    checkbox.type = 'checkbox'
    checkbox.required = true
    label.prepend(checkbox)
  }
  const error = insightText(form,'p','','requestError')
  error.setAttribute('role','alert')
  const actions = insightText(form,'div','','orderActions')
  if (editor) {
    const warning = insightText(actions,'small','','lockedMessage')
    warning.innerHTML = icon('lock')
    insightText(warning,'span',note)
  }
  const submit = insightText(actions,'button',buttonLabel,'primary')
  submit.type = 'submit'
  const cancel = insightText(actions,'button','Cancel','ghost')
  cancel.type = 'button'
  cancel.onclick = () => modal.close()
  if (editor) {
    actions.insertBefore(cancel,submit)
    submit.insertAdjacentHTML('afterbegin',icon('send'))
    editor.update()
  }
  form.onsubmit = async event => {
    event.preventDefault()
    if (form.inert || !adminAccess || switchingStudent || profile?.preview) return
    const args = {p_id:order.id,p_action:action}
    if (editor) {
      const instructions = editor.update()
      if (!instructions) return
      args['p_instructions'] = instructions
    }
    for (const field of form.querySelectorAll('textarea[required]')) {
      if (!field.value.trim()) {
        field.setCustomValidity('Enter the details to send.')
        field.reportValidity()
        return
      }
      args['p_'+field.name] = field.value.trim()
    }
    form.inert = true
    error.textContent = ''
    const original = submit.innerHTML
    submit.textContent = editor ? 'Sending…' : 'Saving…'
    try {
      await adminOperation('gategrid_admin_review_plan',args)
      editor?.remember()
      if (form.isConnected && modal.open) modal.close()
      reload()
      refreshOrderNotice()
    } catch {
      form.inert = false
      submit.innerHTML = original
      feedback(submit,false)
      error.textContent = 'Couldn’t save this change. Refresh requests to check the latest status.'
    }
  }
}

// Package descriptions are public. Approval, entitlement and private delivery
// are checked in Supabase for the student's current session.
const revisionPackage = {
  price:299, title:'1 Month · Revision', detail:'One-time payment for the revision timetable', art:'calendar'
}
const planPackages = [
  {price:599, title:'Timetable', detail:'The complete one-year study timetable', art:'calendar'},
  {price:999, title:'Timetable + books', detail:'Timetable and book recommendations', art:'book'},
  {price:1599, title:'Timetable + books + notes', detail:'Timetable, book recommendations and study notes', art:'layers'}
]
const requestStatus = {
  pending:'Under review', approved:'Request approved', reported:'Verifying payment',
  paid:'Payment confirmed', declined:'Request declined', revoked:'Access revoked'
}
const planPrice = value => '₹'+Number(value).toLocaleString('en-IN')
const packageFor = price => price===revisionPackage.price ? revisionPackage : planPackages.find(item=>item.price===price)
const seenKey = (student,plan) => 'gategridOrderSeen-'+student+'-'+plan
const urgentHelp = '<a class="urgentHelp" href="mailto:devbyauggie@gmail.com?subject=Urgent%20GateGrid%20support">Email for urgent help</a>'
let orderNoticeVersion = 0
let noticeStamp

function orderNoticeText(data, admin, plan='original') {
  if (admin) {
    const items = []
    if (data?.pending) items.push(data.pending+' new plan request'+(data.pending===1?'':'s'))
    if (data?.reported) items.push(data.reported+' payment'+(data.reported===1?'':'s')+' to verify')
    return items.join(' · ')
  }
  const name = plan==='revision' ? '1 Month Revision' : '1 Year Curated'
  return ({
    approved:name+' approved. Payment details are ready.',
    paid:'Payment confirmed. '+name+' is ready.',
    declined:name+' request declined.',
    revoked:name+' access revoked.'
  })[data?.status] || ''
}

async function refreshOrderNotice() {
  if (!accountUser || profile?.preview || switchingStudent || document.hidden) return
  const version = ++orderNoticeVersion
  const student = accountUser.id
  try {
    const {data,error} = await accountClient.rpc('gategrid_plan_notice')
    if (error || switchingStudent || accountUser?.id!==student || version!==orderNoticeVersion) return
    const stamp = data?.updatedAt || ''
    const changed = noticeStamp!==undefined && noticeStamp!==stamp
    noticeStamp = stamp
    const badge = $('#orderCount')
    if (badge && adminAccess) {
      const count = data.pending+data.reported
      badge.hidden = !count
      badge.textContent = String(count)
    }
    const gate = $('#orderBody')
    const notice = $('#planNotice')
    const link = notice.querySelector('a')
    const requests = {original:data,revision:data?.revision}
    const plan = adminAccess ? 'original' : Object.keys(requests).find(id=>{
      const order = requests[id]
      return orderNoticeText(order,false,id) &&
        sessionStorage.getItem(seenKey(student,id))!==order.updatedAt
    })
    const message = plan && orderNoticeText(requests[plan],adminAccess,plan)
    notice.hidden = !message || !!gate
    if (!notice.hidden) {
      link.href = adminAccess ? '#admin/requests' : plan==='revision' ? '#plan-request/revision' : '#plan-request'
      link.textContent = message+'  →'
      link.onclick = () => {
        if (adminAccess && location.hash==='#admin/requests') requestPanel($('#requests'))
      }
    }
    if (changed && adminAccess && $('#requestList') && !modal.open) $('#refreshOrders').click()
    if (gate && !adminAccess && gate.dataset.stamp!==undefined && !gate.inert) {
      const id = gate.dataset.plan
      if (gate.dataset.stamp!==(requests[id]?.updatedAt || '')) paidGate(id)
    }
  } catch { /* Manual refresh stays available if polling fails. */ }
}

function watchOrderNotices() {
  if (!accountUser || profile?.preview) return
  document.addEventListener('visibilitychange',refreshOrderNotice)
  window.addEventListener('online',refreshOrderNotice)
  window.addEventListener('hashchange',refreshOrderNotice)
  setInterval(refreshOrderNotice,30000)
  refreshOrderNotice()
}

// Allow links on their own line. Treat messages, names and references as text.
function privateMessage(parent, title, value) {
  const block = insightText(parent,'section','','privateMessage')
  insightText(block,'h3',title)
  for (const line of value.split(/\r?\n/)) {
    if (/^https:\/\/[^\s]+$/i.test(line.trim())) {
      const link = insightText(block,'a',line.trim())
      link.href = line.trim()
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
    } else insightText(block,'div',line)
  }
}

async function orderOperation(params,plan='original') {
  if (!accountUser || switchingStudent || profile?.preview || testRequested || adminAccess)
    throw Error('Sign in as a student')
  const student = accountUser.id
  const result = await accountClient.rpc(plan==='revision'?'gategrid_revision_request':'gategrid_plan_request',params)
  if (result.error || switchingStudent || accountUser?.id!==student) throw Error('Unavailable')
  return result.data
}

async function paidGate(plan='original') {
  const revision = plan==='revision'
  const packages = revision ? [revisionPackage] : planPackages
  const openLabel = revision ? 'Open revision timetable →' : 'Open curated timetable →'
  const chosenKey = 'gategridChosenPackage-'+plan
  const refreshGate = () => paidGate(plan)
  const preview = profile?.preview
  $('#planNotice').hidden = true
  $('#learn').innerHTML = `<article class="paidGate orderGate">
    <div class="orderNav"><a class="backLink row" href="#plans">${icon('back')} Study plans</a>
      <button class="statusRefresh" type="button" hidden>${icon('reset')}<span>Refresh status</span></button></div>
    <div class="row paidTitle">${planArt(plan)}<div>
      <div class="stage">${icon('crown')} Paid plan</div>
      <h1>${plans[plan].name}</h1></div></div>
    <p>${plans[plan].about}</p>
    <div id="orderBody" data-plan="${plan}" aria-live="polite">Checking your request…</div>
    <p id="orderError" role="alert"></p>
    <footer class="orderFoot"><a href="#setup/${revision?'intensive':'annual'}">Use the free ${revision?'three-month':'one-year'} plan ${icon('arrow')}</a>${urgentHelp}</footer>
  </article>`
  const body = $('#orderBody')
  const error = $('#orderError')
  const refresh = $('.statusRefresh')
  // Keep the student's draft intact when checking an unchanged request.
  refresh.onclick = async () => {
    if (body.inert || refresh.disabled) return
    refresh.disabled = true
    const label = refresh.querySelector('span')
    label.textContent = 'Checking…'
    try {
      const latest = await orderOperation({p_action:'read'},plan)
      if (!body.isConnected || switchingStudent || body.inert) return
      if ((latest?.updatedAt || '')!==body.dataset.stamp) return refreshGate()
      error.textContent = ''
      label.textContent = 'Up to date'
      feedback(refresh,true)
    } catch {
      label.textContent = 'Retry refresh'
    } finally {
      refresh.disabled = false
      setTimeout(()=>{
        if (!refresh.disabled && label.textContent==='Up to date') label.textContent = 'Refresh status'
      },2400)
    }
  }
  function fail(reporting=false) {
    if (!body.isConnected || switchingStudent) return
    body.inert = false
    error.textContent = reporting ? 'We couldn’t confirm your report. Check the status before resending. Don’t pay again.' :
      'Couldn’t verify your request. Refresh before trying again.'
    insightText(error,'button','Refresh','ghost').onclick = reporting ? () => refresh.click() : () => refreshGate()
  }
  async function send(params) {
    if (body.inert) return
    body.inert = true
    refresh.disabled = true
    error.textContent = ''
    try {
      const data = await orderOperation(params,plan)
      if (!data) throw Error('Missing request')
      if (body.isConnected) {
        await display(data)
        if (params.p_action==='report') {
          const result = body.querySelector('.orderResult h2')
          if (result) {
            result.tabIndex = -1
            result.focus({preventScroll:true})
            result.scrollIntoView({block:'nearest',behavior:motionEnabled()?'smooth':'instant'})
          }
        }
      }
      refreshOrderNotice()
    } catch { fail(params.p_action==='report') }
    finally { if (body.isConnected) refresh.disabled = false }
  }
  function choose() {
    const form = insightText(body,'form','','packageForm')
    const offer = revision ? `<div class="packageOption revisionOffer">
      <i>${icon(revisionPackage.art)}</i>
      <span><b>Revision timetable only</b><small>One-time payment</small></span>
      <strong>${planPrice(revisionPackage.price)}</strong>
    </div>` : `<fieldset><legend>Choose your package</legend>
     ${packages.map(({price,title,detail,art},i)=>`<label class="packageOption">
       <input type="radio" name="price" value="${price}" ${i===0?'checked':''}>
       <i>${icon(art)}</i><span><b>${title}</b><small>${detail}</small></span><strong>${planPrice(price)}</strong>
     </label>`).join('')}</fieldset>`
    form.innerHTML = `${offer}
     <p>Request access now. After approval, you’ll receive payment instructions here. Your timetable unlocks once the admin verifies payment.</p>
     <button class="primary row" type="submit">${preview?'Test request':accountUser?'Send request':'Sign in to request'} ${icon('arrow')}</button>`
    form.onsubmit = event => {
      event.preventDefault()
      const price = revision ? revisionPackage.price : Number(new FormData(form).get('price'))
      if (preview) return display({price,status:'pending'})
      if (!accountUser) {
        if (!revision) sessionStorage.setItem(chosenKey,String(price))
        return accountPage()
      }
      send({p_action:'apply',p_price:price})
    }
    const saved = Number(sessionStorage.getItem(chosenKey))
    if (!revision && packages.some(pack=>pack.price===saved)) form.querySelector('[value="'+saved+'"]').checked = true
    if (accountUser) sessionStorage.removeItem(chosenKey)
  }
  async function display(order) {
    if (!body.isConnected || switchingStudent) return
    body.inert = false
    body.replaceChildren()
    body.dataset.stamp = order?.updatedAt || ''
    if (preview) insightText(body,'p','Student test · No real request or payment will be sent.','testOrder')
    if (!order) {
      if (hasPlanAccess(plan) && !preview) {
        const open = insightText(body,'a',openLabel,'primary row')
        open.href = '#setup/'+plan
        open.onclick = () => { if (location.hash===open.hash) route() }
        return
      }
      return choose()
    }
    const pack = packageFor(order.price)
    if (!packages.includes(pack) || !Object.hasOwn(requestStatus,order.status)) throw Error('Unknown request')
    if (!preview) sessionStorage.setItem(seenKey(accountUser.id,plan),order.updatedAt)
    requestSummary(body,order,pack)
    refresh.hidden = preview || !['pending','approved','reported'].includes(order.status)
    if (preview) {
      orderResult(body,order)
      insightText(body,'button','Try another package','ghost').onclick = refreshGate
      return
    }
    if (order.status==='declined' || order.status==='revoked') {
      if (revision) installRevision(null)
      else installCurated(null)
      insightText(body,'p','Contact the administrator if you have already paid. You can also submit a new request.')
      return choose()
    }
    if (order.status==='approved') return checkout(body,order,send)
    if (order.status==='pending' || order.status==='reported') return orderResult(body,order)
    if (order.status==='paid') {
      const ok = await refreshPaidPlan(plan)
      if (!body.isConnected || switchingStudent) return
      if (!ok) return fail()
      const panel = orderResult(body,order)
      const open = insightText(panel,'a',openLabel,'primary row')
      open.href = config?.plan===plan ? '#calendar' : '#setup/'+plan
      open.onclick = () => { if (location.hash===open.hash) route() }
      if (order.books && pack.price>=999) privateMessage(body,'Book recommendations',order.books)
      if (order.notes && pack.price===1599) privateMessage(body,'Study notes',order.notes)
    }
  }
  try {
    const order = accountUser && !preview && !adminAccess ? await orderOperation({p_action:'read'},plan) : null
    await display(order)
  } catch {
    if (body.dataset.stamp===undefined) body.replaceChildren()
    fail()
  }
}

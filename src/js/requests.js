// Package descriptions are public. Approval, entitlement and private delivery
// are checked in Supabase for the student's current session.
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
const packageFor = price => planPackages.find(item=>item.price===price)
const urgentHelp = '<a class="urgentHelp" href="mailto:devbyauggie@gmail.com?subject=Urgent%20GateGrid%20support">Email for urgent help</a>'
let orderNoticeVersion = 0
let noticeStamp

function orderNoticeText(data, admin) {
  if (admin) {
    const items = []
    if (data?.pending) items.push(data.pending+' new plan request'+(data.pending===1?'':'s'))
    if (data?.reported) items.push(data.reported+' payment'+(data.reported===1?'':'s')+' to verify')
    return items.join(' · ')
  }
  return ({
    approved:'Your request was approved. Payment details are ready.',
    paid:'Payment confirmed. Your curated plan is ready.',
    declined:'Your curated plan request was declined.',
    revoked:'Your curated plan access has been revoked.'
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
    const message = orderNoticeText(data, adminAccess)
    const gate = $('#orderBody')
    const notice = $('#planNotice')
    const link = notice.querySelector('a')
    const seen = !adminAccess && sessionStorage.getItem('gategridOrderSeen-'+student)===stamp
    notice.hidden = !message || seen || !!gate
    if (message && !notice.hidden) {
      link.href = adminAccess ? '#admin/requests' : '#plan-request'
      link.textContent = message+'  →'
      link.onclick = () => {
        if (adminAccess && location.hash==='#admin/requests') requestPanel($('#requests'))
      }
    }
    if (changed && adminAccess && $('#requestList') && !modal.open) $('#refreshOrders').click()
    if (gate && !adminAccess && gate.dataset.stamp!==undefined && gate.dataset.stamp!==stamp && !gate.inert)
      curatedGate()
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

async function orderOperation(params) {
  if (!accountUser || switchingStudent || profile?.preview || testRequested || adminAccess)
    throw Error('Sign in as a student')
  const student = accountUser.id
  const result = await accountClient.rpc('gategrid_plan_request',params)
  if (result.error || switchingStudent || accountUser?.id!==student) throw Error('Unavailable')
  return result.data
}

async function curatedGate() {
  const preview = profile?.preview
  $('#planNotice').hidden = true
  $('#learn').innerHTML = `<article class="paidGate orderGate">
    <div class="orderNav"><a class="backLink row" href="#plans">${icon('back')} Study plans</a>
      <button class="statusRefresh" type="button" hidden>${icon('reset')}<span>Refresh status</span></button></div>
    <div class="row paidTitle">${planArt('original')}<div>
      <div class="stage">${icon('crown')} Paid plan</div>
      <h1>1 Year · Curated Plan</h1></div></div>
    <p>${plans.original.about}</p>
    <div id="orderBody" aria-live="polite">Checking your request…</div>
    <p id="orderError" role="alert"></p>
    <footer class="orderFoot"><a href="#setup/annual">Use the free one-year plan ${icon('arrow')}</a>${urgentHelp}</footer>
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
      const latest = await orderOperation({p_action:'read'})
      if (!body.isConnected || switchingStudent || body.inert) return
      if ((latest?.updatedAt || '')!==body.dataset.stamp) return curatedGate()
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
    insightText(error,'button','Refresh','ghost').onclick = reporting ? () => refresh.click() : () => curatedGate()
  }
  async function send(params) {
    if (body.inert) return
    body.inert = true
    refresh.disabled = true
    error.textContent = ''
    try {
      const data = await orderOperation(params)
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
    form.innerHTML = `<fieldset><legend>Choose your package</legend>
     ${planPackages.map(({price,title,detail,art},i)=>`<label class="packageOption">
       <input type="radio" name="price" value="${price}" ${i===0?'checked':''}>
       <i>${icon(art)}</i><span><b>${title}</b><small>${detail}</small></span><strong>${planPrice(price)}</strong>
     </label>`).join('')}</fieldset>
     <p>Request access now and pay after approval. You’ll receive payment instructions here in GateGrid.</p>
     <button class="primary row" type="submit">${preview?'Test request':accountUser?'Send request':'Sign in to request'} ${icon('arrow')}</button>`
    form.onsubmit = event => {
      event.preventDefault()
      const price = Number(new FormData(form).get('price'))
      if (preview) return display({price,status:'pending'})
      if (!accountUser) {
        sessionStorage.setItem('gategridChosenPackage',String(price))
        return accountPage()
      }
      send({p_action:'apply',p_price:price})
    }
    const saved = Number(sessionStorage.getItem('gategridChosenPackage'))
    if (packageFor(saved)) form.querySelector('[value="'+saved+'"]').checked = true
    if (accountUser) sessionStorage.removeItem('gategridChosenPackage')
  }
  async function display(order) {
    if (!body.isConnected || switchingStudent) return
    body.inert = false
    body.replaceChildren()
    body.dataset.stamp = order?.updatedAt || ''
    if (preview) insightText(body,'p','Student test · No real request or payment will be sent.','testOrder')
    if (!order) {
      if (hasCurated() && !preview) {
        const open = insightText(body,'a','Open curated timetable →','primary row')
        open.href = '#setup/original'
        open.onclick = () => { if (location.hash===open.hash) route() }
        return
      }
      return choose()
    }
    const pack = packageFor(order.price)
    if (!pack || !Object.hasOwn(requestStatus,order.status)) throw Error('Unknown request')
    if (!preview) sessionStorage.setItem('gategridOrderSeen-'+accountUser.id,order.updatedAt)
    requestSummary(body,order,pack)
    refresh.hidden = preview || !['pending','approved','reported'].includes(order.status)
    if (preview) {
      orderResult(body,order)
      insightText(body,'button','Try another package','ghost').onclick = curatedGate
      return
    }
    if (order.status==='declined' || order.status==='revoked') {
      insightText(body,'p','Contact the administrator if you have already paid. You can also submit a new request.')
      return choose()
    }
    if (order.status==='approved') return checkout(body,order,send)
    if (order.status==='pending' || order.status==='reported') return orderResult(body,order)
    if (order.status==='paid') {
      const ok = await refreshCurated()
      if (!body.isConnected || switchingStudent) return
      if (!ok) return fail()
      const panel = orderResult(body,order)
      const open = insightText(panel,'a','Open curated timetable →','primary row')
      open.href = config?.plan==='original' ? '#calendar' : '#setup/original'
      open.onclick = () => { if (location.hash===open.hash) route() }
      if (order.books && pack.price>=999) privateMessage(body,'Book recommendations',order.books)
      if (order.notes && pack.price===1599) privateMessage(body,'Study notes',order.notes)
    }
  }
  try {
    const order = accountUser && !preview && !adminAccess ? await orderOperation({p_action:'read'}) : null
    await display(order)
  } catch {
    if (body.dataset.stamp===undefined) body.replaceChildren()
    fail()
  }
}

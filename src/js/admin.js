// This flag controls navigation only. All admin operations check privileges
// again in Postgres using the current Supabase session.
let adminAccess = false
async function checkAdmin(client) {
  try {
    const { data, error } = await client.rpc('gategrid_admin_status')
    return error ? null : data === true
  } catch {
    return null
  }
}

function adminDate(date) {
  return date ? new Date(date).toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric'}) : '—'
}

function adminPortal() {
  const area = $('#learn')
  if (profile?.preview) return exitPreview()
  if (!accountUser || !adminAccess) {
    const guest = !accountUser && accountClient && syncState !== 'unavailable'
    const denied = accountUser && adminAccess === false
    area.innerHTML = `<article class="adminGate">
      <span class="tile">${icon('screen')}</span><h1>Admin portal</h1>
      <p>${guest ? 'Sign in with your GateGrid admin account to continue.' :
        denied ? 'Your account does not have admin access. You can still use all student features.' :
          'Couldn’t verify admin access. Check your connection and try again.'}</p>
      <div class="row"><button class="primary">${guest ? 'Sign in' : denied ? 'My account' : 'Retry'}</button>
      <a href="#plans">Study plans ${icon('arrow')}</a></div></article>`
    $('.adminGate button').onclick = guest || denied ? accountPage : () => location.reload()
    return
  }

  area.innerHTML = `<section class="admin">
    <div class="adminTitle row"><div>
      <div class="stage">GateGrid · Admin</div><h1>Admin portal</h1>
      <p>Review student progress and test the current release.</p>
    </div><a class="row primary" href="?preview=student#plans" target="_blank" rel="noopener">
      ${icon('play')} Test as student ${icon('external')}</a></div>
    <div class="adminTabs row">
      <button aria-pressed="true" aria-controls="directory">${icon('person')} Users</button>
      <button aria-pressed="false" aria-controls="requests">${icon('crown')} Plan requests <span id="orderCount" hidden></span></button>
      <button aria-pressed="false" aria-controls="insights">${icon('chart')} Insights</button>
      <button aria-pressed="false" aria-controls="deleted">${icon('trash')} Deleted accounts</button>
      <button aria-pressed="false" aria-controls="release">${icon('code')} Release checks</button>
    </div>
    <section id="directory">
      <div class="adminStats">${[['person','Accounts'],['check','Verified emails'],['calendar','With a plan'],['clock','Signed in · 7 days']]
        .map(([symbol,label]) => `<article><span class="tile">${icon(symbol)}</span><div>${label}<b>—</b></div></article>`).join('')}</div>
      <article class="roster">
        <div class="adminTools row"><div><h2>User directory</h2><p>Select a student to review progress or manage paid access</p></div>
          <div class="row"><label class="search">${icon('search')}<input type="search" placeholder="Name or email" maxlength="254" aria-label="Search by name or email"></label>
          <button class="tool" id="adminRefresh" title="Refresh users" aria-label="Refresh users">${icon('reset')}</button></div>
        </div>
        <div id="userResults" aria-live="polite"></div>
      </article>
    </section>
    <section id="requests" hidden></section>
    <section id="insights" hidden></section>
    <section id="deleted" hidden></section>
    <section id="release" hidden></section>
  </section>`
  const tabs = $('.adminTabs').querySelectorAll('button')
  for (const button of tabs) {
    button.onclick = () => {
      const id = button.getAttribute('aria-controls')
      history.replaceState(null,'',id === 'deleted' || id === 'requests' ? '#admin/'+id : '#admin')
      for (const tab of tabs) {
        const active = tab === button
        tab.setAttribute('aria-pressed', String(active))
        const panel = document.getElementById(tab.getAttribute('aria-controls'))
        panel.hidden = !active
        if (panel.id === 'requests') {
          if (active) requestPanel(panel)
          else panel.replaceChildren()
        }
        if (panel.id === 'deleted') {
          if (active) deletionPanel(panel)
          else panel.replaceChildren()
        }
        if (active && panel.id === 'insights') showInsights(panel)
        if (active && panel.id === 'directory') $('#adminRefresh').click()
        if (active) reveal(panel)
      }
    }
  }
  releaseChecks()
  adminDirectory()
  if (location.hash === '#admin/requests') $('.adminTabs [aria-controls=requests]').click()
  refreshOrderNotice()
  if (location.hash === '#admin/deleted') $('.adminTabs [aria-controls=deleted]').click()
}

async function adminReport(params, insights = false) {
  return adminOperation(insights ? 'gategrid_admin_insights' : 'gategrid_admin_report', params)
}

async function adminOperation(method, params) {
  if (!adminAccess || switchingStudent) throw Error('No access')
  const { data, error } = await accountClient.rpc(method, params)
  if (error) {
    if (error.code === '42501' && page === 'admin') {
      adminAccess = false
      modal.close()
      content.replaceChildren()
      adminPortal()
    }
    throw error
  }
  return data
}

function adminDirectory() {
  const list = $('#userResults')
  const input = $('.adminTools input')
  const stats = document.querySelectorAll('.adminStats b')
  let request = 0, currentPage = 0, timer
  async function load(index) {
    if (!list.isConnected) return
    const id = ++request
    currentPage = index
    list.innerHTML = '<p class="adminEmpty">Loading accounts…</p>'
    try {
      const data = await adminReport({p_search:input.value.trim(), p_page:index})
      if (request !== id || !list.isConnected) return
      const metrics = [data.total, data.verified, data.planned, data.recent]
      stats.forEach((el, i) => { el.textContent = metrics[i].toLocaleString() })
      const offset = index * data.pageSize
      if (!data.users.length && index > 0) return load(0)
      if (!data.users.length) {
        list.innerHTML = '<p class="adminEmpty">' + (input.value.trim() ? 'No matches. Try another name or email.' : 'No accounts yet.') + '</p>'
        return
      }
      list.innerHTML = `<div class="userLine userColumns"><span>Account</span><span>Active plan</span>
        <span>Last sign-in</span><span>Progress saved</span><span></span></div><div class="userRows"></div>
        <div class="adminPages row"><span>${offset+1}–${offset+data.users.length} of ${data.matched}</span>
        <button class="tool" aria-label="Previous page" ${index ? '' : 'disabled'}>${icon('previous')}</button>
        <button class="tool" aria-label="Next page" ${offset+data.users.length < data.matched ? '' : 'disabled'}>${icon('next')}</button></div>`
      const rows = list.querySelector('.userRows')
      for (const user of data.users) {
        const button = document.createElement('button')
        button.className = 'userLine'
        const name = Object.hasOwn(plans, user.plan) ? plans[user.plan].name : 'No active plan'
        button.innerHTML = `<span class="userIdentity"><b></b><span class="verification">${user.verified ? 'Verified' : 'Unverified'}${user.id === accountUser.id ? ' · You' : ''}</span></span>
          <span>${name}</span><span data-label="Last sign-in">${adminDate(user.lastLogin)}</span>
          <span data-label="Saved">${adminDate(user.updated)}</span>${icon('next')}`
        const identity = button.querySelector('b')
        identity.textContent = user.name || user.email || 'No email'
        if (user.name && user.email) {
          const email = document.createElement('span')
          email.className = 'verification'
          email.textContent = user.email
          identity.after(email)
        }
        button.onclick = () => userDetail(user.id)
        rows.append(button)
      }
      const [previous, next] = list.querySelectorAll('.adminPages button')
      previous.onclick = () => load(index-1)
      next.onclick = () => load(index+1)
    } catch {
      if (id !== request || !list.isConnected) return
      stats.forEach(el => { el.textContent = '—' })
      list.innerHTML = '<p class="adminEmpty">Couldn’t load accounts. Refresh the directory to try again.</p>'
    }
  }
  input.oninput = () => {
    request++
    clearTimeout(timer)
    currentPage = 0
    timer = setTimeout(() => load(0), 300)
  }
  $('#adminRefresh').onclick = () => { clearTimeout(timer); load(currentPage) }
  load(0)
}

// Use the same validated plan and study fields that the student sees.
// Never interpolate student email, free text or raw progress into the page.
function studentSummary(snapshot) {
  const { study, config, saved } = readProgress(snapshot)
  const schedules = Object.values(saved).map(plan => {
    const days = makePlan(plan)
    const dates = [...days.keys()]
    const tasks = [...days.values()].flat()
    return {
      title: plans[plan.plan].name, active: plan === config,
      first: dates.length ? fmt(dates[0]) : 'Locked', last: dates.length ? fmt(dates.at(-1)) : 'Unavailable',
      hours: plan.version === 2 && !plan.slots ? plan.hours : null,
      weekly: plan.slots ? weekTotal(plan.slots) : '',
      complete: tasks.filter(task => plan.checked[task.id]).length, total: tasks.length
    }
  })
  const subjectsDone = outline.map((rows,i) => ({
    title: subjects[i][0], total: rows.flat().length, saved: !!study['b'+i],
    complete: rows.reduce((n,row,j) => n + row.filter((_,k) => study[key(i,j,k)]).length,0),
    score: study['score'+i]
  }))
  return { schedules, subjectsDone }
}

function studentProgress(snapshot) {
  if (!snapshot) return '<p>No study progress saved yet.</p>'
  let summary
  try { summary = studentSummary(snapshot) }
  catch { return '<p>This progress record could not be opened.</p>' }
  const { schedules, subjectsDone } = summary
  const topics = subjectsDone.reduce((n,s) => n+s.complete, 0)
  return `<h3>Timetables · ${schedules.length}</h3>` + (schedules.map(plan =>
    `<div class="adminPlan"><b>${plan.title}${plan.active ? ' · Active' : ''}</b>
     <p>${plan.first} – ${plan.last}${plan.weekly ? ' · '+plan.weekly+' per week' : plan.hours ? ' · ' + plan.hours + ' h/day' : ''}</p>
     <p>${plan.complete} of ${plan.total} tasks completed</p>${bar(100*plan.complete/(plan.total||1))}</div>`
  ).join('') || '<p>No timetables saved.</p>') +
  `<h3>Syllabus · ${topics} of ${total} topics</h3>
    <div class="subjectReport"><b>Subject</b><b>Topics</b><b>Quiz</b></div>` +
    subjectsDone.map(s => `<div class="subjectReport"><span>${s.title}${s.saved ? ' · Saved' : ''}</span>
      <span>${s.complete} / ${s.total}</span><span>${s.score || '—'}</span></div>`).join('')
}

async function userDetail(id) {
  show('Admin · Account access', 'Account details', '<div id="userDetail"><p>Opening account…</p></div>')
  const panel = $('#userDetail')
  modal.addEventListener('close', () => { panel.remove() }, {once:true})
  try {
    const user = await adminReport({p_user:id})
    if (!panel.isConnected || !modal.open) return
    if (!user) {
      panel.textContent = 'This account is no longer available.'
      return
    }
    panel.innerHTML = `<strong></strong><p class="detailEmail"></p><p class="detailStudy"></p>
      <p>${user.verified ? 'Verified' : 'Unverified'} · Joined ${adminDate(user.joined)}</p>
      <p>Last sign-in ${adminDate(user.lastLogin)} · Last save ${adminDate(user.updated)}</p><div class="curatedControls"></div><div class="studentAnswers"></div>${studentProgress(user.progress)}`
    panel.querySelector('strong').textContent = user.name || user.email || 'No email'
    panel.querySelector('.detailEmail').textContent = user.name ? user.email : ''
    panel.querySelector('.detailStudy').textContent = profileSummary(user.college, user.year)
    curatedControls(panel.querySelector('.curatedControls'),id,user.email)
    studentAnswers(panel.querySelector('.studentAnswers'),id)
  } catch {
    panel.textContent = 'Couldn’t open this account. Close and retry.'
  }
}

function releaseChecks() {
  const release = document.querySelector('meta[name="gategrid-release"]')
  const sha = release?.getAttribute('content')
  const build = /^[a-f0-9]{40}$/.test(sha) ? sha : null
  const repo = 'https://github.com/ProfessorAuggie/gategrid'
  const key = 'gategridChecks-' + accountUser.id + '-' + (build || 'local')
  const tests = [
    'Open Account and try student onboarding. Check your recommendation.',
    'Compare all five plans. Check that the paid plan stays locked in student test mode.',
    'Run Find my plan. Check break times in the daily schedule and export.',
    'Create a timetable and check the dates and daily hours.',
    'Tick a task, reload the student tab and confirm it stays checked.',
    'With animations on, tap a subject description in Syllabus and a quiz arrow in Practice. Complete a topic and a quiz, then check My progress.',
    'Download the test calendar and check the study sessions.',
    'Refresh Users and confirm the test left live progress unchanged.'
  ]
  $('#release').innerHTML = `<article class="buildInfo"><span class="tile">${icon('code')}</span>
    <div class="stage">Current version</div><h2></h2><p></p>
    ${build ? `<a class="primary row" target="_blank" rel="noopener" href="${repo}/commit/${build}">Review changes ${icon('external')}</a>` : ''}
    <a class="row" target="_blank" rel="noopener" href="${repo}/commits/main/">Commit history ${icon('external')}</a>
    </article><article class="checklist"><div class="row"><h2>Release checklist</h2>
      <button id="clearChecks">Reset</button></div>
      <p>Open “Test as student” in a separate tab. Check off each step here as you go.</p>
      <div id="checkProgress" aria-live="polite"></div>
      ${tests.map(test=>`<label><input type="checkbox">${test}</label>`).join('')}
      <p>Checks stay in this tab for this version.</p></article>`
  $('.buildInfo h2').textContent = build ? decodeURIComponent(release.getAttribute('data-subject')) || 'GateGrid update' : 'Development build'
  $('.buildInfo p').textContent = build ? build.slice(0,7) + ' · Built ' + adminDate(release.getAttribute('data-built')) : 'No deployment ID available.'
  const boxes = Array.from($('.checklist').querySelectorAll('input'))
  function update() {
    const values = boxes.map(box => box.checked ? '1' : '0').join('')
    const done = boxes.filter(box => box.checked).length
    sessionStorage.setItem(key, values)
    $('#checkProgress').innerHTML = done + ' of ' + tests.length + ' checked' + bar(100*done/tests.length)
  }
  const last = sessionStorage.getItem(key) || ''
  boxes.forEach((box, i) => {
    box.checked = last[i] === '1'
    box.onchange = update
  })
  $('#clearChecks').onclick = () => {
    boxes.forEach(box => { box.checked = false })
    update()
  }
  update()
}

// Installation is a browser action. Keep an explicit fallback for Safari and in-app browsers.
let installRequest, installedHere, workerReady, offlineStart, updatedShell
let alertSchedule, reminderSettings, alertSyncFailed
const appView = () => document.documentElement.dataset.installed==='true'
const appleDevice = () => /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1)

function appButtons() {
  document.querySelectorAll('.installAction').forEach(button=>{
    button.toggleAttribute('hidden',!!(installedHere || appView()))
    button.innerHTML = icon('download')+'Download app'
  })
  $('#appBell').classList.toggle('subscribed',!!reminderSettings)
  document.querySelectorAll('.alertsAction').forEach(button=>{
    button.innerHTML = icon('bell')+'Study reminders'
    button.classList.toggle('subscribed',!!reminderSettings)
  })
}

function appConnection() {
  const bar = $('#connectionNotice')
  const offline = !navigator.onLine
  bar.hidden = !offline && !offlineStart && !updatedShell && !alertSyncFailed
  if (bar.hidden) return
  bar.textContent = offline ? offlineStart ?
    'Offline · Guest study only. Account data will be available after reconnecting.' :
    'Offline · Stay on this page until changes sync.' :
    offlineStart ? 'Back online. Reload to open your account.' : updatedShell ? 'An app update is ready.' :
      'Couldn’t sync study reminders. Reload to retry.'
  if (!offline) {
    const reload = document.createElement('button')
    reload.textContent = 'Reload'
    reload.onclick = () => location.reload()
    bar.append(reload)
  }
}

function initAppTools() {
  if (appView()) initInstalled()
  // Both the installed Home tab and the browser dashboard follow local time.
  window.addEventListener('pageshow',refreshHomeClock)
  document.addEventListener('visibilitychange',refreshHomeClock)
  setInterval(refreshHomeClock,30000)
  modal.addEventListener('close',refreshHomeClock)
  offlineStart = !navigator.onLine
  appConnection()
  appButtons()
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault()
    installRequest = event
    if (modal.open && $('#installHelp')) installHelp()
  })
  window.addEventListener('appinstalled',()=>{
    installRequest = null
    installedHere = true
    appButtons()
    if (modal.open && $('#installHelp')) modal.close()
  })
  window.addEventListener('offline',appConnection)
  window.addEventListener('online',()=>{
    appConnection()
    if (canPlan()) syncReminders()
  })
  if (!('serviceWorker' in navigator)) return
  let active = navigator.serviceWorker.controller
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if (active) {
      updatedShell = true
      appConnection()
    }
    active = navigator.serviceWorker.controller
  })
  navigator.serviceWorker.addEventListener('message',event=>{
    if (event.data?.type==='gategrid-open' && ['#timer','#today'].includes(event.data.hash))
      location.hash = event.data.hash
  })
  workerReady = navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'})
    .then(()=>navigator.serviceWorker.ready).catch(()=>null)
}

async function installApp() {
  toggleResources(false)
  toggleNav(false)
  if (!installRequest) return installHelp()
  const request = installRequest
  installRequest = null
  try {
    await request.prompt()
    const choice = await request.userChoice
    if (choice.outcome==='accepted' && modal.open && $('#installHelp')) modal.close()
    else if (modal.open && $('#installHelp')) installHelp()
  } catch { installHelp() }
}

function installHelp() {
  const directions = appleDevice()
    ? 'Open GateGrid in Safari. Tap Share, choose <strong>Add to Home Screen</strong>, then tap Add. Turn on Open as Web App if shown.'
    : /Android/.test(navigator.userAgent)
      ? 'Open GateGrid in Chrome. Tap the three-dot menu, then <strong>Add to Home screen</strong> or <strong>Install app</strong>.'
      : 'In Chrome or Edge, open the browser menu and choose <strong>Install GateGrid</strong> or use the install icon in the address bar. In Safari on Mac, choose File → Add to Dock.'
  show('GateGrid app','Install GateGrid',`<div id="installHelp">
    <div class="appPitch"><img src="assets/icons/icon-192.png" width="54" height="54" alt="">
      <div><strong>Study from your home screen</strong><p>Open GateGrid in its own window. Read public lessons and practise quizzes offline after your first online visit.</p></div></div>
    ${installRequest?'<button class="primary" onclick="installApp()">Install now</button>':'<p>'+directions+'</p>'}
    <p class="fine">Already installed? Open GateGrid from your apps. Sign-in, saved timetables and reminders need internet access.</p>
    </div>`)
}

// Generate only local clock times, event types and task IDs. Paid lesson content never leaves the planner.
function reminderDays(days) {
  const result = {}
  for (const [date,tasks] of days) {
    if (!tasks.length) continue
    const slots = {}
    const rows = sessionRows(tasks)
    let afterBreak = false
    for (const [i,row] of rows.entries()) {
      if (row.startTime==null) {
        slots['untimed-'+i] = ['daily',row.id]
      } else if (row.type==='Break') {
        slots[row.startTime] = ['break',rows[i+1].id]
        afterBreak = true
      } else {
        slots[row.startTime] = [afterBreak?'resume':'study',row.id]
        afterBreak = false
      }
    }
    result[iso(date)] = slots
  }
  return result
}

async function alertRequest(action,data={}) {
  if (!canPlan() || profile.preview || !navigator.onLine) throw Error('Connect to your account first.')
  const owner = profile
  const result = await accountClient.rpc('gategrid_alerts',{p_action:action,p_data:data})
  if (result.error || !result.data || owner!==profile) throw Error('Could not save reminders.')
  return result.data
}

function reminderCalendar() {
  if (!config || !hasPlanAccess(config.plan)) return {}
  if (profile.sync.dirty() || syncState!=='saved') throw Error('Wait for your timetable to sync.')
  return {days:reminderDays(makePlan(config)),revision:profile.sync.version()}
}

async function syncReminders() {
  if (!canPlan() || profile.preview || !navigator.onLine) return
  const current = config
  try {
    const info = await alertRequest('status')
    if (current!==config) return
    reminderSettings = info.settings
    appButtons()
    if (info.needs && config && hasPlanAccess(config.plan))
      await alertRequest('calendar',reminderCalendar())
    alertSchedule = current
    if (alertSyncFailed) {
      alertSyncFailed = false
      appConnection()
    }
    if (reminderSettings && 'Notification' in window && Notification.permission!=='granted') await disconnectPush()
  } catch {
    alertSchedule = undefined
    if (reminderSettings) {
      alertSyncFailed = true
      appConnection()
    }
  }
}

let timerSave = Promise.resolve()
function scheduleTimerReminder(session) {
  if (!reminderSettings?.timers || !canPlan() || profile.preview) return
  const owner = profile
  const data = {deadline:session.deadline || null,rest:!!session.rest}
  timerSave = timerSave.then(()=>owner===profile && alertRequest('timer',data)).catch(()=>{
    const line = $('#focusPanel .fine')
    if (line) line.textContent = 'Timer running locally. Couldn’t sync the timer reminder.'
  })
}

async function disconnectPush() {
  if (!canPlan() || profile.preview) return
  try { await alertRequest('disable') } catch { /* Session deletion also removes the device. */ }
  try {
    const registration = await navigator.serviceWorker?.getRegistration()
    const subscription = await registration?.pushManager?.getSubscription()
    if (subscription) await subscription.unsubscribe()
  } catch { /* The server registration is independent of browser permissions. */ }
  reminderSettings = null
  appButtons()
}

function reminderInfo(text,action='') {
  show('GateGrid app','Study reminders',`<div class="reminderInfo"><p>${text}</p>${action}</div>`)
}

async function reminderPanel() {
  toggleResources(false)
  toggleNav(false)
  if (profile?.preview) return reminderInfo('Study reminders use your personal device. Exit student test mode to set them up.')
  if (!navigator.onLine || offlineStart) return reminderInfo('Connect to the internet and reopen GateGrid to manage reminders.')
  if (appleDevice() && !matchMedia('(display-mode: standalone)').matches && !Reflect.get(navigator,'standalone')) return reminderInfo('On iPhone or iPad, add GateGrid to your Home Screen and open it there. Notifications require iOS or iPadOS 16.4 or later.',
    '<button class="primary" onclick="installHelp()">How to install</button>')
  if (!canPlan()) return reminderInfo('Sign in to set up daily reminders, scheduled study sessions and 10-minute breaks on this device.',
    '<button class="primary" onclick="accountPage()">Sign in</button>')
  if (!workerReady || !('PushManager' in window) || !('Notification' in window))
    return reminderInfo('This browser does not support web push. Try opening GateGrid in Chrome, Edge, Firefox or Safari.')
  if (Notification.permission==='denied') return reminderInfo('Notifications are blocked. Allow notifications for GateGrid in your browser or device settings, then reopen this screen.')
  reminderInfo('Checking this device…')
  const pending = $('.reminderInfo')
  try {
    const [info,reg] = await Promise.all([alertRequest('status'),Promise.race([workerReady,new Promise(resolve=>setTimeout(()=>resolve(null),12000))])])
    if (!reg?.pushManager || !info.key) throw Error()
    const subscription = await reg.pushManager.getSubscription()
    if (!modal.open || !pending.isConnected) return
    reminderSettings = subscription && info.settings
    reminderForm(reg,info.key)
  } catch {
    if (modal.open && pending.isConnected) reminderInfo('Couldn’t connect to reminders. Check your connection and reload GateGrid.',
      '<button class="ghost" onclick="reminderPanel()">Try again</button>')
  }
}

function reminderForm(reg,keyString,message='') {
  const current = reminderSettings
  const options = current || {daily:420,study:true,breaks:true,timers:true}
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const item = (field,title,detail,checked,extra='')=>`
    <div class="alertChoice"><label><input type="checkbox" name="${field}" ${checked?'checked':''}>
    <span><b>${title}</b>${detail}</span></label>${extra}</div>`
  show('GateGrid · This device','Study reminders',`<form id="reminderForm">
    <div class="deviceState">${icon('bell')}<b>${current?'On':'Off'}</b> · ${zone.replaceAll('_',' ')}</div>
    ${item('daily','Daily reminder',config?'On study days with unfinished work.':'A daily nudge to start studying.',options.daily!=null,
      `<input aria-label="Daily reminder time" type="time" name="time" value="${inputClock(options.daily??420)}" required>`)}
    ${item('study','Study sessions','When a scheduled block starts.',options.study)}
    ${item('breaks','10-minute breaks','When a break starts and when it ends.',options.breaks)}
    ${item('timers','Focus timer','When your focus or break timer ends.',options.timers)}
    ${!config?'<p class="fine"><a href="#plans">Set up a timetable</a> to get session and break alerts.</p>':''}
    <p class="fine">Alerts can appear on your lock screen. Delivery depends on your device and connection. Timers are checked every minute.</p>
    <div role="status" id="alertFeedback"></div>
    <button class="primary" type="submit">${current?'Save changes':'Enable reminders'}</button>
    ${current?'<div class="alertButtons"><button type="button" id="testAlert">Send test</button><button type="button" id="stopAlerts">Turn off</button></div>':''}
    </form>`)
  const form = $('#reminderForm')
  const status = $('#alertFeedback')
  status.textContent = message
  const control = name=>form.elements.namedItem(name)
  const changeDaily = ()=>{control('time').disabled=!control('daily').checked}
  control('daily').onchange = changeDaily
  changeDaily()
  const busy = active=>form.querySelectorAll('button').forEach(b=>b.disabled=active)
  form.onsubmit = async e=>{
    e.preventDefault()
    const settings = {daily:control('daily').checked?timeInMinutes(control('time').value):null,
      study:control('study').checked,breaks:control('breaks').checked,timers:control('timers').checked}
    if (settings.daily==null && !settings.study && !settings.breaks && !settings.timers) {
      status.textContent = current?'Choose an alert or use Turn off.':'Choose at least one reminder.'
      return
    }
    if (!config && settings.daily==null && !settings.timers) {
      status.textContent = 'Set up a timetable first or select a daily or timer reminder.'
      return
    }
    busy(true)
    status.textContent = 'Connecting this device…'
    let created
    try {
      const bytes = Uint8Array.from(atob(keyString.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
      // subscribe() runs directly from the tap so Safari retains user activation.
      const subscription = current ? await reg.pushManager.getSubscription() :
        (created = await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes}))
      if (!subscription) throw Error()
      const result = await alertRequest('enable',{subscription:subscription.toJSON(),zone,settings,...reminderCalendar()})
      reminderSettings = result.settings
      alertSchedule = config
      appButtons()
      if (focusSession?.deadline) scheduleTimerReminder(focusSession)
      if (modal.open && form.isConnected) reminderForm(reg,keyString,'Reminders saved for this device.')
    } catch {
      if (created) await created.unsubscribe().catch(()=>{})
      status.textContent = Notification.permission==='denied'?'Allow notifications in your device or site settings to continue.':
        profile?.sync.dirty()?'Wait for your timetable to sync and retry.':'Couldn’t enable reminders. Check notification permission and your connection.'
    } finally { busy(false) }
  }
  if (!current) return
  $('#testAlert').onclick = async ()=>{
    busy(true)
    try {
      await alertRequest('test')
      status.textContent = 'Test queued. Look for a notification within a minute.'
    } catch { status.textContent = 'Couldn’t queue a test. Wait one minute and retry.' }
    finally { busy(false) }
  }
  $('#stopAlerts').onclick = async ()=>{
    busy(true)
    try {
      await alertRequest('disable')
      reminderSettings = null
      appButtons()
      const subscription = await reg.pushManager.getSubscription().catch(()=>null)
      if (subscription) await subscription.unsubscribe().catch(()=>{})
      if (modal.open && form.isConnected) reminderForm(reg,keyString,'Reminders turned off for this device.')
    } catch { status.textContent = 'Couldn’t turn off reminders. Check your connection and retry.' }
    finally { busy(false) }
  }
}

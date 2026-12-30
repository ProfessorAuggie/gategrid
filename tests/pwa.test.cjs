const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { runInNewContext, Script } = require('node:vm')
const { loadScripts, loadPlanner, source, read } = require('./helpers.cjs')
const { makeWorker } = require('../scripts/service-worker.cjs')

const { reminderDays } = loadScripts(['planner/schedule','app-tools'],'reminderDays')
test('study reminders use local timetable minutes, skip empty days and omit lesson titles',()=>{
  const day = Date.UTC(2027,1,3)
  const task = {id:'0-a',type:'Study',title:'Private lesson',spans:[
    {startTime:480,minutes:50},{startTime:540,minutes:40,rest:true}
  ]}
  const days = reminderDays(new Map([[day,[task]],[day+86400000,[]]]))
  assert.deepEqual(structuredClone(days),{
    '2027-02-03':{480:['study','0-a'],530:['break','0-a'],540:['resume','0-a']}
  })
})

test('a full plan fits the reminder calendar and preserves untimed checklist items',()=>{
  const {makePlan} = loadPlanner()
  const days = makePlan({version:2,plan:'annual',start:'2027-02-01',week:[0,1,2,3,4,5,6],time:'08:00',hours:5,mode:'start'})
  const calendar = reminderDays(days)
  assert.equal(calendar['2027-02-01'][480][0],'study')
  assert.ok(Object.values(calendar['2028-01-31']).some(([kind,id])=>kind==='daily' && id))
  assert.ok(JSON.stringify(calendar).length<750000)
})

const origin = 'https://gategrid.vercel.app'
function worker(overrides={}) {
  const events = {}
  const self = {location:{origin}, addEventListener:(name,fn)=>events[name]=fn,...overrides}
  const caches = {open:async()=>({match:async path=>path})}
  runInNewContext(makeWorker(source),{self,caches,URL})
  return events
}

test('the offline cache handles only the public app and static files',async()=>{
  const events = worker()
  const cached = (path,method='GET',headers={})=>{
    let result
    const request = new Request(new URL(path,origin),{method,headers})
    events.fetch({request,respondWith:value=>result=value})
    return result
  }
  assert.equal(await cached('/'),'/')
  assert.equal(await cached('/index.html'),'/')
  assert.equal(await cached('/assets/icons/mark.svg'),'/assets/icons/mark.svg')
  for (const path of ['/?code=callback','/rest/v1/rpc/gategrid_alerts','/admin','/sw.js','https://example.com/'])
    assert.equal(cached(path),undefined)
  assert.equal(cached('/','POST'),undefined)
  assert.equal(cached('/','GET',{Authorization:'Bearer example'}),undefined)
  assert.equal(cached('/','GET',{Range:'bytes=0-50'}),undefined)
})

test('push text is fixed and notification taps open the right view',async()=>{
  const shown = [], opened = []
  const events = worker({
    registration:{showNotification:(title,data)=>shown.push({title,...data})},
    clients:{matchAll:async()=>[],openWindow:url=>opened.push(url)}
  })
  let work
  const waitUntil = promise=>work=promise
  for (const kind of ['daily','study','break','resume','focusEnd','breakEnd','test','unexpected']) {
    events.push({data:{json:()=>({kind,title:'Private data'})},waitUntil})
    await work
    const notification = shown.at(-1)
    assert.doesNotMatch(JSON.stringify(notification),/Private data/)
    if (kind==='break') assert.match(notification.title,/10-minute/)
    events.notificationclick({notification:{...notification,close(){}},waitUntil})
    await work
    assert.equal(opened.at(-1),kind.endsWith('End')?'/#timer':'/#today')
  }
})

test('push taps reuse a running app and leave sign-in callbacks alone',async()=>{
  let received, work
  const events = worker({clients:{matchAll:async()=>[
    {url:origin+'/?code=login',focus:()=>assert.fail('Callback interrupted')},
    {url:origin+'/#plans',focus(){},postMessage:event=>received=event}
  ]}})
  events.notificationclick({notification:{close(){},data:{kind:'study'}},waitUntil:promise=>work=promise})
  await work
  assert.equal(received.hash,'#today')
})

if (process.env.GATEGRID_TEST_BUILD==='1') test('the built app uses versioned scripts and caches only the live bundle',()=>{
  const built = name=>readFileSync(join(source,'../dist',name),'utf8')
  const html = built('index.html')
  const sw = built('sw.js')
  assert.equal((html.match(/<link rel="stylesheet"/g)||[]).length,1)
  const scripts = [...html.matchAll(/<script[^>]* src="([^"]+)"/g)].map(m=>m[1])
  assert.ok(scripts.length<=3)
  const app = scripts.at(-1)
  assert.match(app,/^bundles\/app-[a-f0-9]{16}\.js$/)
  const code = built(app)
  new Script(code)
  assert.ok(code.includes(read('js/app-tools.js')))
  for (const script of scripts) assert.ok(sw.includes('"'+script+'"'))
  assert.doesNotMatch(sw,/js\/content\/schedules\.js|__RELEASE__|PUBLIC_FILES/)
})

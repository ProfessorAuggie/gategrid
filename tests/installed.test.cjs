const test = require('node:test')
const assert = require('node:assert/strict')
const { runInNewContext } = require('node:vm')
const { read, loadScripts } = require('./helpers.cjs')

test('installed launches and the manifest shortcut open Home without changing browser defaults',()=>{
  const manifest = JSON.parse(read('manifest.webmanifest'))
  assert.equal(manifest.display,'standalone')
  assert.equal(manifest.id,'./')
  assert.equal(manifest.start_url,'./#home')
  assert.deepEqual(manifest.shortcuts.map(s=>s.url),['./#today','./#timer','./#practice','./#progress'])
  const boot = read('index.html').match(/<script>([\s\S]*?)<\/script>/)[1]
  function launch({hash='',ios=false,standalone=false}={}) {
    const documentElement = {dataset:{}}
    const viewport = {content:'width=device-width'}
    runInNewContext(boot,{location:{hash},navigator:{standalone:ios},preferences:{},
      matchMedia:q=>({matches:standalone && q.includes('display-mode: standalone')}),
      document:{documentElement,querySelector:()=>viewport}})
    const installed = documentElement.dataset.installed==='true'
    assert.equal(viewport.content.includes('viewport-fit=cover'),installed)
    return installed
  }
  assert.equal(launch(),false)
  assert.equal(launch({hash:'#plans'}),false)
  assert.equal(launch({hash:'#home'}),true)
  assert.equal(launch({ios:true}),true)
  assert.equal(launch({standalone:true,hash:'#practice'}),true)
})

const {homeBlock} = loadScripts(['planner/schedule','installed'],'homeBlock')
const tasks = [
  {type:'Study',id:'first',title:'First task',spans:[
    {startTime:480,minutes:50},{startTime:540,minutes:35,rest:true}]},
  {type:'Study',id:'next',title:'Second task',startTime:650,minutes:25}
]
test('Home follows the local session clock, including breaks and gaps',()=>{
  assert.equal(homeBlock(tasks,{},479).label,'Up next')
  assert.equal(homeBlock(tasks,{},480).row.blockIndex,0)
  assert.equal(homeBlock(tasks,{},529).label,'Now')
  assert.equal(homeBlock(tasks,{},530).row.type,'Break')
  assert.equal(homeBlock(tasks,{},539).row.type,'Break')
  assert.equal(homeBlock(tasks,{},540).row.blockIndex,1)
  assert.equal(homeBlock(tasks,{},575).row.id,'next')
  assert.equal(homeBlock(tasks,{},675).label,'Catch up')
})

test('completed tasks no longer suggest a timer or break and untimed items still open the calendar',()=>{
  const complete = {first:true,next:true}
  assert.equal(homeBlock(tasks,{first:true},532).row.id,'next')
  assert.equal(homeBlock(tasks,complete,532),null)
  assert.equal(homeBlock([],{},360),null)
  assert.equal(homeBlock([{id:'last',title:'Final checklist'}],{},600).label,'To do')
})

test('Home has no access to a paid timetable after access is lost',()=>{
  const {dashboardTimetable} = loadScripts(['study/dashboard'],'dashboardTimetable',{
    hasPlanAccess:()=>false,makePlan:()=>assert.fail('No paid schedule without access')
  })
  const data = dashboardTimetable({plan:'revision'})
  assert.equal(data.href,'#setup/revision')
  assert.equal(data.days,undefined)
})

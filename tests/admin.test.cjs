const test = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { loadScripts, sampleRevision } = require('./helpers.cjs')

test('admin navigation fails closed unless the verified server result is true', async () => {
  const { checkAdmin } = loadScripts(['admin'], 'checkAdmin')
  for (const payload of [{data:true}, {data:false}, {data:'true'}, {data:true,error:{code:'42501'}}]) {
    const result = await checkAdmin({rpc: async name => {
      assert.equal(name,'gategrid_admin_status')
      return payload
    }})
    assert.equal(!!result, payload.data === true && !payload.error)
  }
  assert.equal(await checkAdmin({rpc:async()=>{throw Error('Offline')}}),null)
})

test('directory and detail requests use the guarded report, and stop when switching accounts', async () => {
  const calls = []
  const api = loadScripts(['admin'], 'adminReport, grant: () => { adminAccess = true }, stop: () => { switchingStudent = true }', {
    switchingStudent:false,
    accountClient:{rpc:async(name,params)=>{calls.push([name,params]);return {data:[]}}}
  })
  await assert.rejects(api.adminReport({}))
  api.grant()
  await api.adminReport({p_search:'alice',p_page:2})
  await api.adminReport({p_user:'example'})
  api.stop()
  await assert.rejects(api.adminReport({p_user:'example'}))
  assert.deepEqual(calls,[
    ['gategrid_admin_report',{p_search:'alice',p_page:2}],
    ['gategrid_admin_report',{p_user:'example'}]
  ])
})

test('student summaries validate progress, count only scheduled tasks and omit free text', () => {
  const {studentSummary, studentProgress, installRevision} = loadScripts(
    ['content/syllabus','content/subjects','content/curated','content/schedules','planner/templates',
      'planner/schedule','planner/calendar','progress','admin'],
    'studentSummary, studentProgress, installRevision', {
      key: (i,j,k) => 'item-' + i + '-' + j + '-' + k,
      sessionStorage:{}, bar:()=>'', total:156
    })
  installRevision(sampleRevision())
  const record = {
    schema:1,active:'revision',study:{'item-0-0-0':true,score0:'2 / 3',score1:'<img>',b1:true},
    saved:{revision:{plan:'revision',version:2,start:'2027-01-02',hours:8,time:'08:00',
      week:[1,2,3,4,5,6,0], checked:{'0-learn':true,'unknown-task':true}}}
  }
  const { schedules,subjectsDone } = studentSummary(record)
  assert.equal(schedules[0].complete,1)
  assert.equal(schedules[0].active,true)
  assert.equal(subjectsDone[0].complete,1)
  assert.equal(subjectsDone[0].score,'2 / 3')
  assert.equal(subjectsDone[1].saved,true)
  assert.doesNotMatch(studentProgress(record),/<img>/)
  assert.match(studentProgress(null),/No study progress/)
  assert.match(studentProgress({...record,schema:99}),/could not be opened/)
})

test('student preview stores a separate revision in this tab and can retry failed writes', () => {
  const { previewSync } = loadScripts(['preview'],'previewSync',{crypto:{randomUUID}})
  const data = new Map()
  let full = false
  const storage = {
    getItem:key=>data.get(key),
    setItem:(key,value)=>{if(full)throw Error('Storage full');data.set(key,value)}
  }
  const statuses=[]
  const preview=previewSync('owner',storage,status=>statuses.push(status))
  preview.save({study:{b1:true}})
  const first = preview.read()
  assert.ok(preview.current(first.revision))
  assert.equal(previewSync('another',storage,()=>{}).read(),null)
  full=true
  preview.save({study:{b2:true}})
  assert.ok(preview.dirty())
  assert.ok(!preview.current(first.revision))
  full=false
  preview.retry()
  assert.equal(preview.read().progress.study.b2,true)
  assert.ok(!preview.current(first.revision))
  assert.deepEqual(statuses,['saved','error','saved'])
  assert.deepEqual([...data.keys()],['gategridPreview-owner'])
})

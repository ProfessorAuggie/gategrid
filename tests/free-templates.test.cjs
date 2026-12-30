const test = require('node:test')
const assert = require('node:assert/strict')
const { runInNewContext } = require('node:vm')
const { read, exampleFreeTemplates } = require('./helpers.cjs')
const { loadFreeTemplates, validateTemplates, withFreeTemplates } = require('../scripts/free-templates.cjs')

const records = () => Object.entries(exampleFreeTemplates()).map(([plan,schedule])=>({plan,schedule}))

test('tracked sources contain descriptions only and the generated catalog contains only public blocks', async () => {
  const metadata = read('js/content/schedules.js')
  assert.deepEqual(Object.keys(runInNewContext(metadata + '\n;schedules')), [])
  const config = {url:'https://example.supabase.co', key:'sb_publishable_example'}
  const catalog = await loadFreeTemplates(config,async (url,options) => {
    assert.equal(url,config.url + '/rest/v1/gategrid_free_templates?select=plan,schedule')
    assert.deepEqual(options.headers,{apikey:config.key})
    return Response.json(records().reverse().map(row=>({...row,extra:'unused field'})))
  })
  const built = withFreeTemplates(metadata,catalog)
  assert.doesNotMatch(built,/unused field|sb_publishable_example/)
  const plans = runInNewContext(built + '\n;schedules')
  assert.deepEqual(JSON.parse(JSON.stringify(plans)),exampleFreeTemplates())
})

test('incomplete, duplicate and non-free catalogs stop the build', () => {
  const rows = records()
  for (const example of [null,[],rows.slice(1),[rows[0],rows[1],rows[0]],
    ...['original','revision','other'].map(plan=>[...rows.slice(1),{...rows[0],plan}])]) {
    assert.throws(()=>validateTemplates(example),/template/)
  }
})

test('bad durations, markup and unknown lesson codes never enter generated schedules', () => {
  for (const [field,value] of [[0,0],[0,1.5],[0,99],[1,'<b>invalid</b>'],[2,null],[3,'99'],[3,'1']]) {
    const rows = records()
    rows[0].schedule[0][field] = value
    assert.throws(()=>validateTemplates(rows),/Invalid|Wrong day count/)
  }
})

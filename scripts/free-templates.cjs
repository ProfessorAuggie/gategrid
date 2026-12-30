const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { runInNewContext } = require('node:vm')
const { accountAssets } = require('./accounts.cjs')

// Derive lengths and lesson indexes from the same local metadata as the planner.
// Remote rows are always JSON data, never executed as code.
function localContent(name, variable) {
  const source = readFileSync(join(__dirname, '../src/js/content', name + '.js'), 'utf8')
  return runInNewContext(source + '\n;' + variable)
}
const plans = localContent('schedules', 'plans')
const subjects = localContent('subjects', 'subjects')
const freePlans = ['intensive', 'structured', 'annual']

function validateTemplates(records) {
  if (!Array.isArray(records) || records.length !== freePlans.length)
    throw Error('Expected all three free timetable templates.')
  const result = {}
  for (const {plan, schedule} of records) {
    if (!freePlans.includes(plan) || Object.hasOwn(result, plan) || !Array.isArray(schedule))
      throw Error('Unexpected or duplicate timetable template.')
    let days = 0
    for (const row of schedule) {
      if (!Array.isArray(row) || row.length !== 4 ||
          !Number.isInteger(row[0]) || row[0] < 1 ||
          !row.slice(1).every(v => typeof v === 'string' && !/[<>\r\n]/.test(v)) ||
          !row[1].trim()) throw Error('Invalid block in the ' + plan + ' template.')
      const codes = row[3] ? row[3].split(' ') : []
      if (codes.some(code => !/^\d\d$/.test(code) || !subjects[Number(code[0])]?.[Number(code[1]) + 2]))
        throw Error('Invalid lesson in the ' + plan + ' template.')
      days += row[0]
    }
    if (days !== plans[plan].days) throw Error('Wrong day count for the ' + plan + ' template.')
    result[plan] = schedule
  }
  return result
}

async function loadFreeTemplates(assets, request = fetch) {
  // A guest-only build may read the published course catalog without enabling accounts.
  const {url,key} = assets || accountAssets(require('./production.json'))
  const endpoint = url + '/rest/v1/gategrid_free_templates?select=plan,schedule'
  for (let attempt = 1; attempt <= 3; attempt++) {
    let records
    try {
      const response = await request(endpoint, {
        headers: { apikey:key }, redirect:'error', signal:AbortSignal.timeout(10000)
      })
      if (!response.ok) throw Error('Supabase returned HTTP ' + response.status)
      records = await response.json()
    } catch (error) {
      if (attempt === 3) throw Error('Could not load free timetable templates from Supabase.', {cause:error})
      await new Promise(resolve => setTimeout(resolve, attempt * 500))
      continue
    }
    return validateTemplates(records)
  }
}

function withFreeTemplates(source, templates) {
  return source + '\nObject.assign(schedules, ' + JSON.stringify(templates) + ')\n'
}

module.exports = { loadFreeTemplates, validateTemplates, withFreeTemplates }

const test = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {createHash} = require('node:crypto')
const {execFileSync} = require('node:child_process')
const {loadScripts} = require('./helpers.cjs')

const iso = day=>new Date(day).toISOString().slice(0,10)
const today = Date.parse('2027-01-05')
function setup() {
  const state = {}
  const api = loadScripts(['content/exam','content/papers','content/subjects','content/syllabus',
    'study/learn','study/activity','study/papers','progress'],
  'paperQuestions,paperIndex,paperAnswer,paperCorrect,paperStats,paperHash,matchingQuestions,subjects,outline,readStudy,readProgress,recordActivity,describeActivity',
  {state,URLSearchParams,iso,key:(i,j,k)=>['item',i,j,k].join('-'),todayUTC:()=>today,note:(i,j)=>api.subjects[i][j+2].split('|')})
  return {...api,state,question:id=>api.paperQuestions.find(q=>q.id===id)}
}
const plain = value=>JSON.parse(JSON.stringify(value))

test('past papers cover both sets for three years, 100 marks per set and real lesson groups',()=>{
  const {paperQuestions:all,paperIndex,outline,paperCorrect} = setup()
  assert.equal(new Set(all.map(q=>q.id)).size,390)
  assert.equal(new Set(all.map(q=>q.i)).size,11)
  const split = all.find(q=>q.id==='2025-1-11')
  assert.equal(split.page,10)
  assert.equal(split.lastPage,11)
  assert.equal(new Set(all.map(q=>q.group)).size,55)
  for (const year of [2024,2025,2026]) for (const set of [1,2]) {
    const code = year+'-'+set
    assert.match(paperIndex[code].digest,/^[a-f0-9]{64}$/)
    const list = all.filter(q=>q.code===code)
    assert.equal(list.length,65)
    assert.equal(list.reduce((sum,q)=>sum+Number(q.marks),0),100)
    for (const [index,q] of list.entries()) {
      assert.equal(q.number,index+1)
      assert.ok(q.title && outline[q.i][q.j])
      assert.equal(q.i===10,q.number<=10)
      assert.match(q.paper,/\.pdf#page=\d+$/)
      assert.match(q.key,/\.pdf#page=\d+$/)
      assert.ok(q.top>=0 && q.top<100)
      assert.ok(index===0 || list[index-1].page<=q.page)
      if (q.type==='NAT') {
        assert.match(q.answer,/^-?\d+(\.\d+)?:-?\d+(\.\d+)?$/)
        for (const value of q.answer.split(':')) assert.ok(paperCorrect(q,value))
      } else {
        assert.match(q.answer,q.type==='MCQ'?/^[A-D]$/:/^[A-D]{1,4}$/)
        assert.ok(paperCorrect(q,[...q.answer].reverse().join('')))
      }
    }
  }
})

test('choice questions require the exact set, even for a single-answer MSQ',()=>{
  const {paperQuestions:all,paperCorrect,question} = setup()
  assert.ok(paperCorrect(question('2026-1-1'),'B'))
  assert.ok(!paperCorrect(question('2026-1-1'),'AB'))
  assert.ok(paperCorrect(question('2026-1-19'),'DCA'))
  for (const answer of ['','AD','ABCD','<C>','A C D']) assert.ok(!paperCorrect(question('2026-1-19'),answer))
  const single = all.find(q=>q.type==='MSQ' && q.answer.length===1)
  assert.ok(paperCorrect(single,single.answer))
})

test('numerical questions use inclusive decimal bounds without floating-point rounding',()=>{
  const {question,paperCorrect} = setup()
  const q = question('2025-1-31')
  for (const number of ['-2.10','-2','-1.9','−2,0']) assert.ok(paperCorrect(q,number))
  for (const invalid of ['-2.1000000000000001','-1.89','1e-6',' ','-','1.0.0','NaN',null,0])
    assert.equal(paperCorrect(q,invalid),false)
  assert.ok(paperCorrect(question('2025-1-58'),'.301'))
  assert.ok(paperCorrect(question('2026-2-34'),'-60.25'))
  assert.ok(!paperCorrect(question('2026-2-34'),'-60.251'))
})

test('combined filters, search and navigation keep the original paper identity',()=>{
  const {state,matchingQuestions,paperHash,paperStats,paperQuestions} = setup()
  const filters = {year:'2026',set:'CS1',subject:'9',topic:'95',status:'New',search:'http 1.1'}
  const id = '2026-1-19'
  assert.deepEqual([...matchingQuestions(filters)].map(q=>q.id),[id])
  state.pastAnswers = {[id]:'A','2026-1-1':'B'}
  assert.equal(matchingQuestions(filters).length,0)
  assert.equal(matchingQuestions(filters,id)[0].id,id)
  assert.equal(matchingQuestions({status:'Retry'})[0].id,id)
  assert.deepEqual(plain(paperStats(paperQuestions)),{done:2,correct:1,accuracy:'50%'})
  assert.equal(matchingQuestions({subject:'0',topic:'95'}).length,0)
  const hash = paperHash(id,{search:'<test> & "x"'},12)
  assert.doesNotMatch(hash,/[<>"]/)
  assert.equal(new URLSearchParams(hash.split('?')[1]).get('search'),'<test> & "x"')
})

test('progress import only keeps known question IDs and validated answers',()=>{
  const {readStudy,readProgress} = setup()
  const study = {pastAnswers:{'2026-1-1':'A','2026-1-19':'DC','2026-2-34':'0',
    '2025-2-56':'xss','2024-2-1':'AB','2021-1-1':'C','2025-1-31':'0'.repeat(50)},score0:'3 / 3'}
  const clean = readProgress({schema:1,study,saved:{},active:null}).study
  assert.deepEqual(plain(clean.pastAnswers),{'2026-1-1':'A','2026-1-19':'CD','2026-2-34':'0'})
  assert.equal(clean.score0,'3 / 3')
  for (const raw of [1,{},null,['A'],'D']) assert.equal(readStudy({pastAnswers:raw}).pastAnswers,undefined)
})

test('past questions count once per local day, independently of reviews and quiz scores',()=>{
  const {recordActivity,readStudy,state,describeActivity} = setup()
  recordActivity('past:2026-1-1',true)
  state.activity = readStudy(state).activity
  recordActivity('past:2026-1-1',true)
  recordActivity('review:item-0-0-0',true)
  recordActivity('review:item-0-0-0',false)
  assert.deepEqual(plain(state.activity.days[iso(today)]),[0,0,0,0,1])
  assert.equal(describeActivity({...state.activity,rest:new Set()},today).detail,'1 past question')
  recordActivity('quiz:0',true,2)
  recordActivity('past:2026-1-2',true)
  assert.deepEqual(plain(readStudy(state).activity.days[iso(today)]),[0,0,1,0,2])
  assert.deepEqual(plain(state.activity.scores[iso(today)]),{0:2})
})

// Optional audit against locally downloaded official files, never committed.
if (process.env.GATEGRID_PAPERS_DIR) test('cross-check every question page, key page, format, mark and accepted answer against the source PDFs',()=>{
  const {paperQuestions,paperIndex} = setup()
  for (const [code,{digest}] of Object.entries(paperIndex)) {
    const path = kind=>join(process.env.GATEGRID_PAPERS_DIR,code+kind+'.pdf')
    const pages = kind=>execFileSync('pdftotext',['-layout',path(kind),'-'],{encoding:'utf8'}).split('\f')
    assert.equal(createHash('sha256').update(readFileSync(path('q'))).digest('hex'),digest)
    const questions = pages('q'), keys = pages('k')
    for (const q of paperQuestions.filter(item=>item.code===code)) {
      assert.match(questions[q.page-1],new RegExp('^\\s*Q\\.\\s*'+q.number+'\\b(?!\\s*–)','m'),q.id)
      const keyPage = Number(q.key.split('#page=')[1])
      const line = keys[keyPage-1].split('\n').find(line=>line.trim().startsWith(q.number+' '))
      assert.ok(line,q.id)
      const [,session,type,section,...answer] = line.trim().split(/\s+/)
      assert.match(session,/^\d+$/)
      assert.equal(section==='GA',q.i===10)
      assert.equal(type,q.type,q.id)
      assert.equal(answer.pop(),q.marks,q.id)
      assert.equal(answer.join('').replace('to',':').replaceAll(';',''),q.answer,q.id)
    }
  }
})

if (process.env.GATEGRID_TEST_BUILD==='1') test('optional reader is separate from the app shell and ships with its license',()=>{
  const files = require('../scripts/reader.cjs')
  const built = path=>readFileSync(join(__dirname,'../dist',path))
  for (const [name,file] of Object.entries(files)) {
    assert.ok(built(name).equals(readFileSync(file)))
    assert.equal(built('sw.js').includes(name),false)
  }
})

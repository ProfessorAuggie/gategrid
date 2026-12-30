const test = require('node:test')
const assert = require('node:assert/strict')
const {loadScripts} = require('./helpers.cjs')

const {taskSeries,chartScale} = loadScripts(['planner/templates','study/charts'],'taskSeries,chartScale')
const day = 86400000
const start = Date.parse('2028-02-26')
const date = n=>start+n*day

test('daily progress includes rest days and counts split tasks once on their planned date',()=>{
  const days = new Map([
    [date(0),[{id:'a',spans:[{},{}]},{id:'b'}]],
    [date(2),[]],
    [date(3),[{id:'c'}]],
    [date(5),[{id:'d'}]]
  ])
  const checks = {a:true,b:false,c:true,obsolete:true}
  const points = taskSeries(days,checks,date(3),7)
  assert.equal(points.length,6)
  assert.equal(points[3].from,Date.parse('2028-02-29'))
  assert.deepEqual(Array.from(points,p=>p.count),[2,0,0,1,0,1])
  assert.deepEqual(Array.from(points,p=>p.done),[1,0,0,1,0,0])
  assert.deepEqual(Array.from(points,p=>p.measured),[true,true,true,true,false,false])
  assert.equal(points[5].open,date(5))
  assert.equal(taskSeries(new Map(),{},start,7).length,0)
})

test('chart ranges stay inside a plan before, during and after preparation',()=>{
  const days = new Map([[start,[{id:'first'}]],[date(59),[{id:'last'}]]])
  for (const size of [7,30]) {
    const upcoming = taskSeries(days,{},date(-30),size)
    assert.equal(upcoming.length,size)
    assert.equal(upcoming[0].from,start)
    assert.ok(upcoming.every(p=>!p.measured))
    const current = taskSeries(days,{},date(35),size)
    assert.equal(current[0].from,date(36-size))
    assert.equal(current.at(-1).to,date(35))
    const ended = taskSeries(days,{},date(80),size)
    assert.equal(ended.length,size)
    assert.equal(ended.at(-1).to,date(59))
    assert.ok(ended.every(p=>p.measured))
  }
})

test('full plan groups long timetables into weeks and keeps the last partial week',()=>{
  const days = new Map(Array.from({length:365},(_,i)=>[date(i),[{id:'t'+i}]]))
  const checks = {t0:true,t1:true,t12:true,t14:true,t15:true}
  const points = taskSeries(days,checks,date(20),0)
  assert.equal(points.length,53)
  assert.equal(points[0].count,7)
  assert.equal(points[0].done,2)
  assert.equal(points[0].open,date(2))
  assert.equal(points.at(-1).count,1)
  assert.equal(points.at(-1).to,date(364))
  assert.equal(points.reduce((n,p)=>n+p.count,0),365)
  assert.equal(points.reduce((n,p)=>n+p.done,0),5)
  assert.equal(points[3].measured,false)
  const month = taskSeries(new Map([...days].slice(0,31)),checks,date(20),0)
  assert.equal(month.length,31)
  assert.equal(month[0].to,start)
})

test('axis ticks use whole task counts and the scale never clips the highest value',()=>{
  for (const count of [0,1,2,3,4,5,7,9,12,27,41,82,248,501,1048]) {
    const {maximum,ticks} = chartScale(count)
    assert.ok(maximum>0 && maximum>=count)
    assert.ok(ticks>=2 && ticks<=4)
    assert.ok(Number.isInteger(maximum/ticks))
  }
})

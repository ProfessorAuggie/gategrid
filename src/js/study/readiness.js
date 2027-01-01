// Read only graded submissions. Never calculate readiness from an active paper,
// self-reported marks, or notebook and topic practice.
const readinessMinimum = 33
const readinessPapers = 3

function readinessEntry(result) {
  const score = mockScore(result)
  const answered = score.correct+score.incorrect
  const elapsed = result.finished-result.started
  return {
    result,score,answered,elapsed,
    accuracy:answered ? 100*score.correct/answered : null,
    pace:answered && elapsed>0 ? elapsed/answered : null
  }
}

// Each of the most recent three different papers contributes one score.
// Retakes and short submissions remain individually selectable in the chart.
function readinessReport(mocks) {
  const attempts = (mocks?.history || []).map(readinessEntry).reverse()
  const used = new Set()
  const sample = []
  for (let i=attempts.length-1;i>=0 && sample.length<readinessPapers;i--) {
    const item = attempts[i]
    if (item.answered<readinessMinimum || used.has(item.result.code)) continue
    used.add(item.result.code)
    sample.unshift(item)
  }
  const summary = {attempts,sample,average:null}
  if (sample.length<readinessPapers) return summary
  const sum = read=>sample.reduce((total,item)=>total+read(item),0)
  const answers = sum(item=>item.answered)
  summary.average = {
    thirds:sum(item=>item.score.thirds)/sample.length,
    accuracy:100*sum(item=>item.score.correct)/answers,
    pace:sample.every(item=>item.pace!==null) ? sum(item=>item.elapsed)/answers : null,
    change:sample.at(-1).score.thirds-sample[0].score.thirds
  }
  return summary
}

function readinessPace(ms) {
  if (ms===null) return '—'
  if (ms<1000) return '<1s'
  const seconds = Math.round(ms/1000)
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
}

function readinessValue(entry,metric) {
  if (metric==='accuracy') return entry.accuracy===null?'—':Math.round(entry.accuracy)+'%'
  if (metric==='pace') return readinessPace(entry.pace)
  return mockMarks(entry.score.thirds)
}

function readinessSummary() {
  const {attempts,sample,average} = readinessReport(state.mocks)
  if (average) return mockMarks(average.thirds)+' / 100 average · '+Math.round(average.accuracy)+'% accuracy'
  if (!attempts.length) return 'Track your mock scores, accuracy and pace'
  return sample.length+' of '+readinessPapers+' papers for a comparison'
}

function readinessScale(entries,metric) {
  // Keep missing values as gaps. A submitted blank paper really did score 0,
  // but has neither a measured pace nor a meaningful accuracy.
  const values = entries.map(item=>metric==='score'?item.score.thirds/3:item[metric])
  let low = 0, high = 100, step = 25
  if (metric==='score') low = Math.floor(Math.min(0,...values)/step)*step
  if (metric==='pace') {
    const peak = Math.max(0,...values.filter(ms=>ms!==null))
    const minutes = [1,2,3,4,5,10,15,20,30,45].find(n=>n*60000*4>=peak)
    step = (minutes || 45)*60000
    high = 4*step
  }
  const position = value=>100*(high-value)/(high-low)
  const ticks = []
  for (let n=high;n>=low;n-=step) {
    const label = metric==='pace'?(n/60000)+':00':String(n)+(metric==='accuracy'?'%':'')
    ticks.push({label,y:position(n)})
  }
  return {ticks,points:values.map(n=>n===null?null:position(n))}
}

function readinessFocus(item) {
  const {score,answered,elapsed} = item
  if (!answered) return {title:'No answers submitted',detail:'This paper scored zero. Submit a mock with answers to measure accuracy and pace.',href:'#mocks',action:'Choose a paper'}
  const misses = new Map()
  for (const {q,outcome} of score.rows) {
    if (outcome==='incorrect') misses.set(q.group,(misses.get(q.group)||0)+1)
  }
  const [group,missed] = [...misses].sort((a,b)=>b[1]-a[1])[0] || []
  if (missed>=2) {
    const {i,j} = topicDrills.get(group)[0]
    return {title:note(i,j)[0],detail:'You missed '+missed+' questions on this topic. Try three questions with explanations before the next mock.',group,action:'Start topic drill'}
  }
  if (score.skipped && elapsed===mockDuration) {
    return {title:'Plan a second pass',detail:'Time ran out with '+score.skipped+' unanswered. Flag time-consuming questions and reserve the last 15 minutes to revisit them.',href:'#mocks/review-'+item.result.started,action:'Review this paper'}
  }
  if (score.incorrect) {
    const detail = score.deducted ? 'Wrong single-choice answers cost '+mockMarks(score.deducted)+(score.deducted===3?' mark.':' marks.')+' Check your reasoning before the next mock.' :
      'Revisit the answers you missed and try them again without looking at the key.'
    return {title:'Review missed questions',detail,href:'#mocks/review-'+item.result.started,action:'Review answers'}
  }
  if (score.skipped) {
    return {title:'Revisit the skipped questions',detail:'Every answer you submitted was correct. You left '+score.skipped+' blank. Use untimed practice to work through those questions.',href:paperHash('',{year:item.result.code.split('-')[0],set:'CS'+item.result.code.split('-')[1]},0),action:'Practise this paper'}
  }
  return {title:'Try a different paper',detail:'You answered all 65 questions correctly. Test your accuracy on a less familiar set.',href:'#mocks',action:'Choose a paper'}
}

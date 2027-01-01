// One entry per question, even when the same paper is used in a timed mock.
// A quiz choice is its index in the source, independent of the order on screen.
const quizLessons = [[0,3,1],[2,4,0],[2,3,2],[4,3,4],[5,1,5],[0,1,0],[0,1,4],[4,1,3],[2,2,5],[3,3,4],[1,1,3]]
const quizQuestions = subjects.map((subject,i)=>[subject.at(-1),...extra[i]].map((row,n)=>{
  const [title,correct,b,c,why] = row.split('|')
  return {id:'quiz-'+i+'-'+n,i,j:quizLessons[i][n],number:n+1,title,options:[correct,b,c],why}
}))
const topicDrills = new Map()
for (const [group,rows] of Object.entries(drillBank)) {
  const i = Number(group.slice(0,-1)), j = Number(group.slice(-1))
  const [prompt,explanation] = recall[i][j].split('|')
  const questions = rows.map((row,k)=>{
    const [title,correct,b,c,why] = (k ? row : [prompt,row,explanation].join('|')).split('|')
    return {id:'drill-'+group+'-'+k,i,j,number:k+1,title,options:[correct,b,c],why}
  })
  // Reuse each subject quiz question's ID so it counts as one distinct question.
  topicDrills.set(group,[...questions,...quizQuestions[i].filter(q=>q.j===j)])
}
const mistakeQuestions = new Map()
for (const q of [...paperQuestions,...Array.from(topicDrills.values()).flat()]) mistakeQuestions.set(q.id,q)

function quizOrder() {
  const choices = [0,1,2]
  for (let j=choices.length-1;j>0;j--) {
    const k = Math.floor(Math.random()*(j+1))
    ;[choices[j],choices[k]] = [choices[k],choices[j]]
  }
  return choices
}

function mistakeExplanation(q) {
  return q.why || paperGuidance[q.code][q.number-1]
}

function mistakeValue(q,value) {
  if (q.code) return paperAnswer(q,value)
  return ['0','1','2'].includes(value) ? value : ''
}

function mistakeCorrect(q,value) {
  return q.code ? paperCorrect(q,value) : value==='0'
}

function mistakeNote(value) {
  return typeof value==='string' ? value.replace(/\p{Cc}/gu,' ').trim().slice(0,120).replace(/[\uD800-\uDBFF]$/,'') : ''
}

function readMistakes(data) {
  if (!data || typeof data!=='object' || Array.isArray(data)) return
  const book = {}
  for (const [id,q] of mistakeQuestions) {
    const item = data[id]
    const wrong = mistakeValue(q,item?.wrong)
    if (!wrong || mistakeCorrect(q,wrong)) continue
    const source = !q.code ? 'quiz' : ['mock','both'].includes(item.source) ? item.source : 'paper'
    const misses = Number.isInteger(item.misses) ? Math.max(1,Math.min(item.misses,9999)) : 1
    const time = Number.isSafeInteger(item.time) && item.time>0 && item.time<=Date.now() ? item.time : 0
    book[id] = {wrong,source,misses,time,fixed:item.fixed===true}
    const memo = mistakeNote(item.memo)
    if (memo) book[id].memo = memo
  }
  if (Object.keys(book).length) return book
}

function trackMistake(q,answer,source,time=Date.now()) {
  const value = mistakeValue(q,answer)
  if (!value) return false
  const old = state.mistakes?.[q.id]
  if (mistakeCorrect(q,value)) {
    if (!old || old.fixed) return false
    old.fixed = true
    old.time = time
  } else {
    state.mistakes ??= {}
    state.mistakes[q.id] = {
      ...old,wrong:value,fixed:false,time,misses:Math.min(9999,(old?.misses || 0)+1),
      source:old && old.source!==source ? 'both' : source
    }
  }
  return true
}

function collectMockMistakes(result) {
  for (const q of mockPapers.get(result.code)) {
    trackMistake(q,result.answers[q.number],'mock',result.finished)
  }
}

// Old quizzes saved totals only. Untimed answers have no date, so put them
// after dated items and never use an undated correct answer to clear a miss.
function importMistakes() {
  if (state.mistakes) return
  for (const result of [...(state.mocks?.history || [])].reverse()) collectMockMistakes(result)
  if (!state.pastAnswers) return
  for (const q of paperQuestions) {
    const value = state.pastAnswers[q.id]
    if (value && !paperCorrect(q,value)) trackMistake(q,value,'paper',state.mistakes?.[q.id]?.time || 0)
  }
}

function mistakeDifference(q,wrong) {
  if (q.type==='MSQ') {
    const missing = [...q.answer].filter(letter=>!wrong.includes(letter))
    const extra = [...wrong].filter(letter=>!q.answer.includes(letter))
    return [missing.length?'Missed '+missing.join(', '):'',extra.length?'Selected in error '+extra.join(', '):''].filter(Boolean).join(' · ')
  }
  if (q.type==='NAT') {
    const [low,high] = q.answer.split(':')
    const below = paperDecimal(wrong)<paperDecimal(low)
    return 'Your answer was '+(below?'below ':'above ')+(low===high?'the accepted value.':'the accepted range.')
  }
  return ''
}

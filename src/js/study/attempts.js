// Retain two counters per question and source. This caps the number of entries
// independently of practice volume and avoids keeping a second copy of answers.
const attemptSources = {quiz:'Quizzes & drills',paper:'Past papers',mock:'Mock exams'}
const topicLabels = {focus:'Needs practice',building:'Building',steady:'On track',early:'Early result',fresh:'Untried'}

function readTopicAttempts(data) {
  if (!data || typeof data!=='object' || Array.isArray(data)) return
  const saved = {}
  for (const source of Object.keys(attemptSources)) {
    const items = data[source]
    if (!items || typeof items!=='object' || Array.isArray(items)) continue
    for (const [id,q] of mistakeQuestions) {
      if (Boolean(q.code)!==(source!=='quiz')) continue
      const entry = items[id]
      if (!Array.isArray(entry) || entry.length!==2) continue
      const [count,right] = entry
      if (!Number.isSafeInteger(count) || count<1 || count>1e9 ||
          !Number.isSafeInteger(right) || right<0 || right>count) continue
      saved[source] ??= {}
      saved[source][id] = [count,right]
    }
  }
  if (Object.keys(saved).length) return saved
}

function recordAttempt(q,source,correct) {
  state.topicAttempts ??= {}
  const answers = state.topicAttempts[source] ??= {}
  const pair = answers[q.id] ??= [0,0]
  if (pair[0]>=1e9) return
  pair[0]++
  if (correct) pair[1]++
}

function recordMockAttempts(result) {
  for (const q of mockPapers.get(result.code)) {
    const value = result.answers[q.number]
    if (value) recordAttempt(q,'mock',paperCorrect(q,value))
  }
}

// Prior versions kept one latest untimed answer and up to 12 complete exams.
// Quiz totals and the notebook's wrong-only sample cannot give topic accuracy.
function importTopicAttempts() {
  if (state.topicAttempts) return
  for (const result of state.mocks?.history || []) recordMockAttempts(result)
  if (!state.pastAnswers) return
  for (const q of paperQuestions) {
    const value = state.pastAnswers[q.id]
    if (value) recordAttempt(q,'paper',paperCorrect(q,value))
  }
}

function topicAccuracy(right,count) {
  return count ? Math.round(100*right/count) : null
}

function topicLevel(unique,accuracy) {
  if (!unique) return 'fresh'
  if (unique<3) return 'early'
  return accuracy<60?'focus':accuracy<80?'building':'steady'
}

function topicReport(data,subject='',source='') {
  const groups = new Map()
  for (const [id,[q]] of topicDrills) {
    const {i,j} = q
    if (subject && subject!==String(i)) continue
    groups.set(id,{id,i,j,name:note(i,j)[0],count:0,right:0,unique:0,bySource:{},papers:0})
  }
  // A paper question can have both timed and untimed attempts. Count the
  // question once for breadth, and every checked answer for accuracy.
  for (const q of mistakeQuestions.values()) {
    const row = groups.get(String(q.i)+q.j)
    if (!row) continue
    if (q.code) row.papers++
    let answered = false
    for (const type of Object.keys(attemptSources)) {
      if (source && source!==type) continue
      const pair = data?.[type]?.[q.id]
      if (!pair) continue
      const stats = row.bySource[type] ??= {count:0,right:0}
      stats.count += pair[0]
      stats.right += pair[1]
      row.count += pair[0]
      row.right += pair[1]
      answered = true
    }
    if (answered) row.unique++
  }
  const rows = [...groups.values()]
  let right = 0, count = 0, unique = 0, attempted = 0, focus = 0
  for (const row of rows) {
    right += row.right
    count += row.count
    unique += row.unique
    row.accuracy = topicAccuracy(row.right,row.count)
    row.level = topicLevel(row.unique,row.accuracy)
    if (row.count) attempted++
    if (row.level==='focus') focus++
  }
  // Prioritise reliable gaps, then early misses. Suggest a fresh topic before
  // recommending another round of questions the student already handles well.
  const rank = row=>({focus:0,building:1,early:row.right<row.count?2:3,fresh:4,steady:5})[row.level]
  rows.sort((a,b)=>rank(a)-rank(b) || a.accuracy-b.accuracy || b.count-a.count || a.i-b.i || a.j-b.j)
  return {rows,right,count,unique,attempted,focus,accuracy:topicAccuracy(right,count)}
}

// Keep a second guest tab from writing stale counters, scores or feedback
// over the study record while the student switches between practice modes.
function syncGuestPractice(snapshot) {
  const restored = readStudy(snapshot)
  const changed = key=>restored[key] && JSON.stringify(restored[key])!==JSON.stringify(state[key])
  const attempts = changed('topicAttempts')
  const mistakes = changed('mistakes')
  for (const field of ['topicAttempts','mistakes','pastAnswers','activity',...subjects.map((_,i)=>'score'+i)]) {
    if (restored[field]) state[field] = restored[field]
  }
  if (mistakes) {
    refreshMistakeLinks()
    if (page==='mistakes' && $('#mistakeList')) notebookPage()
  }
  if (attempts || mistakes) refreshTopicReport()
}

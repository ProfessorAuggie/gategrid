// Review rounds count toward activity without increasing syllabus coverage.
function studySummary() {
  const rows = subjects.map((_, i) => {
    const complete = done(i)
    const score = state['score' + i]
    return {
      complete,
      status: complete === counts[i] ? 'completed' : complete ? 'started' : 'new',
      correct: typeof score === 'string' && /^[0-3] \/ 3$/.test(score) ? Number(score[0]) : null
    }
  })
  const taken = rows.filter(row => row.correct !== null)
  return {
    rows,
    topics: rows.reduce((sum,row) => sum + row.complete, 0),
    subjectsDone: rows.filter(row => row.status === 'completed').length,
    quizzes: taken.length,
    correct: taken.reduce((sum,row) => sum + row.correct, 0)
  }
}

function matchesProgress(row, filter) {
  if (filter === 'untaken') return row.correct === null
  if (filter === 'review') return row.correct !== null && row.correct < 3
  return !filter || row.status === filter
}

function dashboardTimetable(schedule) {
  if (!schedule) return {href:'#plans', title:'My timetable', detail:'Choose a study plan'}
  const plan = schedule.plan
  if (!hasPlanAccess(plan))
    return {href:'#setup/' + plan, title:'My timetable', detail:'Check plan access'}
  const days = makePlan(schedule)
  const progress = timetableProgress(days,schedule.checked,todayUTC())
  if (!progress.total) return {href:'#setup/' + plan, title:'My timetable', detail:'Review plan dates'}
  return {
    href:'#calendar', title:plans[plan].name,
    detail:progress.complete + ' of ' + progress.total + ' tasks done',
    date:progress.next?.date, progress, days
  }
}

function refreshDashboardPlan() {
  const timetable = dashboardTimetable(config)
  initStudyTime(timetable.days)
  const link = $('#dashboardPlan')
  link.href = timetable.href
  const progress = timetable.progress
  const meter = progress ? bar(100*progress.complete/progress.total) : ''
  link.innerHTML = `<span class="tile">${icon('calendar')}</span>
    <div class="summaryMetric"><b>${timetable.title}</b><span>${timetable.detail}</span>${meter}</div>${icon('next')}`
  link.onclick = () => {
    if (timetable.date == null) return
    selected = timetable.date
    sessionStorage.selectedPlanDay = selected
  }
  $('#planChart').hidden = !timetable.progress
  $('#statusChart').hidden = !!timetable.progress
  if (progress) {
    pendingSummary(progress)
    drawTaskChart(timetable.days,config.checked,todayUTC())
  }
}

function progressDashboard() {
  $('#learn').innerHTML = `
    <section class="studyDashboard" aria-labelledby="dashboardTitle">
      <div class="progressHeading">
        <h1 id="dashboardTitle">My progress</h1>
        <div class="row">${icon('db')}<span id="studySync" role="status"></span></div>
      </div>
      <div class="progressSummary">
        <div class="coverage">
          <div class="coverageDial">
            <svg viewBox="0 0 128 128" aria-hidden="true">
              <circle cx="64" cy="64" r="61" pathLength="120" stroke-width="4" stroke-dasharray=".32 1.68"/>
              <circle cx="64" cy="64" r="52" stroke-width="9"/>
              <circle cx="64" cy="64" r="52" stroke-width="9" id="coverageArc" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/>
            </svg>
            <strong id="coveragePercent"></strong>Syllabus
          </div>
          <div>
            <h2 id="topicCount"></h2>
            <p id="finishedCount"></p>
            <a class="row primary" id="nextLesson"><span></span>${icon('arrow')}</a>
          </div>
        </div>
        <div class="otherProgress">
          <a href="#practice">
            <span class="tile">${icon('Practice')}</span>
            <div class="summaryMetric"><b id="quizSummary"></b><span id="quizResult"></span>${bar(0)}</div>${icon('next')}
          </a>
          <a id="dashboardPlan"></a>
        </div>
      </div>
      <div id="pendingWork" aria-live="polite" hidden></div>
      <div class="progressReports">
        <a class="reviewLink" href="#topics" id="topicLink">
          <span class="revIcon">${icon('compare')}</span>
          <span><strong>Topic analysis</strong><small></small></span><span class="miniTopics" aria-hidden="true"></span>${icon('next')}
        </a>
        <a class="reviewLink" href="#readiness" id="readinessLink">
          <span class="revIcon">${icon('compass')}</span>
          <span><strong>Exam readiness</strong><small>${readinessSummary()}</small></span>${icon('next')}
        </a>
        <div id="reviewLink"></div>
        <a class="reviewLink" href="#mocks" id="mockLink">
          <span class="revIcon">${icon('timer')}</span>
          <span><strong>Mock exams</strong><small>${mockSummary()}</small></span>${icon('next')}
        </a>
        <a class="reviewLink" href="#mistakes" id="mistakeLink">
          <span class="revIcon">${icon('note')}</span>
          <span><strong>Mistake notebook</strong><small>${mistakeSummary()}</small></span>${icon('next')}
        </a>
        <a class="reviewLink" href="#weekly" id="weeklyLink">
          <span class="revIcon">${icon('chart')}</span>
          <span><strong>Weekly report</strong><small>Hours, tasks, quiz results and next steps</small></span>
          ${icon('next')}
        </a>
      </div>
      <section id="activityCard" aria-labelledby="activityTitle"></section>
      <section id="studyTimeCard" aria-labelledby="studyTimeTitle"></section>
      <div class="progressCharts">
        <section class="chartCard" id="planChart" aria-labelledby="taskChartTitle" hidden></section>
        <section class="chartCard" id="subjectChart" aria-labelledby="subjectChartTitle"></section>
        <section class="chartCard" id="statusChart" aria-labelledby="statusChartTitle" hidden></section>
      </div>
      <div class="breakdownHeading">
        <div>
          <h2>Subject details <span id="matchingCount" class="count"></span></h2>
          <p>Select a subject to check off topics.</p>
        </div>
        <label>${icon('filter')}<select id="progressFilter" aria-label="Filter subjects by progress">
          <option value="">All subjects</option>
          <option value="started">In progress</option>
          <option value="completed">Completed</option>
          <option value="new">Not started</option>
          <option value="untaken">Quiz pending</option>
          <option value="review">Score below 3</option>
        </select></label>
      </div>
      <div class="subjectBreakdown">
        <div class="breakdownKey" aria-hidden="true"><span>Subject</span><span>Topics completed</span><span>Latest quiz</span></div>
        <div role="list" aria-label="Subject progress">${subjects.map(([name,symbol],i) => `
          <div class="progressRow" id="progressRow${i}" role="listitem" data-subject="${i}">
            <button class="topicButton" onclick="study(${i},true)" aria-haspopup="dialog">
              <span class="topicName"><span class="tile">${icon(symbol)}</span>${name}</span>
              <span class="topicCoverage">
                <span class="topicBlocks" aria-hidden="true">${'<i></i>'.repeat(counts[i])}</span>
                <span class="topicRatio"></span>
              </span>
            </button>
            <button class="quizButton" onclick="quiz(${i})" aria-haspopup="dialog"></button>
          </div>`).join('')}</div>
        <div id="noSubjects" role="status" hidden>No matching subjects. <button>Show all</button></div>
      </div>
    </section>`
  $('#studySync').textContent = syncMessage(syncState)
  initSubjectChart()
  refreshDashboardPlan()
  $('#progressFilter').onchange = updateDashboard
  $('#noSubjects button').onclick = () => {
    $('#progressFilter').value = ''
    updateDashboard()
    $('#progressFilter').focus()
  }
  updateDashboard()
}

// Update the rows in place so dialogs keep their opener and filters survive edits.
function updateDashboard() {
  refreshTopicReport()
  refreshReviewLink()
  refreshActivity()
  const {rows,topics,subjectsDone,quizzes,correct} = studySummary()
  const filter = $('#progressFilter').value
  $('#coveragePercent').textContent = syllabusPercent(topics) + '%'
  $('#coverageArc').setAttribute('stroke-dashoffset',String(100 - 100 * topics / total))
  $('#topicCount').textContent = topics + ' of ' + total + ' topics'
  $('#finishedCount').textContent = subjectsDone + ' of ' + rows.length + ' subjects complete'
  const next = nextLessonLink()
  $('#nextLesson').href = next.href
  $('#nextLesson span').textContent = next.label
  $('#quizSummary').textContent = quizzes + ' of ' + rows.length + ' quizzes taken'
  $('#quizResult').textContent = quizzes ? correct + ' of ' + (quizzes * 3) + ' correct on latest attempts' : 'Try a practice quiz'
  $('.otherProgress a:first-child .track div').style.width = 100*quizzes/rows.length+'%'
  updateSubjectChart(rows)
  if (!$('#statusChart').hidden) drawStatusChart(rows,filter)
  let matches = 0
  rows.forEach((row,i) => {
    const el = $('#progressRow' + i)
    el.hidden = !matchesProgress(row,filter)
    if (el.hidden) return
    matches++
    const name = subjects[i][0]
    el.querySelector('.topicButton').setAttribute('aria-label',
      'Update ' + name + ', ' + row.complete + ' of ' + counts[i] + ' topics completed')
    el.querySelector('.topicRatio').textContent = row.complete + ' / ' + counts[i]
    el.querySelectorAll('.topicBlocks i').forEach((block,k) => block.classList.toggle('filled',k < row.complete))
    const quizButton = el.querySelector('.quizButton')
    const taken = row.correct !== null
    quizButton.setAttribute('aria-label',taken ? 'Retake ' + name + ' quiz, latest score ' + row.correct + ' out of 3' : 'Take ' + name + ' quiz')
    quizButton.innerHTML = taken ? row.correct + ' / 3 ' + icon('reset') : 'Take quiz ' + icon('arrow')
  })
  $('#matchingCount').textContent = matches
  $('#noSubjects').hidden = matches !== 0
}

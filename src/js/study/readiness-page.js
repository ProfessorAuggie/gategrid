function refreshReadiness() {
  if ($('#readinessLink small')) $('#readinessLink small').textContent = readinessSummary()
  if ($('#mockLink small')) $('#mockLink small').textContent = mockSummary()
  if (page==='readiness') readinessPage()
}

function readinessHelp() {
  show('Exam readiness','How to read this report',`<div class="readyHelp">
    <p><b>Mock history</b> shows up to ${mockHistoryLimit} submitted mocks, oldest first. It includes short attempts and retakes. A running mock appears after you submit it or time runs out.</p>
    <p><b>Three-paper comparison.</b> GateGrid uses the latest attempt with at least ${readinessMinimum} answers on each of the three most recent qualifying papers. The minimum covers half the paper. There is no need to guess to reach it.</p>
    <p><b>Score</b> includes MCQ penalties. Each paper has equal weight in the average. Change compares the most recent score with the first of the three. Difficulty varies by paper, so use this as a study guide. It cannot predict your GATE rank.</p>
    <p><b>Accuracy</b> divides correct answers by questions answered. <b>Pace</b> divides elapsed exam time by questions answered, including time spent on skips, reviews and time away from the app. The comparison uses totals across the three papers.</p>
    <p>Missing values appear as dashes. New exams also record how many answers were saved at the end of each of the first two hours. Clearing an answer can reduce that count.</p>
  </div>`)
}

function readinessOverview(report) {
  const {average,sample} = report
  if (!average) {
    const left = readinessPapers-sample.length
    return `<section class="readyWaiting">
      <div class="readySteps" aria-hidden="true">${Array.from({length:readinessPapers},(_,i)=>
        `<span class="${i<sample.length?'met':''}">${i<sample.length?icon('check'):i+1}</span>`).join('')}</div>
      <div><h2>${sample.length} of 3 papers for a comparison</h2>
        <p>Answer at least ${readinessMinimum} questions on ${left} ${sample.length?'more ':''}${left===1?'new paper':'different papers'} to compare your scores. Short attempts and retakes still appear below.</p></div>
    </section>`
  }
  const difference = average.change
  const change = (difference>0?'+':'')+mockMarks(difference)
  return `<section class="readyTotals" aria-label="Three-paper comparison">
    <div class="readyKicker">Three-paper comparison</div>
    <div class="readyMetrics">
      <div><span>Average score</span><b>${mockMarks(average.thirds)} <small>/ 100</small></b></div>
      <div><span>Accuracy</span><b>${Math.round(average.accuracy)}%</b></div>
      <div><span>Pace <small>(min:sec)</small></span><b>${readinessPace(average.pace)}</b></div>
      <div><span>Score change</span><b>${change} <small>${Math.abs(difference)===3?'mark':'marks'}</small></b></div>
    </div>
    <p>First to latest · ${sample.map(item=>mockLabel(item.result.code).replace(' · ',' ')).join(' → ')}</p>
  </section>`
}

function readinessEmpty(active) {
  return `<section class="readyEmpty">
    <img src="assets/exam-clock.svg" alt="" width="184" height="152">
    <h2>${active?'Your mock is in progress':'Start with one timed mock'}</h2>
    <p>${active?'Submit your mock to see your first result here.':'Choose a GATE CSE paper. After submission you’ll see your score, accuracy and time per answer here.'}</p>
    <a class="row primary" href="${active?'#mocks/run':'#mocks'}">${icon(active?'play':'timer')} ${active?'Resume exam':'Choose a mock exam'} ${icon('arrow')}</a>
    <p>For a comparison, answer at least ${readinessMinimum} of 65 questions on three different papers.</p>
  </section>`
}

function revealReadyPoint() {
  const scroll = $('#readyScroll')
  const target = $('#readyScroll .readyPoint[aria-pressed="true"]')
  if (target) scroll.scrollLeft = target.offsetLeft+(target.offsetWidth-scroll.clientWidth)/2
}

function readinessPage() {
  const report = readinessReport(state.mocks)
  const active = !!state.mocks?.active
  const entries = report.attempts
  const previousMetric = $('#readiness [data-metric][aria-pressed="true"]')?.dataset.metric
  $('#learn').innerHTML = `<section id="readiness" aria-labelledby="readinessTitle">
    <div class="paperTop">
      <a class="row" href="#progress">${icon('back')} My progress</a>
      <button id="readyHelp" aria-haspopup="dialog">${icon('info')} How it works</button>
    </div>
    <div class="readyHeading">
      <h1 id="readinessTitle">Exam readiness</h1>
      ${entries.length?`<a class="row primary" href="${active?'#mocks/run':'#mocks'}">${icon('timer')} ${active?'Resume mock':'Take a mock'}</a>`:''}
    </div>
    ${!entries.length?readinessEmpty(active):`
      ${readinessOverview(report)}
      <div class="readyGrid">
        <section class="readyChart" aria-labelledby="historyTitle">
          <div class="readyChartHeading">
            <h2 id="historyTitle">Mock history</h2>
            <div class="readyTabs" role="group" aria-label="Chart metric">
              <button data-metric="score">Score</button><button data-metric="accuracy">Accuracy</button><button data-metric="pace">Pace</button>
            </div>
          </div>
          <div id="readyPlot"></div>
        </section>
        <section class="readyAttempt" aria-label="Selected mock">
          <div class="readyPicker">
            <div aria-live="polite" aria-atomic="true" id="readyCaption"></div>
            <div class="row">
              <button id="readyPrev" class="tool" aria-label="Previous mock">${icon('previous')}</button>
              <button id="readyNext" class="tool" aria-label="Next mock">${icon('next')}</button>
            </div>
          </div>
          <div id="readyResult"></div>
        </section>
        <section id="readyClock"></section>
        <section id="readyAdvice"></section>
      </div>
      ${mockSaveFailed?mockSyncNote():''}`}
  </section>`
  $('#readyHelp').onclick = readinessHelp
  if (!entries.length) return
  const requested = Number(location.hash.split('/')[1])
  const found = entries.findIndex(item=>item.result.started===requested)
  let selected = found<0?entries.length-1:found
  let metric = previousMetric || 'score'
  const plot = $('#readyPlot')
  const prev = $('#readyPrev'), next = $('#readyNext')

  function select(index,remember=true) {
    selected = Math.max(0,Math.min(index,entries.length-1))
    const entry = entries[selected]
    if (remember) history.replaceState(null,'','#readiness/'+entry.result.started)
    const buttons = plot.querySelectorAll('.readyPoint')
    buttons.forEach((button,i)=>{
      button.setAttribute('aria-pressed',String(i===selected))
      button.tabIndex = i===selected?0:-1
    })
    revealReadyPoint()
    prev.disabled = selected===0
    next.disabled = selected===entries.length-1
    showReadyAttempt(entry,selected,report)
  }

  function draw() {
    for (const tab of $('.readyTabs').querySelectorAll('button')) {
      tab.setAttribute('aria-pressed',String(tab.dataset.metric===metric))
    }
    plot.dataset.unit = metric
    plot.innerHTML = readinessPlot(entries,metric)
    select(selected,false)
    moveElement(plot.querySelector('.readyLine'),[{opacity:0},{opacity:1}],300)
  }
  for (const tab of $('.readyTabs').querySelectorAll('button')) {
    tab.onclick = ()=>{metric=tab.dataset.metric;draw()}
  }
  prev.onclick = ()=>select(selected-1)
  next.onclick = ()=>select(selected+1)
  plot.onclick = event=>{
    const button = event.target.closest('.readyPoint')
    if (button) select(Number(button.dataset.index))
  }
  plot.onkeydown = event=>{
    if (!event.target.closest('.readyPoint')) return
    const keys = {Home:0,End:entries.length-1,ArrowRight:selected+1,ArrowLeft:selected-1}
    if (!Object.hasOwn(keys,event.key)) return
    event.preventDefault()
    select(keys[event.key])
    plot.querySelector('[aria-pressed="true"]').focus({preventScroll:true})
  }
  draw()
}

function readinessPlot(entries,metric) {
  const {ticks,points} = readinessScale(entries,metric)
  const axis = {score:'Marks out of 100',accuracy:'Correct answers (%)',pace:'Minutes per answer (min:sec)'}[metric]
  // SVG coordinates are percentages of the plot, matching the HTML hit targets.
  // Begin a new segment after every missing measurement.
  const line = points.map((y,i)=>y===null?'':(i && points[i-1]!==null?'L':'M')+((i+.5)*100/points.length)+' '+y).join(' ')
  const hint = entries.length===1?'Submit another mock to see more points.':
    points.includes(null)?'A dash means this measure is unavailable.':'Select a point to inspect that mock.'
  return `<div class="readyAxis">${axis}</div>
    <div class="readyFigure">
      <div class="readyTicks" aria-hidden="true">${ticks.map(t=>`<span style="top:${t.y}%">${t.label}</span>`).join('')}</div>
      <div id="readyScroll">
        <div class="readyPlotArea" role="group" aria-label="${axis}, oldest first. Use left and right arrows to select a mock." style="min-width:${entries.length*42}px">
          ${ticks.map(t=>`<i class="readyRule" style="top:${t.y}%"></i>`).join('')}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path class="readyLine" d="${line}" vector-effect="non-scaling-stroke"/>
          </svg>
          ${entries.map((entry,i)=>{
            const y = points[i]
            const label = readinessValue(entry,metric)
            const description = 'Mock '+(i+1)+', '+mockLabel(entry.result.code)+', '+mockDate(entry.result.finished)+', '+axis+' '+(y===null?'unavailable':label)
            return `<button class="readyPoint ${y===null?'noPoint':''}" data-index="${i}" aria-label="${description}" style="--point:${y??100}%">
              <span class="readyMark"></span><span class="readyValue">${label}</span><span class="readyIndex">${i+1}</span>
            </button>`
          }).join('')}
        </div>
      </div>
    </div>
    <p class="readyHint">${entries.length===1?'1 submission':'Oldest to latest'} · ${hint}</p>`
}

function showReadyAttempt(item,index,report) {
  const {result,score,answered,elapsed} = item
  const number = index+1
  $('#readyCaption').innerHTML = `<span>Mock ${number} of ${report.attempts.length}</span>
    <h2>${mockLabel(result.code)}</h2><time>${mockDate(result.finished)}</time>`
  $('#readyResult').innerHTML = `<div class="readyMetrics">
      <div><span>Score</span><b>${readinessValue(item,'score')}</b></div>
      <div><span>Accuracy</span><b>${readinessValue(item,'accuracy')}</b></div>
      <div><span>Pace <small>(m:ss)</small></span><b>${readinessValue(item,'pace')}</b></div>
    </div>
    <div class="mockStack" aria-hidden="true"><i style="flex:${score.correct}"></i><i style="flex:${score.incorrect}"></i><i style="flex:${score.skipped}"></i></div>
    <div class="readyKey"><span>${score.correct} correct</span><span>${score.incorrect} wrong</span><span>${score.skipped} skipped</span></div>
    <p class="readyPenalty">MCQ penalty · ${mockMarks(score.deducted)} ${score.deducted===3?'mark':'marks'} deducted</p>
    <div class="readyLinks">
      <a class="row" href="${mockResultLink(result)}">Full result ${icon('arrow')}</a>
      <a href="#mocks/review-${result.started}">Review answers</a>
    </div>`
  const points = result.checkpoints
  const timing = !points?'This older mock only has total time.':elapsed<mockHour?'You submitted before the first hour.':
    'Counts show saved answers at each checkpoint. Clearing an answer can lower the count.'
  const milestones = (points || []).map((count,i)=>({count,label:(i+1)*60+' min'}))
  milestones.push({count:answered,label:'Finish'})
  $('#readyClock').innerHTML = `<h2 class="row">${icon('timer')} Pacing</h2>
    <p>${mockTime(elapsed)} used · ${answered} of 65 answered</p>
    <div class="readyCheckpoints">${milestones.map(({count,label})=>`<div>
      <span>${label}</span><i><i style="width:${100*count/65}%"></i></i><b>${count}</b></div>`).join('')}</div>
    <p class="readyHint">${timing} Pace includes review time and time away.</p>`
  const focus = readinessFocus(item)
  $('#readyAdvice').innerHTML = `<div class="row">${icon('compass')} Next step for mock ${number}</div>
    <h2>${focus.title}</h2>
    <p>${focus.detail}</p>
    ${focus.group?`<button class="ghost">${icon('Practice')} ${focus.action}</button>`:
      `<a class="row" href="${focus.href}">${focus.action} ${icon('arrow')}</a>`}`
  if (focus.group) $('#readyAdvice button').onclick = ()=>startDrill(focus.group)
}

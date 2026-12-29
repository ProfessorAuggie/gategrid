// Only authorized, server-aggregated counts reach the Insights tab.
// Render student-provided text through textContent.
function insightText(parent, tag, text, className = '') {
  const node = document.createElement(tag)
  if (className) node.className = className
  node.textContent = text
  parent.append(node)
  return node
}

function profileDisplay(key, value) {
  if (key === 'strong_subjects' || key === 'weak_subjects')
    return value.map(i => subjects[i][0]).join(', ')
  if (key === 'weekly_slots') return weekSummary(value)
  if (key === 'study_days') return value.map(day => weekdays[day]).join(', ')
  if (key === 'coverage') return value + '%'
  if (key === 'study_hours') return value + ' h'
  if (key === 'mock_marks' || key === 'gate_marks') return value + ' / 100'
  if (['exam_date','pause_from','pause_to'].includes(key)) return fmt(Date.parse(value))
  return String(value)
}

function insightGroup(panel, heading, values, key) {
  const card = insightText(panel, 'article', '', 'insightCard')
  insightText(card, 'h3', heading)
  if (!values?.length) {
    insightText(card, 'p', 'No responses yet.')
    return
  }
  const high = Math.max(...values.map(row=>row.count), 1)
  const list = insightText(card, 'div', '', 'insightBars')
  for (const {label,count} of values) {
    let title = label
    if (key === 'weak') title = subjects[Number(label)]?.[0] || 'Other'
    if (key === 'plan') title = Object.hasOwn(plans,label) ? plans[label].name : 'Other'
    const row = insightText(list, 'div', '', 'insightBar')
    insightText(row, 'span', title)
    insightText(row, 'b', count)
    const line = insightText(row,'div','')
    const fill = insightText(line,'i','')
    fill.style.width = 100 * count / high + '%'
    moveElement(fill,[{scale:'0 1'},{scale:'1 1'}],420)
  }
  if (values.length > 5) {
    const toggle = insightText(card,'button','Show all ' + values.length)
    toggle.setAttribute('aria-expanded','false')
    toggle.onclick = () => {
      const open = list.classList.toggle('allRows')
      toggle.textContent = open ? 'Show fewer' : 'Show all ' + values.length
      toggle.setAttribute('aria-expanded', String(open))
    }
  }
}

function drawTrend(panel, series, metric, personal = false) {
  const points = series.filter(item=>item.metric === metric)
  const percent = metric === 'coverage'
  const suffix = percent ? '%' : ' / 100'
  const card = insightText(panel,personal?'section':'article','', 'insightCard trendCard')
  insightText(card,'h3',percent ? 'Syllabus coverage' : 'Mock marks')
  if (!points.length) {
    insightText(card,'p','No updates yet.')
    return
  }
  const last = points.at(-1)
  const label = insightText(card,'div','','trendHeadline')
  insightText(label,'strong',last.value + suffix)
  insightText(label,'span',fmt(Date.parse(last.date)))
  if (points.length > 1) {
    const start = Date.parse(points[0].date)
    const span = Date.parse(last.date) - start
    const floor = Math.min(0, ...points.map(p=>p.value))
    const graph = document.createElementNS('http://www.w3.org/2000/svg','svg')
    graph.setAttribute('viewBox','0 0 400 110')
    graph.setAttribute('aria-hidden','true')
    const coords = points.map(p=>[6 + 388 * (Date.parse(p.date) - start) / span,
      103 - 96 * (p.value - floor) / (100 - floor)])
    // Dates are spaced by elapsed calendar days. The table provides exact values.
    const line = document.createElementNS(graph.namespaceURI,'polyline')
    line.setAttribute('points',coords.map(pair=>pair.join(',')).join(' '))
    graph.append(line)
    for (const [x,y] of coords) {
      const dot = document.createElementNS(graph.namespaceURI,'circle')
      dot.setAttribute('cx',String(x))
      dot.setAttribute('cy',String(y))
      dot.setAttribute('r','3.5')
      graph.append(dot)
    }
    card.append(graph)
    const range = insightText(card,'div','','trendRange')
    for (const point of [points[0],last])
      insightText(range,'span',fmt(Date.parse(point.date)) + ' · ' + point.value + (percent ? '%' : ''))
  } else insightText(card,'p','One day recorded. A second day will start the chart.')
  const details = insightText(card,'details','')
  insightText(details,'summary', 'View daily values')
  for (const p of points.slice().reverse()) {
    const row = insightText(details,'div','','dailyValue')
    insightText(row,'span',fmt(Date.parse(p.date)))
    if (!personal) insightText(row,'span',p.samples + (p.samples === 1 ? ' student' : ' students'))
    insightText(row,'b',p.value + suffix)
  }
}

async function showInsights(panel) {
  panel.innerHTML = '<div class="insightTop row"><div><h2>Student insights</h2>' +
    '<p>All accounts · Active means a sign-in or progress save in the last 7 days.</p></div>' +
    '<button class="ghost">' + icon('reset') + 'Refresh</button></div>' +
    '<div class="insightContent" role="status">Loading insights…</div>'
  const out = panel.querySelector('.insightContent')
  panel.querySelector('button').onclick = () => showInsights(panel)
  try {
    const data = await adminReport({},true)
    if (!out.isConnected || !adminAccess || switchingStudent) return
    out.replaceChildren()
    const stats = insightText(out,'div','','insightStats')
    for (const [name,value,sub] of [
      ['Active students',data.active,'Last 7 days'],
      ['Inactive students',data.total - data.active,'No recent activity'],
      ['Average coverage',data.coverage == null ? '—' : data.coverage + '%',data.coverageCount + ' reported'],
      ['Average mock marks',data.mock == null ? '—' : data.mock + ' / 100',data.mockCount + ' reported']
    ]) {
      const box = insightText(stats,'article','')
      insightText(box,'span',name)
      insightText(box,'strong',value)
      insightText(box,'small',sub)
    }
    insightText(out,'h2','Progress over time')
    insightText(out,'p','Daily averages for students who updated each measure, over the last 30 reporting days in India. Values are self-reported.')
    const trends = insightText(out,'div','','insightGrid')
    drawTrend(trends, data.series, 'coverage')
    drawTrend(trends, data.series, 'mock')
    insightText(out,'h2','Student breakdown')
    insightText(out,'p','Each bar counts students. Unanswered questions are excluded. A student can select several weak subjects.')
    const groups = insightText(out,'div','','insightGrid')
    for (const [key,heading] of Object.entries({
      weak:'Most common weak subjects',plan:'Active study plans',stage:'Preparation level',
      year:'Target GATE year',college:'Colleges · Top 50',region:'State or union territory'
    })) insightGroup(groups,heading,data.groups[key],key)
  } catch {
    out.textContent = 'Couldn’t load insights. Refresh to try again.'
  }
}

async function studentAnswers(panel,id) {
  try {
    const data = await adminReport({p_user:id},true)
    if (!panel.isConnected || !modal.open || !data?.student || !adminAccess || switchingStudent) return
    const fields = Object.entries(data.student).filter(([,v]) => v != null)
    if (!fields.length) return
    const details = insightText(panel,'details','','answerReport')
    insightText(details,'summary','Profile answers and progress history')
    const list = insightText(details,'dl','')
    for (const [key,label] of Object.entries(profileLabels)) {
      if (data.student[key] == null) continue
      insightText(list,'dt',label)
      insightText(list,'dd',profileDisplay(key,data.student[key]))
    }
    if (data.series?.length) {
      insightText(details,'p','Self-reported updates · Most recent 30 reporting days')
      drawTrend(details,data.series,'coverage',true)
      drawTrend(details,data.series,'mock',true)
    }
  } catch {
    panel.textContent = 'Profile answers unavailable. Reopen the account to retry.'
  }
}

// A profile is created only after Supabase has loaded the student's private row.
let profile = null

function canPlan() {
  return !!profile && !switchingStudent && profile.user.id === accountUser?.id
}

function saveStudy() {
  if (canPlan()) return profile.sync.save(progressSnapshot())
  if (!profile && !switchingStudent) localStorage.gategrid = JSON.stringify(state)
}

function saveTimetable() {
  if (!canPlan() || !config) return
  return profile.sync.save(progressSnapshot())
}

function progressSnapshot() {
  const saved = { ...profile.saved }
  if (config) saved[config.plan] = config
  return { schema: 1, study: state, active: config?.plan || null, saved }
}

// Old or interrupted browser saves must not prevent the app from starting.
// Read each item separately and leave the stored copy untouched on failure.
function localRecord(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null')
    return value && typeof value==='object' && !Array.isArray(value) ? value : null
  } catch { return null }
}

function readGuestStudy() {
  const data = localRecord('gategrid')
  if (!data) return {}
  const clean = readStudy(data)
  // Older checklists saved entire lesson groups.
  outline.forEach((rows,i)=>rows.forEach((row,j)=>{
    if (data[i+'-'+j]) row.forEach((_,k)=>{ clean[key(i,j,k)] = true })
  }))
  if (!Object.keys(clean.place).length) delete clean.place
  if (!Object.keys(clean.step).length) delete clean.step
  return clean
}

// Read old browser timetables only for the optional first-login import.
function guestSnapshot() {
  const active = localRecord('gategridSchedule')
  if (active && !active.plan) active.plan = 'original'
  const saved = {}
  for (const id of Object.keys(plans)) {
    const backup = localRecord('gategridSchedule-' + id)
    for (const timetable of [active?.plan === id ? active : null, backup]) {
      if (!timetable) continue
      try {
        saved[id] = readTimetable(id,timetable)
        break
      } catch { /* Try the per-plan copy, then continue importing other plans. */ }
    }
  }
  return { schema: 1, study: state, active: active && Object.hasOwn(saved,active.plan) ? active.plan : null, saved }
}

// Treat all remote data as input. Only copy fields used by the study pages.
function readStudy(data) {
  const result = { place: {}, step: {} }
  for (const field of ['read', 'last']) {
    const i = data[field]
    if (Number.isInteger(i) && outline[i]) result[field] = i
  }
  outline.forEach((rows, i) => {
    if (data['b' + i] === true) result['b' + i] = true
    const score = data['score' + i]
    if (typeof score === 'string' && /^[0-3] \/ 3$/.test(score)) result['score' + i] = score
    const place = data.place?.[i]
    if (Number.isInteger(place) && rows[place]) result.place[i] = place
    rows.forEach((row, j) => {
      const step = data.step?.[i + '-' + j]
      if ([0, 1, 2].includes(step)) result.step[i + '-' + j] = step
      row.forEach((_, k) => {
        const item = key(i, j, k)
        if (data[item] !== true) return
        result[item] = true
        if (data.reviews?.[item]) {
          const review = readReview(data.reviews[item])
          if (review) {
            result.reviews ??= {}
            result.reviews[item] = review
          }
        }
      })
    })
  })
  if (data.mocks) {
    const mocks = readMocks(data.mocks)
    if (mocks) result.mocks = mocks
  }
  if (data.topicAttempts) {
    const attempts = readTopicAttempts(data.topicAttempts)
    if (attempts) result.topicAttempts = attempts
  }
  if (data.mistakes) {
    const book = readMistakes(data.mistakes)
    if (book) result.mistakes = book
  }
  if (data.pastAnswers) {
    const answers = readPaperAnswers(data.pastAnswers)
    if (answers) result.pastAnswers = answers
  }
  if (data.dailyGoals) {
    const goals = readDailyGoals(data.dailyGoals)
    if (goals) result.dailyGoals = goals
  }
  if (data.studyTime) {
    const time = readStudyTime(data.studyTime)
    if (time) result.studyTime = time
  }
  if (data.activity) {
    const activity = readActivity(data.activity)
    if (activity) result.activity = activity
  }
  return result
}

function readTimetable(id, value) {
  const { plan, week, start, finish, exam, mode, version, hours, time } = value
  const isDate = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && iso(Date.parse(d)) === d
  const valid = plan === id && Array.isArray(week) && week.length > 0 && week.length <= 7 &&
    week.every(day => Number.isInteger(day) && day >= 0 && day <= 6) &&
    (mode === 'exam' ? isDate(exam) : isDate(start)) &&
    [start, finish, exam].every(date => date == null || date === '' || isDate(date))
  if (!valid) throw Error('Invalid timetable')
  const checked = {}
  for (const [task, done] of Object.entries(value.checked || {})) {
    if (done === true && /^[a-z0-9-]{1,64}$/.test(task)) checked[task] = true
  }
  const clean = { plan, week, start, finish, exam, mode: mode === 'exam' ? 'exam' : 'start', checked }
  if (version === 2) {
    if (!Number.isFinite(hours) || typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
      throw Error('Invalid study hours')
    Object.assign(clean, { version, hours, time })
    if (value.catchUp) {
      const catchUp = readCatchUp(value.catchUp)
      if (catchUp) clean.catchUp = catchUp
    }
    if (value.slots != null) {
      if (!validSlots(value.slots) || !validSpecialWeeks(value.specialWeeks)) throw Error('Invalid weekly availability')
      Object.assign(clean,slotSettings(value.slots),{specialWeeks:value.specialWeeks || {}})
    } else if (value.specialWeeks != null) throw Error('Missing weekly availability')
    if (value.pauseFrom && isDate(value.pauseFrom) && isDate(value.pauseTo) && value.pauseTo >= value.pauseFrom)
      Object.assign(clean, { pauseFrom: value.pauseFrom, pauseTo: value.pauseTo })
    if (Array.isArray(value.focus))
      clean.focus = value.focus.filter(i => Number.isInteger(i) && i >= 0 && i < subjects.length).slice(0, subjects.length)
  } else if (version != null && version !== 1) throw Error('Unknown timetable version')
  // Preserve private plan settings and checks even while the course is locked.
  // No task content comes from progress, and an archived plan never grants access.
  if (!isPaidPlan(id) && !makePlan(clean).size) throw Error('Empty timetable')
  return clean
}

function readProgress(data) {
  if (data?.schema !== 1 || !data.study || !data.saved) throw Error('Unknown progress format')
  const saved = {}
  for (const [id, value] of Object.entries(data.saved)) {
    if (!Object.hasOwn(plans, id)) throw Error('Unknown study plan')
    saved[id] = readTimetable(id, value)
  }
  if (data.active !== null && (typeof data.active !== 'string' || !Object.hasOwn(saved, data.active)))
    throw Error('Missing active timetable')
  return { study: readStudy(data.study), config: saved[data.active] || null, saved }
}

async function fetchProgress(client, userId) {
  const { data, error } = await client.from('gategrid_progress')
    .select('progress,revision').eq('user_id', userId).maybeSingle()
  if (error) throw error
  return data
}

// Serialize writes and keep the latest edit while a request is in flight.
// An empty UPDATE (or racing INSERT) means another session saved first.
function createProgressSync(client, userId, revision, notify) {
  let pending = null
  let running = false
  let conflict = false
  let stopped = false

  function write(progress) {
    const table = client.from('gategrid_progress')
    const query = revision
      ? table.update({ progress }).eq('user_id', userId).eq('revision', revision)
      : table.insert({ user_id: userId, progress })
    return query.select('revision').maybeSingle()
  }

  // A preview replaces the timetable only after the exact revision is saved.
  // Never enqueue an unsuccessful preview to be silently retried later.
  let committing = false
  async function commit(progress, expected) {
    if (running || stopped || conflict || pending || !revision || revision!==expected) return false
    running = committing = true
    try {
      const { data, error } = await write(structuredClone(progress))
      if (stopped) return false
      if (error) throw error
      if (!data?.revision || pending) {
        conflict = true
        notify('conflict')
        return false
      }
      revision = data.revision
      return true
    } finally {
      running = committing = false
      if (pending && !conflict) flush()
    }
  }

  async function flush() {
    if (running || stopped || conflict || !pending) return
    running = true
    notify('saving')
    try {
      while (pending && !stopped) {
        const progress = pending
        const { data, error } = await write(progress)
        if (stopped) return
        if (error?.code === '23505' || (!error && !data)) {
          conflict = true
          notify('conflict')
          return
        }
        if (error || !data?.revision) throw error || Error('Missing revision')
        revision = data.revision
        if (pending === progress) pending = null
      }
      if (!stopped) notify('saved')
    } catch {
      if (!stopped) notify('error')
    } finally {
      running = false
    }
  }

  return {
    save(snapshot) {
      if (stopped) return
      pending = structuredClone(snapshot)
      return flush()
    },
    retry: flush, commit,
    dirty: () => (committing || !!pending) && !stopped,
    version: () => revision,
    current: value => !pending && !stopped && !!revision && revision === value,
    stop() { stopped = true }
  }
}

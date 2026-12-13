const { subjects, shuffled, normalizeBanks, drawQuestions, score, errorMode } = ExamData
const requestedSubject = new URLSearchParams(location.search).get('subject')
const subject = Object.hasOwn(subjects, requestedSubject) ? requestedSubject : 'ats'
const config = subjects[subject]
const storageKey = `HAO_EXAMS_V2_${subject.toUpperCase()}`
const previousPrefix = subject.toUpperCase()
const view = document.querySelector('#exam-view')
const dialog = document.querySelector('#exam-dialog')
const lineUrl = 'https://line.me/R/ti/p/@143vvmgn'
const resultPageSize = 20
let banks
let questionIndex
let session
let timer
let dialogAction
let homeTab = 'papers'
let currentReview
let memory = { history: [], wrong: [] }
let legacyHistory = []
let legacyWrong = []

const get = id => document.getElementById(id)
function element(tag, className, content) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (content !== undefined) node.textContent = content
  return node
}

function button(label, action, primary = false) {
  const control = element('button', `button button-${primary ? 'primary' : 'outline'}`, label)
  control.type = 'button'
  control.addEventListener('click', action)
  return control
}

function link(label, href, external = false) {
  const control = element('a', 'button button-outline', label)
  control.href = href
  if (external) {
    control.target = '_blank'
    control.rel = 'noopener'
  }
  return control
}

function heading(node, scroll = false) {
  node.tabIndex = -1
  node.focus({ preventScroll: true })
  if (scroll) node.scrollIntoView({ block: 'start' })
}

function showView(title, ...content) {
  view.replaceChildren(...content)
  if (title) heading(title, true)
}

function readStorage(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}

function readMemory() {
  const saved = readStorage(storageKey, {})
  return {
    history: Array.isArray(saved.history) ? saved.history : [],
    wrong: Array.isArray(saved.wrong) ? saved.wrong : []
  }
}

function wrongQuestions(scope = 'all') {
  return [...new Set([...memory.wrong, ...legacyWrong])]
    .map(key => questionIndex.get(key))
    .filter(question => question && (scope === 'all' || (scope === 'first' ? question.id <= 489 : question.id >= 490)))
}

function saveAttempt(record) {
  const saved = readMemory()
  const history = new Map([...saved.history, ...memory.history, record].map(entry => [entry.id, entry]))
  memory = {
    history: [...history.values()].sort((a, b) => b.created - a.created),
    wrong: [...new Set([...saved.wrong, ...memory.wrong, ...record.items
      .filter(item => item.choice !== questionIndex.get(item.key).answer).map(item => item.key)])]
  }
  try {
    localStorage.setItem(storageKey, JSON.stringify(memory))
  } catch {
    const warning = get('storage-warning')
    warning.textContent = '瀏覽器無法儲存這次紀錄。本次成績仍可檢討，關閉頁面後可能不保留。'
    warning.hidden = false
  }
}

function modeTitle(mode, group) {
  return mode.recordTitle || (group === '模擬測驗' || group === '分卷練習' ? mode.title : `${group}・${mode.title}`)
}

function modeCard(mode, group) {
  const card = element('button', 'mode-card')
  card.type = 'button'
  const total = mode.sources.reduce((sum, part) => sum + (part.count ?? part.end - part.start), 0)
  card.append(
    element('strong', '', mode.title),
    element('span', '', `${total} 題 ・ ${mode.minutes} 分鐘`)
  )
  if (mode.availability) card.append(element('span', '', mode.availability))
  card.addEventListener('click', () => start(mode, modeTitle(mode, group)))
  return card
}

function modeGroup(group) {
  const section = element('section', 'mode-group')
  const cards = element('div', 'mode-grid')
  cards.append(...group.modes.map(mode => modeCard(mode, group.title)))
  section.append(element('h3', '', group.title))
  if (group.description) section.append(element('p', 'muted', group.description))
  section.append(cards)
  return section
}

function paperList() {
  const panel = element('div', 'exam-stack')
  panel.append(...config.groups.map(modeGroup))
  if (config.chapters) {
    const section = element('section', 'mode-group')
    section.append(element('h3', '', '章節練習'))
    for (const chapter of config.chapters) {
      const details = element('details', 'chapter')
      const cards = element('div', 'mode-grid')
      cards.append(...chapter.modes.map(mode => modeCard(mode, chapter.title)))
      details.append(element('summary', '', chapter.title), cards)
      section.append(details)
    }
    panel.append(section)
  }
  if (config.files) {
    const section = element('section', 'mode-group')
    const links = element('div', 'actions exam-actions')
    links.append(...config.files.map(([name, filename]) => link(name, filename, true)))
    if (config.questionSource) links.append(link('證基會題庫下載與修訂公告', config.questionSource, true))
    section.append(element('h3', '', '題庫 PDF'), links)
    panel.append(section)
  }
  return panel
}

function renderHome(tab = homeTab, moveFocus = true) {
  homeTab = tab
  currentReview = null
  const intro = element('section', 'exam-panel subject-panel')
  const title = element('h2', '', config.title)
  const copy = element('div')
  copy.append(title, element('p', 'muted', config.description))
  const bankNames = config.activeBankNames?.() ?? Object.keys(config.readBanks())
  const total = bankNames.reduce((sum, name) => sum + banks[name].length, 0)
  intro.append(copy, element('p', 'bank-total', `題庫 ${total.toLocaleString('zh-TW')} 題`))

  const tabs = element('div', 'workspace-tabs')
  tabs.setAttribute('aria-label', '測驗功能')
  const options = [['papers', '選擇測驗'], ['wrong', '錯題複習'], ['history', '練習紀錄']]
  for (const [id, label] of options) {
    const control = button(label, () => renderHome(id, false))
    control.id = `workspace-${id}`
    control.setAttribute('aria-pressed', String(tab === id))
    tabs.append(control)
  }
  const panels = { papers: paperList, history: historyList, wrong: errorList }
  showView(moveFocus ? title : null, intro, tabs, panels[tab]())
  if (moveFocus === false) get(`workspace-${tab}`).focus({ preventScroll: true })
}

function errorList() {
  const panel = element('section', 'exam-panel')
  const wrong = wrongQuestions()
  panel.append(element('h3', '', '錯題複習'))
  if (!wrong.length) {
    panel.append(element('p', 'muted', '目前沒有錯題。交卷後，答錯或未作答的題目會出現在這裡。'))
    return panel
  }
  panel.append(element('p', 'muted', `目前累積 ${wrong.length} 題。選擇範圍重新練習。`))
  const actions = element('div', 'actions exam-actions')
  const scopes = subject === 'inv' ? ['all', 'first', 'second'] : ['all']
  for (const scope of scopes) {
    const questions = wrongQuestions(scope)
    if (!questions.length) continue
    const mode = errorMode(subject, questions, scope)
    actions.append(button(`${mode.title}（${questions.length} 題）`, () => start(mode, mode.title), scope === 'all'))
  }
  panel.append(actions)
  const questions = element('div', 'review-list')
  showWrongQuestions(questions, wrong, 0)
  panel.append(questions)
  return panel
}

function pagination(page, pages, change) {
  const paging = element('div', 'actions exam-actions pagination')
  const previous = button('上一頁', () => change(page - 1))
  const next = button('下一頁', () => change(page + 1))
  previous.disabled = page === 0
  next.disabled = page + 1 === pages
  const position = element('span', 'muted', `第 ${page + 1}／${pages} 頁`)
  position.setAttribute('role', 'status')
  paging.append(previous, position, next)
  return paging
}

function showWrongQuestions(container, questions, page) {
  const title = element('h4', '', '錯題本')
  const rows = questions.slice(page * resultPageSize, (page + 1) * resultPageSize)
  container.replaceChildren(title, ...rows.map(question => {
    const bankLabel = config.questionBankLabels?.[question.key.split(':')[0]]
    const label = bankLabel ? `${bankLabel}・${question.question}` : question.question
    return questionDetails(question, label)
  }))
  const pages = Math.ceil(questions.length / resultPageSize)
  if (pages > 1) container.append(pagination(page, pages, next => {
    showWrongQuestions(container, questions, next)
    heading(container.querySelector('h4'), true)
  }))
}

function historyList() {
  const panel = element('section', 'exam-panel')
  panel.append(element('h3', '', '練習紀錄'))
  const records = [...memory.history, ...legacyHistory]
  if (records.length === 0) {
    panel.append(element('p', 'muted', '完成一份測驗後，可以回到這裡查看成績與作答。'))
    return panel
  }
  const list = element('ul', 'history-list')
  for (const record of records) {
    const row = element('li', 'history-row')
    const copy = element('div')
    copy.append(element('strong', '', record.title), element('p', 'muted', record.date))
    row.append(copy, element('strong', 'history-score', `${record.score} 分`),
      button('查看作答', () => openResult(record)))
    list.append(row)
  }
  panel.append(list)
  return panel
}

function start(mode, title) {
  let questions = mode.errorScope ? wrongQuestions(mode.errorScope) : drawQuestions(mode, banks)
  if (mode.errorScope && subject === 'inv') questions = shuffled(questions)
  if (!questions.length) return renderHome('wrong')
  const duration = mode.minutes * 60 * 1000
  session = {
    mode, title, questions, duration, remaining: duration, deadline: Date.now() + duration,
    answers: Array(questions.length).fill(null), flagged: new Set(), index: 0, paused: false
  }
  renderExam()
  tick()
  timer = setInterval(tick, 300)
}

function clockText(seconds) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

function tick() {
  if (!session || session.paused) return
  session.remaining = Math.max(0, session.deadline - Date.now())
  const clock = get('exam-clock')
  if (clock) {
    clock.textContent = clockText(Math.ceil(session.remaining / 1000))
    clock.classList.toggle('timer-warning', session.remaining <= 60_000)
  }
  if (session.remaining === 0) finish(true)
}

function renderExam() {
  const bar = element('div', 'exam-panel exam-bar')
  const copy = element('div')
  const title = element('h2', '', session.title)
  const progress = element('p', 'muted')
  progress.id = 'exam-progress'
  copy.append(title, progress)
  const clock = element('span', 'timer')
  clock.id = 'exam-clock'
  clock.setAttribute('role', 'timer')
  clock.textContent = clockText(Math.ceil(session.remaining / 1000))
  const time = element('div', 'time-group')
  time.append(element('span', 'muted', '剩餘時間'), clock)
  if (subject !== 'ats') time.append(button(session.paused ? '繼續計時' : '暫停計時', togglePause))
  bar.append(copy, time)

  if (session.paused) {
    const notice = element('div', 'exam-panel paused-panel')
    notice.append(element('h3', '', '測驗已暫停'), button('繼續作答', togglePause, true))
    showView(title, bar, notice)
    return
  }

  const layout = element('div', 'question-layout')
  const content = element('section', 'exam-panel question-panel')
  content.id = 'question-panel'
  const sidebar = element('aside', 'exam-panel question-sidebar')
  const palette = element('div', 'question-palette')
  palette.id = 'question-palette'
  session.questions.forEach((question, index) => {
    const item = button(String(index + 1), () => showQuestion(index, true))
    item.dataset.index = index
    palette.append(item)
    updatePaletteItem(item, index)
  })
  const controls = element('div', 'sidebar-actions')
  controls.append(button('確認交卷', confirmSubmit, true),
    button('離開測驗', confirmLeave))
  sidebar.append(element('h3', '', '題號導覽'), palette, controls)
  layout.append(content, sidebar)
  showView(null, bar, layout)
  showQuestion(session.index, true)
}

function togglePause() {
  if (!session.paused) {
    tick()
    if (!session) return
    session.paused = true
  } else {
    session.paused = false
    session.deadline = Date.now() + session.remaining
  }
  renderExam()
}

function updatePaletteItem(node, index) {
  const answered = session.answers[index] !== null
  const flagged = session.flagged.has(index)
  node.classList.toggle('is-answered', answered)
  node.classList.toggle('is-flagged', flagged)
  if (index === session.index) node.setAttribute('aria-current', 'step')
  else node.removeAttribute('aria-current')
  node.setAttribute('aria-label', `第 ${index + 1} 題，${answered ? '已作答' : '未作答'}${flagged ? '，已標記' : ''}`)
}

function optionEntries(question) {
  return Array.isArray(question.options)
    ? question.options.map((text, index) => [String.fromCharCode(65 + index), text])
    : Object.entries(question.options)
}

function updateProgress() {
  const progress = session.answers.filter(answer => answer !== null).length
  get('exam-progress').textContent = `已作答 ${progress}／${session.questions.length} 題`
}

function showQuestion(index, focus) {
  const palette = get('question-palette')
  const previous = session.index
  session.index = index
  updatePaletteItem(palette.children[previous], previous)
  updatePaletteItem(palette.children[index], index)
  updateProgress()
  const question = session.questions[index]
  const top = element('div', 'question-top')
  const number = element('p', 'muted', `第 ${index + 1} 題／共 ${session.questions.length} 題`)
  const flag = button('標記本題', () => {
    if (session.flagged.has(index)) session.flagged.delete(index)
    else session.flagged.add(index)
    flag.setAttribute('aria-pressed', String(session.flagged.has(index)))
    updatePaletteItem(palette.children[index], index)
  })
  flag.setAttribute('aria-pressed', String(session.flagged.has(index)))
  top.append(number, flag)
  const title = element('h3', 'question-text', question.question)
  const answers = element('div', 'answer-list')
  answers.setAttribute('role', 'group')
  answers.setAttribute('aria-label', '作答選項')
  for (const [letter, label] of optionEntries(question)) {
    const answer = element('button', 'answer-option')
    answer.type = 'button'
    answer.setAttribute('aria-pressed', String(session.answers[index] === letter))
    answer.append(element('span', 'answer-letter', letter), element('span', '', label))
    answer.addEventListener('click', () => {
      session.answers[index] = letter
      for (const item of answers.children) item.setAttribute('aria-pressed', String(item === answer))
      updatePaletteItem(palette.children[index], index)
      updateProgress()
    })
    answers.append(answer)
  }
  const nav = element('div', 'actions exam-actions step-actions')
  const back = button('上一題', () => showQuestion(index - 1, true))
  back.disabled = index === 0
  const next = index === session.questions.length - 1
    ? button('確認交卷', confirmSubmit, true)
    : button('下一題', () => showQuestion(index + 1, true), true)
  nav.append(back, next)
  get('question-panel').replaceChildren(top, title, answers, nav)
  if (focus) heading(title, true)
}

function confirmDialog(title, description, label, action) {
  if (dialog.open) return
  dialog.returnValue = 'cancel'
  dialogAction = action
  get('dialog-title').textContent = title
  get('dialog-message').textContent = description
  get('dialog-confirm').textContent = label
  dialog.showModal()
}

function confirmSubmit() {
  const unanswered = session.answers.filter(answer => answer === null).length
  confirmDialog('確認交卷', unanswered
    ? `還有 ${unanswered} 題未作答。交卷後即可查看成績與解析。`
    : '已完成全部題目。交卷後即可查看成績與解析。', '交卷', () => finish(false))
}

function confirmLeave() {
  confirmDialog('離開測驗', '離開後，本次尚未交卷的作答將不會儲存。', '離開測驗', () => {
    clearInterval(timer)
    session = null
    renderHome('papers')
  })
}

function finish(auto) {
  if (!session) return
  const created = Date.now()
  const remaining = session.paused ? session.remaining : Math.max(0, session.deadline - created)
  clearInterval(timer)
  if (dialog.open) dialog.close()
  const items = session.questions.map((question, index) => ({
    key: question.key, choice: session.answers[index], flagged: session.flagged.has(index)
  }))
  const correct = items.filter(item => item.choice === questionIndex.get(item.key).answer).length
  const unanswered = items.filter(item => item.choice === null).length
  const record = {
    id: typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${created}-${Math.random()}`,
    created, date: new Date(created).toLocaleString('zh-TW', { hour12: false }),
    title: session.title, mode: session.mode.id, correct, unanswered, auto: auto || remaining === 0,
    total: items.length, score: score(subject, session.mode, correct, items.length),
    seconds: Math.floor((session.duration - remaining) / 1000),
    items
  }
  session = null
  saveAttempt(record)
  openResult(record)
}

function legacyRecord(record) {
  const details = record.detailedResults || record.reviewDetails || []
  return {
    title: record.examTitle || record.title || '模擬測驗',
    date: record.dateStr || '',
    correct: record.correctCount ?? 0,
    unanswered: record.unansweredCount ?? record.skippedCount ?? 0,
    total: record.totalQuestions ?? record.totalQ ?? details.length,
    score: record.score ?? 0,
    seconds: record.timeSpentSeconds || 0,
    items: details.map(item => ({
      question: item.question?.options ? item.question : {
        question: item.questionText || item.question,
        options: item.options,
        answer: item.correctAnswer || item.answer,
        explanation: item.explanation
      },
      choice: (item.userChoice ?? item.userPick ?? item.userAns ?? null) === '未作答' ? null
        : item.userChoice ?? item.userPick ?? item.userAns ?? null,
      flagged: Boolean(item.isFlagged)
    }))
  }
}

function reviewQuestion(item) {
  return item.question || questionIndex.get(item.key)
}

function questionDetails(question, label, item) {
  const entry = element('details', 'review-item')
  entry.append(element('summary', '', label))
  if (item) entry.append(element('p', 'question-text', question.question))
  const options = element('ul', 'review-options')
  for (const [letter, text] of optionEntries(question)) options.append(element('li', '', `${letter}. ${text}`))
  const selected = item ? `你的答案：${item.choice || '未作答'}　` : ''
  entry.append(options, element('p', 'review-answer', `${selected}正確答案：${question.answer}`))
  if (question.explanation) entry.append(element('p', 'muted', question.explanation))
  return entry
}

function openResult(record) {
  currentReview = { record, filter: 'all', page: 0 }
  const panel = element('section', 'exam-panel result-panel')
  const title = element('h2', '', '測驗結果')
  const total = element('div', 'score-grid')
  const statistics = [
    [`${record.score} 分`, record.score >= 70 ? '達到 70 分及格標準' : '及格標準 70 分'],
    [`${record.correct}／${record.total}`, '答對題數'],
    [String(record.total - record.correct - record.unanswered), '答錯題數'],
    [String(record.unanswered), '未作答題數'],
    [clockText(record.seconds), '作答時間']
  ]
  for (const [value, name] of statistics) {
    const cell = element('div')
    cell.append(element('strong', '', value), element('span', 'muted', name))
    total.append(cell)
  }
  const actions = element('div', 'actions exam-actions')
  actions.append(button('返回測驗選單', () => renderHome('papers'), true),
    link('LINE 考題提問', lineUrl, true))
  panel.append(title, element('p', 'muted', record.title), total)
  if (record.auto) panel.append(element('p', 'notice', '測驗時間已到，系統已自動交卷。'))
  panel.append(actions)
  const review = element('section', 'exam-panel review-panel')
  review.id = 'review-panel'
  showView(title, panel, review)
  renderReview()
}

function renderReview(focusFilter = false) {
  const { record, page, filter } = currentReview
  const panel = get('review-panel')
  const title = element('h3', '', '作答檢討')
  const filters = element('div', 'actions exam-actions')
  for (const [key, label] of [['all', '全部題目'], ['wrong', '錯題與未作答'], ['flagged', '已標記']]) {
    const control = button(label, () => {
      Object.assign(currentReview, { filter: key, page: 0 })
      renderReview(true)
    })
    control.id = `review-${key}`
    control.setAttribute('aria-pressed', String(filter === key))
    filters.append(control)
  }
  const items = record.items.map((entry, index) => ({ ...entry, index, question: reviewQuestion(entry) }))
    .filter(item => item.question && (filter === 'all' || (filter === 'flagged'
      ? item.flagged : item.choice !== item.question.answer)))
  const list = element('div', 'review-list')
  for (const item of items.slice(page * resultPageSize, (page + 1) * resultPageSize)) {
    const { question } = item
    const status = item.choice === question.answer ? '答對' : item.choice ? '答錯' : '未作答'
    list.append(questionDetails(question, `第 ${item.index + 1} 題・${status}`, item))
  }
  panel.replaceChildren(title, filters)
  if (!items.length) panel.append(element('p', 'muted', '這個篩選條件下沒有題目。'))
  else panel.append(list)
  const pages = Math.ceil(items.length / resultPageSize)
  if (pages > 1) panel.append(pagination(page, pages, next => {
    currentReview.page = next
    renderReview()
    heading(get('review-panel').querySelector('h3'), true)
  }))
  if (focusFilter) get(`review-${filter}`).focus()
}

dialog.addEventListener('close', () => {
  const action = dialogAction
  dialogAction = null
  if (dialog.returnValue === 'confirm') action?.()
})
window.addEventListener('beforeunload', event => {
  if (!session) return
  event.preventDefault()
  event.returnValue = ''
})

document.title = `${config.title}模擬測驗｜豪老師 Hao+`
document.querySelector(`[data-subject="${subject}"]`).setAttribute('aria-current', 'page')
function loadBankScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = src
    script.addEventListener('load', resolve)
    script.addEventListener('error', reject)
    document.head.append(script)
  })
}

Promise.all((config.scripts ?? [config.script]).map(loadBankScript))
  .then(() => {
    banks = normalizeBanks(config.readBanks(), subject)
    questionIndex = new Map(Object.values(banks).flat().map(question => [question.key, question]))
    memory = readMemory()
    const previous = readStorage(`${previousPrefix}_EXAM_HISTORY_V1`, [])
    legacyHistory = Array.isArray(previous) ? previous.map(legacyRecord) : []
    const oldWrong = readStorage(`${previousPrefix}_ERROR_NOTEBOOK_V1`, [])
    legacyWrong = Array.isArray(oldWrong) ? oldWrong.map(id => `all:${id}`) : []
    renderHome('papers', null)
  })
  .catch(error => {
    console.error(error)
    renderLoadError()
  })

function renderLoadError() {
  view.replaceChildren(element('p', 'notice', '題庫載入失敗。請重新整理頁面後再試。'),
    button('重新整理', () => location.reload()))
}

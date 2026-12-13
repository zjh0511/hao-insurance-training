const ExamData = (() => {
  const slice = (bank, start, end) => ({ bank, start, end })
  const draw = (bank, count) => ({ bank, count, random: true })
  const single = (id, title, minutes, source) => ({ id, title, minutes, sources: [source] })
  const atsModes = (bank, size, minutes) => {
    const papers = ['A', 'B', 'C'].map((letter, index) => {
      // The original practice C paper starts at offset 101.
      const offset = bank === 'practice' && letter === 'C' ? 101 : index * size
      return single(`${bank}_${letter}`, `${letter} 卷`, minutes, slice(bank, offset, offset + size))
    })
    return [single(`${bank}_rand`, '隨機模擬測驗', minutes, draw(bank, size)), ...papers]
  }

  const common116StartsAt = Date.parse('2027-01-01T00:00:00+08:00')
  const common113 = {
    id: 'common_rand',
    title: '113 年版模擬測驗',
    availability: '適用至 115 年 12 月 31 日',
    minutes: 60,
    sources: [draw('finance', 50), draw('ethics', 50)]
  }
  const common116 = {
    id: 'common_rand_116',
    title: '116 年版模擬測驗',
    availability: '116 年 1 月 1 日起適用',
    minutes: 60,
    sources: [draw('finance116', 50), draw('ethics116', 50)]
  }
  const commonGroup = {
    title: '金融市場常識與職業道德',
    description: '請依應試日期選擇題庫版本。兩個版本皆為金融市場常識、職業道德各 50 題。',
    get modes() {
      return Date.now() < common116StartsAt ? [common113, common116] : [common116, common113]
    }
  }

  const chapters = [
    ['投資型保險概論', [1, 51, 101, 151, 197]],
    ['投資型保險商品種類與特色', [197, 236, 272]],
    ['投資型保險實例解析', [272, 316, 360]],
    ['投資型保險銷售規範與自律', [360, 401, 451, 490]],
    ['投資型保險租稅優惠與相關法規', [490, 512]],
    ['金融市場與金融工具', [512, 551, 588]],
    ['債券評價與投資風險', [588, 621, 658]],
    ['股票評價與分析', [658, 691, 729]],
    ['投資組合理論與績效評估', [729, 756, 785]],
    ['共同基金與衍生性商品', [785, 836, 886, 941, 1001]]
  ].map(([title, bounds], index) => {
    const mode = (start, end, label) => ({
      ...single(`chapter_${start}_${end - 1}`, label, Math.max(30, Math.ceil((end - start) * 1.2)),
        slice('all', start - 1, end - 1)),
      recordTitle: `第 ${index + 1} 章 ${title}・${label}`
    })
    const modes = bounds.slice(0, -1).map((start, i) => mode(start, bounds[i + 1], `${'ABCD'[i]} 卷`))
    return {
      title: `第 ${index + 1} 章　${title}`,
      modes: modes.length === 1 ? [mode(bounds[0], bounds.at(-1), '全章練習')]
        : [...modes, mode(bounds[0], bounds.at(-1), '全章練習')]
    }
  })

  const subjects = {
    ats: {
      title: '人身保險證照',
      description: '練習保險法規、保險實務，以及金融市場常識與職業道德。',
      scripts: ['ats/questions_data.js', 'ats/finance-116.js', 'ats/ethics-116.js'],
      readBanks: () => ({
        law: window.HAO_ATS_BANKS.lawQuestions,
        practice: window.HAO_ATS_BANKS.practiceQuestions,
        finance: window.HAO_ATS_BANKS.financeQuestions,
        ethics: window.HAO_ATS_BANKS.ethicsQuestions,
        finance116: window.HAO_ATS_FINANCE_116,
        ethics116: window.HAO_ATS_ETHICS_116
      }),
      activeBankNames: () => ['law', 'practice', ...commonGroup.modes[0].sources.map(source => source.bank)],
      questionBankLabels: {
        finance: '113 年版｜金融市場常識', ethics: '113 年版｜職業道德',
        finance116: '116 年版｜金融市場常識', ethics116: '116 年版｜職業道德'
      },
      groups: [
        { title: '保險法規', modes: atsModes('law', 100, 80) },
        { title: '保險實務', modes: atsModes('practice', 50, 60) },
        commonGroup
      ],
      files: [
        ['金融市場常識題庫（116 年）', 'ats/題庫/金融市場常識-116.pdf'],
        ['職業道德題庫（116 年）', 'ats/題庫/職業道德-116.pdf'],
        ['金融市場常識題庫（113 年）', 'ats/題庫/金融市場常識-113.pdf'],
        ['職業道德題庫（113 年）', 'ats/題庫/職業道德-113.pdf']
      ],
      questionSource: 'https://webline.sfi.org.tw/T/ethics/download.asp'
    },
    fpt: {
      title: '外幣證照',
      description: '練習以外幣收付之非投資型人身保險商品題庫。',
      script: 'fpt/questions_data.js',
      readBanks: () => ({ all: window.EMBEDDED_QUESTIONS }),
      groups: [
        { title: '模擬測驗', modes: [
          single('random_50', '隨機模擬測驗', 60, draw('all', 50)),
          single('all_200', '全題庫練習', 120, slice('all', 0, 200))
        ] },
        { title: '分卷練習', modes: ['A', 'B', 'C', 'D'].map((letter, index) =>
          single(`paper_${letter}`, `${letter} 卷`, 60, slice('all', index * 50, (index + 1) * 50))) }
      ],
      files: [['外幣證照題庫（200 題）', 'fpt/人身保險業務員資格測驗_外幣收付非投資型保險商品_彙整題庫200題.pdf']]
    },
    inv: {
      title: '投資型證照',
      description: '練習兩科模擬試卷，也可以按章節分卷刷題。',
      script: 'inv/inv_questions.js',
      readBanks: () => ({ all: window.INV_QUESTIONS }),
      groups: [
        { title: '第一科｜投資型保險商品概要與金融體系', modes: [
          single('random_sub1_50', '全真模擬測驗', 60, draw('first', 50)),
          single('random_sub1_100', '加強模擬測驗', 80, draw('first', 100)),
          single('all_sub1', '第一科全題庫', 240, slice('first', 0, 489))
        ] },
        { title: '第二科｜投資學、證券評價與投資組合', modes: [
          single('random_sub2_100', '全真模擬測驗', 100, draw('second', 100)),
          single('random_sub2_50', '快速模擬測驗', 60, draw('second', 50)),
          single('all_sub2', '第二科全題庫', 240, slice('second', 0, 511))
        ] },
        { title: '兩科綜合', modes: [
          { id: 'random_combo_100', title: '兩科綜合模擬', minutes: 100, sources: [draw('first', 50), draw('second', 50)] },
          single('all_1000', '全題庫練習', 300, slice('all', 0, 1000))
        ] }
      ],
      chapters
    }
  }

  function shuffled(items) {
    const copy = [...items]
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const item = copy[i]
      copy[i] = copy[j]
      copy[j] = item
    }
    return copy
  }

  function normalizeBanks(raw, subject) {
    const banks = Object.fromEntries(Object.entries(raw).map(([name, questions]) => [
      name,
      questions.map(question => ({ ...question, key: `${name}:${question.id}` }))
    ]))
    if (subject === 'inv') {
      banks.first = banks.all.filter(question => question.id <= 489)
      banks.second = banks.all.filter(question => question.id >= 490)
    }
    return banks
  }

  function drawQuestions(mode, banks) {
    return mode.sources.flatMap(rule => rule.random
      ? shuffled(banks[rule.bank]).slice(0, rule.count)
      : banks[rule.bank].slice(rule.start, rule.end))
  }

  function score(subject, mode, correct, total) {
    const points = mode.points ?? 100 / total
    const precision = subject === 'inv' ? 10 : 1
    return Math.min(100, Math.round(correct * points * precision) / precision)
  }

  function errorMode(subject, questions, scope) {
    const count = questions.length
    const title = { all: '錯題複習', first: '第一科錯題複習', second: '第二科錯題複習' }[scope]
    return {
      id: `error_${scope}`,
      title,
      errorScope: scope,
      minutes: subject === 'inv' ? Math.max(20, Math.ceil(count * 1.5)) : Math.max(15, Math.ceil(count * 1.2)),
      points: subject === 'fpt' ? Number((100 / count).toFixed(1)) : undefined
    }
  }

  return { subjects, shuffled, normalizeBanks, drawQuestions, score, errorMode }
})()

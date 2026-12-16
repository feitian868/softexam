/**
 * choiceEngine + chapterPractice + scheduler Vitest
 * M2a 至少：choiceEngine 3 条 + chapterPractice 2 条 + scheduler 1 条
 */
import { describe, it, expect, beforeEach } from 'vitest'
import {
  gradeChoice,
  type ChoiceQuestion,
} from '@/engine/choiceEngine'
import {
  getDailyChapterPractice,
  getChapterStage,
  getChapterProgress,
  appendBasicDoneIds,
  getChapterComprehensive,
  recordRealResult,
  markComprehensiveDone,
  resetChapterStage,
  type ChapterProgress,
} from '@/engine/chapterPractice'
import { clearAllCards, getAllCards, reviewCard } from '@/srs/scheduler'
import * as store from '@/storage/localStore'
import {
  loadRealExams,
  getRealExam,
  gradeRealExam,
  saveExamRecord,
  getExamRecords,
} from '@/engine/realExam'
import {
  generateMockExam,
  getMockExam,
  saveMockExam,
  listMockExams,
  gradeMockExam,
  getAvailableCounts,
} from '@/engine/mockExam'

// 清理 chapter_progress，避免测试间互相污染
beforeEach(() => {
  store.set('chapter_progress', {})
  clearAllCards()
})

// ---------- choiceEngine ----------

function mkQ(overrides: Partial<ChoiceQuestion> = {}): ChoiceQuestion {
  return {
    question_id: 'ch01-001',
    chapter_id: 'ch01',
    section_id: 'ch01-s1',
    type: 'single',
    source: 'chapter',
    difficulty: 1,
    stem: '测试题干',
    options: ['A. 选项A', 'B. 选项B', 'C. 选项C', 'D. 选项D'],
    answer: 'B',
    explanation: '解析：正确答案为 B',
    knowledge_point: '测试知识点',
    ...overrides,
  }
}

describe('choiceEngine · 判分规则', () => {
  it('单选取对 → correct=true', () => {
    const q = mkQ({ answer: 'C' })
    const res = gradeChoice(q, 'C')
    expect(res.correct).toBe(true)
    expect(res.expected).toBe('C')
    expect(res.explanation).toContain('解析')
  })

  it('单选取错 → correct=false', () => {
    const q = mkQ({ answer: 'B' })
    const res = gradeChoice(q, 'A')
    expect(res.correct).toBe(false)
    expect(res.expected).toBe('B')
  })

  it('多选字母集合比对：顺序无关', () => {
    const q = mkQ({ type: 'multiple', answer: 'ABD' })
    expect(gradeChoice(q, 'ABD').correct).toBe(true)
    expect(gradeChoice(q, 'BDA').correct).toBe(true)
    expect(gradeChoice(q, 'AB').correct).toBe(false)   // 漏选
    expect(gradeChoice(q, 'ABDE').correct).toBe(false) // 多选
  })

  it('空答案判错', () => {
    const q = mkQ({ answer: 'A' })
    expect(gradeChoice(q, '').correct).toBe(false)
  })

  it('归一化：去空格和大小写', () => {
    const q = mkQ({ answer: 'B' })
    expect(gradeChoice(q, '  b  ').correct).toBe(true)
  })
})

// ---------- chapterPractice ----------

describe('chapterPractice · 取题 & 阶段判定（M2a）', () => {
  it('getDailyChapterPractice：basic 至少返回 1 题，real 上限 3', () => {
    const { basic, real } = getDailyChapterPractice('ch01')
    expect(basic.length).toBeGreaterThanOrEqual(1)
    expect(basic.length).toBeLessThanOrEqual(5)
    // basic 至少包含一道 difficulty∈{1,2} 的（新引擎会兜底 difficulty=3 来补足上限）
    const hasEasy = basic.some((q) => q.difficulty === 1 || q.difficulty === 2)
    expect(hasEasy).toBe(true)
    expect(real.length).toBeLessThanOrEqual(3)
  })

  it('getChapterComprehensive：ch08 扩种后应能取到 difficulty=3 chapter 题', () => {
    const comp = getChapterComprehensive('ch08')
    expect(comp.length).toBeGreaterThanOrEqual(1)
    // 至少有 difficulty=3 + source=chapter（兜底逻辑可能混入其他题）
    const hasHardChapter = comp.some((q) => q.difficulty === 3 && q.source === 'chapter')
    expect(hasHardChapter).toBe(true)
  })

  it('getChapterStage：初始阶段为 basic', () => {
    expect(getChapterStage('ch08')).toBe('basic')
  })

  it('getChapterStage：basicDoneIds 覆盖 targets.basic 时变成 real（基础完成）', () => {
    // ch08 targets.basic 至少 5，用真实 question_id 前缀
    appendBasicDoneIds('ch08', ['ch08-001', 'ch08-002', 'ch08-003', 'ch08-004', 'ch08-005'])
    expect(getChapterStage('ch08')).toBe('real')
  })

  it('getChapterProgress 返回累计进度', () => {
    appendBasicDoneIds('ch03', ['a', 'b', 'c'])
    const p = getChapterProgress('ch03')
    expect(p.basicDoneIds.length).toBe(3)
    expect(p.lastPracticedAt).toBeTruthy()
  })
})

// ---------- scheduler ----------

describe('scheduler · FSRS 卡片队列', () => {
  it('reviewCard：连续答对不入队列', () => {
    clearAllCards()
    const r1 = reviewCard('ch01-001', 'choice', 2)
    const r2 = reviewCard('ch01-001', 'choice', 2)
    expect(r1).toBeNull()
    expect(r2).toBeNull()
    expect(getAllCards().length).toBe(0)
  })

  it('reviewCard：答错首次入队', () => {
    clearAllCards()
    const r = reviewCard('ch01-002', 'choice', 0)
    expect(r).not.toBeNull()
    expect(r?.lastVerdict).toBe('wrong')
    expect(getAllCards().length).toBe(1)
  })
})

// ---------- chapterPractice M2b：四档 stage & 进度写入 ----------

describe('chapterPractice · M2b 四档阶段判定 & recordRealResult', () => {
  // 为避免 stage 残留污染，每轮都先清理 chapter_progress
  beforeEach(() => {
    store.set('chapter_progress', {})
    clearAllCards()
  })

  // ============ 四档 stage 判定 ============
  it('stage: 空记录 → basic', () => {
    expect(getChapterStage('ch08')).toBe('basic')
  })

  it('stage: basicDoneIds 覆盖 targets.basic 但 real 未答 → real（基础完成）', () => {
    appendBasicDoneIds('ch08', ['ch08-001', 'ch08-002', 'ch08-003', 'ch08-004', 'ch08-005'])
    expect(getChapterStage('ch08')).toBe('real')
  })

  it('stage: basic 完成 + real 部分对 → real（comprehensive 不解锁）', () => {
    appendBasicDoneIds('ch08', ['ch08-001', 'ch08-002', 'ch08-003', 'ch08-004', 'ch08-005'])
    // real 3 题：答错 1 道（用 ch08 real_exam 真实 ids）
    recordRealResult('ch08', ['ch08-004', 'ch08-005', 'ch08-008'], ['ch08-004', 'ch08-005'])
    expect(getChapterStage('ch08')).toBe('real')
  })

  it('stage: basic 完成 + real 全对 → comprehensive', () => {
    appendBasicDoneIds('ch08', ['ch08-001', 'ch08-002', 'ch08-003', 'ch08-004', 'ch08-005'])
    recordRealResult('ch08', ['ch08-004', 'ch08-005', 'ch08-008'], ['ch08-004', 'ch08-005', 'ch08-008'])
    expect(getChapterStage('ch08')).toBe('comprehensive')
  })

  it('stage: comprehensiveDone=true → done', () => {
    appendBasicDoneIds('ch08', ['ch08-001', 'ch08-002', 'ch08-003', 'ch08-004', 'ch08-005'])
    recordRealResult('ch08', ['ch08-004', 'ch08-005', 'ch08-008'], ['ch08-004', 'ch08-005', 'ch08-008'])
    markComprehensiveDone('ch08')
    expect(getChapterStage('ch08')).toBe('done')
  })

  // ============ resetChapterStage ============
  it('resetChapterStage(real): 清空 realDoneIds 和 realCorrectIds', () => {
    recordRealResult('ch08', ['r1', 'r2', 'r3'], ['r1', 'r2', 'r3'])
    resetChapterStage('ch08', 'real')
    const p = getChapterProgress('ch08')
    expect(p.realDoneIds).toEqual([])
    expect(p.realCorrectIds).toEqual([])
  })

  it('resetChapterStage(comprehensive): comprehensiveDone=false', () => {
    markComprehensiveDone('ch08')
    resetChapterStage('ch08', 'comprehensive')
    expect(getChapterProgress('ch08').comprehensiveDone).toBe(false)
  })

  // ============ real 兼容旧数据 ============
  it('旧数据无 realCorrectIds 字段时：getChapterProgress 补为空数组，getChapterStage 不崩溃', () => {
    // 伪造一条旧格式的 chapter_progress
    store.set('chapter_progress', {
      ch03: {
        chapterId: 'ch03',
        basicDoneIds: ['ch03-001', 'ch03-002', 'ch03-003', 'ch03-004', 'ch03-005'],
        realDoneIds: ['ch03-101', 'ch03-102'],
        comprehensiveDone: false,
        lastPracticedAt: '',
        // 注意：没有 realCorrectIds（旧数据）
      } as any,
    })
    const p = getChapterProgress('ch03')
    // realCorrectIds 应该被补为 []，且函数不崩溃
    expect(p.realCorrectIds).toEqual([])
    expect(p.realDoneIds).toEqual(['ch03-101', 'ch03-102'])
    // stage 应该能正常返回 real/comprehensive/basic 之一（不崩溃是核心断言）
    const st = getChapterStage('ch03')
    expect(['basic', 'real', 'comprehensive', 'done']).toContain(st)
  })
})

// ---------- realExam ----------

describe('realExam · 真题加载 / 判分 / 存储', () => {
  beforeEach(() => {
    // 清理 exam_records
    store.set('exam_records', [])
    store.set('chapter_progress', {})
    clearAllCards()
  })

  it('loadRealExams: 返回元数据列表（至少含 2024-05）', () => {
    const exams = loadRealExams()
    expect(exams.length).toBeGreaterThanOrEqual(1)
    const first = exams.find((e) => e.examId === '2024-05')
    expect(first).toBeTruthy()
    expect(first!.sectionSummary.choice).toBe(10)
    expect(first!.sectionSummary.case).toBe(1)
    expect(first!.sectionSummary.essay).toBe(1)
    expect(first!.title).toContain('2024')
  })

  it('getRealExam: 解析 question_ids 引用正确', () => {
    const exam = getRealExam('2024-05')
    expect(exam.sections).toHaveLength(3)
    const choiceSec = exam.sections.find((s) => s.type === 'choice')!
    expect(choiceSec.questions).toHaveLength(10)
    const caseSec = exam.sections.find((s) => s.type === 'case')!
    expect(caseSec.questions).toHaveLength(1)
    const essaySec = exam.sections.find((s) => s.type === 'essay')!
    expect(essaySec.questions).toHaveLength(1)
    // choice 第一题引用应该解析到 data/choice/ 中真实存在
    const firstChoice = (choiceSec.questions as any[])[0]
    expect(firstChoice.question_id).toBeTruthy()
    expect(firstChoice.chapter_id).toMatch(/^ch\d+$/)
  })

  it('getRealExam: choice 题目 question_id 均存在（引用缺失自动跳过不抛错）', () => {
    const exam = getRealExam('2024-05')
    const choiceSec = exam.sections.find((s) => s.type === 'choice')!
    expect(choiceSec.questions.length).toBeGreaterThanOrEqual(10)
    // 所有 question_id 必须是非空字符串
    for (const q of choiceSec.questions as any[]) {
      expect(q.question_id).toBeTruthy()
      expect(typeof q.question_id).toBe('string')
    }
  })

  it('gradeRealExam: 选择判分 + case 作答检查 + essay 提交检查', () => {
    const exam = getRealExam('2024-05')
    const answers: Record<string, string> = {}

    // 全选正确答案
    const choiceSec = exam.sections.find((s) => s.type === 'choice')!
    for (const q of choiceSec.questions as any[]) {
      answers[q.question_id] = q.answer
    }
    // case 写一段长文（>10 字）
    const caseSec = exam.sections.find((s) => s.type === 'case')!
    for (const q of caseSec.questions as any[]) {
      answers[q.question_id] = '项目经理没有走变更控制流程，直接同意了口头变更，这是典型的整体变更控制缺失。项目章程应该在项目启动阶段就制定变更管理流程。'
    }
    // essay 提交
    const essaySec = exam.sections.find((s) => s.type === 'essay')!
    for (const e of essaySec.questions as any[]) {
      answers[`essay:${e.essay_id}`] = '一、摘要……二、项目背景……三、规划范围管理……四、收集需求……五、定义范围……六、创建WBS……七、确认范围……八、控制范围……九、总结与展望……'
    }

    const score = gradeRealExam('2024-05', answers)
    expect(score.choice.total).toBe(10)
    expect(score.choice.correct).toBe(10)
    expect(score.case.answered).toBe(true)
    expect(score.essay.submitted).toBe(true)
    expect(score.essay.wordCount).toBeGreaterThan(20)
  })

  it('gradeRealExam: case/essay 空输入判未作答', () => {
    const answers: Record<string, string> = {}
    // choice 不答全空 → 全错
    const score = gradeRealExam('2024-05', answers)
    expect(score.choice.correct).toBe(0)
    expect(score.case.answered).toBe(false)
    expect(score.essay.submitted).toBe(false)
  })

  it('saveExamRecord + getExamRecords: 按 submittedAt 倒序存储，支持多次作答', () => {
    const record1 = {
      examId: '2024-05',
      mode: 'real' as const,
      startedAt: '2024-05-20T09:00:00Z',
      submittedAt: '2024-05-20T11:00:00Z',
      answers: {},
      score: { choice: { correct: 3, total: 10 }, case: { answered: true }, essay: { submitted: false } },
    }
    const record2 = { ...record1, submittedAt: '2024-05-21T11:00:00Z', score: { ...record1.score, choice: { correct: 8, total: 10 } } }
    saveExamRecord(record1)
    saveExamRecord(record2)
    const all = getExamRecords('2024-05')
    expect(all.length).toBe(2)
    expect(all[0].submittedAt).toBe('2024-05-21T11:00:00Z')
    expect(all[0].score.choice.correct).toBe(8)
    const filterNone = getExamRecords()
    expect(filterNone.length).toBe(2)
  })
})

// ---------- mockExam ----------

describe('mockExam · 模拟卷生成 / 判分 / 存储', () => {
  beforeEach(() => {
    store.set('mock_exams', [])
    store.set('exam_records', [])
    store.set('chapter_progress', {})
    clearAllCards()
  })

  it('generateMockExam: 固定 seed 两次生成结果完全相同', () => {
    const a = generateMockExam(42)
    const b = generateMockExam(42)
    // mockId 时间戳会变，但 sections 内容（题目列表、顺序、选项）应完全一致
    expect(a.sections).toEqual(b.sections)
    const aChoices = a.sections.find((s) => s.type === 'choice')!.questions as any[]
    const bChoices = b.sections.find((s) => s.type === 'choice')!.questions as any[]
    expect(aChoices.map((q) => q.question_id)).toEqual(bChoices.map((q) => q.question_id))
    const aCaseIds = (a.sections.find((s) => s.type === 'case')!.questions as any[]).map((q) => q.question_id)
    const bCaseIds = (b.sections.find((s) => s.type === 'case')!.questions as any[]).map((q) => q.question_id)
    expect(aCaseIds).toEqual(bCaseIds)
    const aEssayIds = (a.sections.find((s) => s.type === 'essay')!.questions as any[]).map((q) => q.essay_id)
    const bEssayIds = (b.sections.find((s) => s.type === 'essay')!.questions as any[]).map((q) => q.essay_id)
    expect(aEssayIds).toEqual(bEssayIds)
  })

  it('generateMockExam: choice / case / essay 题量符合预期', () => {
    const exam = generateMockExam(12345)
    const choices = exam.sections.find((s) => s.type === 'choice')!.questions as any[]
    const cases = exam.sections.find((s) => s.type === 'case')!.questions as any[]
    const essays = exam.sections.find((s) => s.type === 'essay')!.questions as any[]
    // choice: 题库总共 87+，目标 75，实际应该等于 available（因为 87≥75，章节权重分配后可能略小于目标）
    // 至少 24（每章保底 1）且 ≤ 75
    expect(choices.length).toBeGreaterThanOrEqual(24)
    expect(choices.length).toBeLessThanOrEqual(75)
    // case: 总共 5 道，固定取 3 道
    expect(cases.length).toBe(Math.min(3, 5))
    // essay: 至少 5 个 topic，取 2 道
    expect(essays.length).toBe(2)
    // choice 不重复
    const ids = new Set(choices.map((q) => q.question_id))
    expect(ids.size).toBe(choices.length)
  })

  it('gradeMockExam: choice 判分 + case/essay 提交检查', () => {
    const exam = generateMockExam(7)
    const answers: Record<string, string> = {}

    const choiceSec = exam.sections.find((s) => s.type === 'choice')!
    for (const q of choiceSec.questions as any[]) {
      answers[q.question_id] = q.answer
    }
    const caseSec = exam.sections.find((s) => s.type === 'case')!
    for (const q of caseSec.questions as any[]) {
      answers[q.question_id] = '这是一段超过十个字的案例作答文本，用于测试 case answered 逻辑是否正确。'
    }
    const essaySec = exam.sections.find((s) => s.type === 'essay')!
    for (const e of essaySec.questions as any[]) {
      answers[`essay:${e.essay_id}`] = '一、摘要……二、背景……三、规划……四、执行……五、控制……六、总结……七、展望……'
    }

    const score = gradeMockExam(exam, answers)
    expect(score.choice.total).toBe((choiceSec.questions as any[]).length)
    expect(score.choice.correct).toBe(score.choice.total) // 全答正确答案
    expect(score.case.answered).toBe(true)
    expect(score.essay.submitted).toBe(true)
    expect(score.essay.wordCount).toBeGreaterThan(20)

    // 空 answers → 全 0
    const emptyScore = gradeMockExam(exam, {})
    expect(emptyScore.choice.correct).toBe(0)
    expect(emptyScore.case.answered).toBe(false)
    expect(emptyScore.essay.submitted).toBe(false)
  })

  it('listMockExams: 按 createdAt 倒序，含 status 与得分', () => {
    const a = generateMockExam(100)
    const b = generateMockExam(200)
    const list = listMockExams()
    // b 后生成，应该排前面
    expect(list[0].mockId).toBe(b.mockId)
    expect(list[1].mockId).toBe(a.mockId)
    expect(list.length).toBe(2)
    // 默认都是 in-progress
    for (const m of list) expect(m.status).toBe('in-progress')

    // 提交一条 exam_record，状态变 submitted
    const rec = {
      examId: b.mockId,
      mode: 'mock' as const,
      startedAt: '2024-01-01T00:00:00Z',
      submittedAt: '2024-01-01T01:00:00Z',
      answers: {},
      score: { choice: { correct: 5, total: 10 }, case: { answered: true }, essay: { submitted: false } },
    }
    store.set('exam_records', [rec])
    const list2 = listMockExams()
    const found = list2.find((m) => m.mockId === b.mockId)!
    expect(found.status).toBe('submitted')
    expect(found.lastScore).toBeTruthy()
    expect(found.lastScore!.choice.correct).toBe(5)
  })

  it('getAvailableCounts: 返回题库概况', () => {
    const c = getAvailableCounts()
    expect(c.choice).toBeGreaterThan(0)
    expect(c.case).toBe(15)   // 已扩容至 15 道案例题
    expect(c.essay).toBeGreaterThanOrEqual(5)
    expect(c.choiceTarget).toBe(75)
  })

  it('getMockExam + saveMockExam: 读取自己保存的试卷', () => {
    const exam = generateMockExam(999)
    const read = getMockExam(exam.mockId)
    expect(read).not.toBeNull()
    expect(read!.sections).toEqual(exam.sections)

    // 手动修改保存
    exam.sections[0].duration_min = 99
    saveMockExam(exam)
    const read2 = getMockExam(exam.mockId)!
    expect(read2.sections[0].duration_min).toBe(99)
  })
})

/**
 * mockExam —— 模拟考试生成 / 判分 / 存储
 *
 * 严格按 M3b §3.4 生成算法实现：每章保底 1 题 + 权重剩余配额 +
 * 实际可抽题量约束。case 从 data/case/ 随机 3 道，essay 从 config 随机 2 个 topic。
 */
import * as store from '@/storage/localStore'
import { load as yamlLoad } from 'js-yaml'
import type { ChoiceQuestion } from '@/engine/choiceEngine'
import { gradeChoice } from '@/engine/choiceEngine'
import {
  getChapterMeta,
  getChoiceQuestions,
  getAllChoiceQuestions,
  listQuestions,
  type ChapterMeta,
} from '@/dataLoader'
import type { CaseQuestion } from '@/matcher/caseMatcher'

// ---------- Config ----------
import mockConfigRaw from '@data/mock/config.yaml?raw'
const MOCK_CONFIG = yamlLoad(mockConfigRaw) as {
  choice_target_count: number
  essay_topics: EssayTopic[]
}

export interface EssayTopic {
  topic_id: string
  chapter_id: string
  title: string
  requirement: string
  reference: {
    framework: string
    key_points: string[]
  }
}

// ---------- Types ----------
export interface EssayQuestion {
  essay_id: string              // == topic_id 以便结果页统一 key
  chapter_id: string
  title: string
  requirement: string
  reference: EssayTopic['reference']
}

export interface MockExamSection {
  type: 'choice' | 'case' | 'essay'
  duration_min: number
  questions: ChoiceQuestion[] | CaseQuestion[] | EssayQuestion[]
}

export interface MockExam {
  mockId: string
  createdAt: string
  seed: number
  sections: MockExamSection[]
}

export interface MockExamMeta {
  mockId: string
  createdAt: string
  choiceCount: number
  caseCount: number
  essayCount: number
  status: 'in-progress' | 'submitted'
  lastScore?: { choice: { correct: number; total: number } }
}

export interface ExamScore {
  choice: { correct: number; total: number }
  case: { answered: boolean; selfReportedScore?: number }
  essay: { submitted: boolean; wordCount?: number }
}

// ---------- PRNG: mulberry32 ----------
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shortHash(input: number): string {
  const s = mulberry32(input)
  let out = ''
  for (let i = 0; i < 4; i++) out += '0123456789abcdef'.charAt(Math.floor(s() * 16))
  return out
}

function formatTimestamp(d: Date): string {
  const pad = (n: number) => n.toString().padStart(2, '0')
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`
}

/** Fisher–Yates shuffle（使用给定 RNG） */
function shuffle<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** 按给定 RNG 从数组中随机取 n 个 */
function sample<T>(arr: T[], n: number, rng: () => number): T[] {
  if (n >= arr.length) return shuffle(arr, rng)
  return shuffle(arr, rng).slice(0, n)
}

// ---------- 生成算法 ----------

function buildChoiceSections(rng: () => number): ChoiceQuestion[] {
  const chapters: ChapterMeta[] = getChapterMeta()
  const target = MOCK_CONFIG.choice_target_count
  const N = chapters.length

  // 每章保底 1 题（共 N 题）
  const remaining = Math.max(0, target - N)
  const totalWeight = chapters.reduce((w, c) => w + c.weight, 0) || 1

  // 初始配额：每章 1
  const quotas: number[] = chapters.map(() => 1)

  // 按权重分配剩余
  const fracs: number[] = chapters.map((c) => (c.weight / totalWeight) * remaining)
  const floors: number[] = fracs.map(Math.floor)
  let extra = remaining - floors.reduce((a, b) => a + b, 0)
  // 取小数部分最大的 extra 章各 +1
  const order = fracs
    .map((f, i) => ({ i, frac: f - Math.floor(f) }))
    .sort((a, b) => b.frac - a.frac)
  for (let i = 0; i < order.length && extra > 0; i++) {
    quotas[order[i].i] += floors[order[i].i] + (i < extra ? 1 : 0)
  }
  // 如果 extra 超过章节数（极端），全部 floor 都加上
  // 上面循环已处理，因为 extra ≤ N（小数部分总和 ≤ N）

  // 逐章取题
  const picked: ChoiceQuestion[] = []
  const usedIds = new Set<string>()
  for (let i = 0; i < chapters.length; i++) {
    const ch = chapters[i]
    const pool = getChoiceQuestions(ch.id).filter(
      (q) => q.source === 'chapter' || q.source === 'real_exam' || q.source === 'mock'
    )
    // 先排除已用
    const avail = pool.filter((q) => !usedIds.has(q.question_id))
    const take = Math.min(quotas[i], avail.length)
    const chosen = sample(avail, take, rng)
    for (const q of chosen) {
      picked.push(q)
      usedIds.add(q.question_id)
    }
  }
  return picked
}

// ---------- Public API ----------

export function generateMockExam(seed?: number): MockExam {
  const theSeed = seed ?? Date.now()
  const rng = mulberry32(theSeed)
  const now = new Date()

  // choice
  const choiceQuestions = buildChoiceSections(rng)

  // case: 从 data/case/ 现有 5 道随机取 3 道
  const casePool = listQuestions()
  const caseQuestions = sample(casePool, Math.min(3, casePool.length), rng)

  // essay: 从 essay_topics 随机取 2 个不同
  const topics = MOCK_CONFIG.essay_topics
  const pickedTopics = sample(topics, Math.min(2, topics.length), rng)
  const essayQuestions: EssayQuestion[] = pickedTopics.map((t) => ({
    essay_id: t.topic_id,
    chapter_id: t.chapter_id,
    title: t.title,
    requirement: t.requirement,
    reference: t.reference,
  }))

  const mockId = `mock-${formatTimestamp(now)}-${shortHash(theSeed + now.getTime())}`

  const exam: MockExam = {
    mockId,
    createdAt: now.toISOString(),
    seed: theSeed,
    sections: [
      { type: 'choice', duration_min: 150, questions: choiceQuestions },
      { type: 'case', duration_min: 90, questions: caseQuestions },
      { type: 'essay', duration_min: 120, questions: essayQuestions },
    ],
  }

  saveMockExam(exam)
  return exam
}

export function saveMockExam(exam: MockExam): void {
  const all = store.get<MockExam[]>('mock_exams', [])
  const idx = all.findIndex((e) => e.mockId === exam.mockId)
  if (idx >= 0) all[idx] = exam
  else all.unshift(exam)
  store.set('mock_exams', all)
}

export function getMockExam(mockId: string): MockExam | null {
  const all = store.get<MockExam[]>('mock_exams', [])
  return all.find((e) => e.mockId === mockId) ?? null
}

export function listMockExams(): MockExamMeta[] {
  const exams = store.get<MockExam[]>('mock_exams', [])
  const records = store.get<Array<{
    examId: string
    mode: 'real' | 'mock'
    startedAt: string
    submittedAt: string
    answers: Record<string, string>
    score: ExamScore
  }>>('exam_records', [])

  return exams
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((e) => {
      const choiceSec = e.sections.find((s) => s.type === 'choice')!
      const caseSec = e.sections.find((s) => s.type === 'case')!
      const essaySec = e.sections.find((s) => s.type === 'essay')!
      const choiceCount = (choiceSec.questions as ChoiceQuestion[]).length
      const caseCount = (caseSec.questions as CaseQuestion[]).length
      const essayCount = (essaySec.questions as EssayQuestion[]).length

      const rec = records
        .filter((r) => r.examId === e.mockId)
        .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0]

      return {
        mockId: e.mockId,
        createdAt: e.createdAt,
        choiceCount,
        caseCount,
        essayCount,
        status: rec ? 'submitted' : 'in-progress',
        lastScore: rec?.score?.choice
          ? { choice: rec.score.choice }
          : undefined,
      }
    })
}

/** 判分：choice 走 gradeChoice；case/essay 只检查是否作答 */
export function gradeMockExam(
  mockExam: MockExam,
  answers: Record<string, string>
): ExamScore {
  const choiceSec = mockExam.sections.find((s) => s.type === 'choice')!
  const caseSec = mockExam.sections.find((s) => s.type === 'case')!
  const essaySec = mockExam.sections.find((s) => s.type === 'essay')!

  const choices = choiceSec.questions as ChoiceQuestion[]
  let correct = 0
  for (const q of choices) {
    const ua = answers[q.question_id] ?? ''
    if (gradeChoice(q, ua).correct) correct++
  }

  const cases = caseSec.questions as CaseQuestion[]
  const caseAnswered = cases.some((q) => (answers[q.question_id] ?? '').length > 10)

  const essays = essaySec.questions as EssayQuestion[]
  let essaySubmitted = false
  let wordCount = 0
  for (const e of essays) {
    const key = `essay:${e.essay_id}`
    const text = answers[key] ?? ''
    if (text.length > 20) {
      essaySubmitted = true
      wordCount = Math.max(wordCount, text.length)
    }
  }

  return {
    choice: { correct, total: choices.length },
    case: { answered: caseAnswered },
    essay: { submitted: essaySubmitted, wordCount },
  }
}

// ---------- 辅助：题库概况（供 UI 展示） ----------
export function getAvailableCounts(): {
  choice: number
  case: number
  essay: number
  choiceTarget: number
} {
  return {
    choice: getAllChoiceQuestions().length,
    case: listQuestions().length,
    essay: MOCK_CONFIG.essay_topics.length,
    choiceTarget: MOCK_CONFIG.choice_target_count,
  }
}

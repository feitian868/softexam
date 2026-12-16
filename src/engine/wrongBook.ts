/**
 * wrongBook —— 错题本引擎
 *
 * 存储：localStore 统一管理，key = 'wrong_book'
 * 去重规则：
 *   - 同 id 再次答错 → wrong_count += 1，更新 user_answer / last_wrong_at / status='unmastered'
 *   - 已 mastered 再次答错 → 回退 unmastered，wrong_count += 1
 *   - wrong_count 只增不减
 */
import * as store from '@/storage/localStore'
import type { ChoiceQuestion } from '@/engine/choiceEngine'
import { gradeChoice } from '@/engine/choiceEngine'
import { getRealExam } from '@/engine/realExam'
import { getMockExam } from '@/engine/mockExam'

// ---------- Types ----------

export type WrongModule = 'choice' | 'case'
export type WrongSourceType =
  | 'chapter_practice'
  | 'real_exam'
  | 'mock_exam'
  | 'case_practice'
  | 'review'
export type WrongStatus = 'unmastered' | 'mastered'

export interface WrongItem {
  id: string
  module: WrongModule
  question_id: string
  point_id?: string
  chapter_id: string
  source_type: WrongSourceType
  source_id: string
  stem_snapshot: string
  question_snapshot: any
  user_answer: string
  correct_answer: string
  explanation: string
  wrong_count: number
  first_wrong_at: string
  last_wrong_at: string
  status: WrongStatus
  review_count: number
  last_reviewed_at: string
}

const STORAGE_KEY = 'wrong_book'

function nowISO(): string {
  return new Date().toISOString()
}

function truncateStem(stem: string): string {
  const s = (stem ?? '').replace(/\s+/g, ' ').trim()
  if (s.length <= 200) return s
  return s.slice(0, 200) + '…'
}

function makeId(module: WrongModule, question_id: string, point_id?: string): string {
  if (module === 'case' && point_id) return `case:${question_id}:${point_id}`
  return `choice:${question_id}`
}

// ---------- 基础 CRUD ----------

export function getWrongItems(filter?: {
  module?: WrongModule | 'all'
  chapter_id?: string | 'all'
  source_type?: WrongSourceType | 'all'
  status?: WrongStatus | 'all'
}): WrongItem[] {
  const all = store.get<WrongItem[]>(STORAGE_KEY, [])
  let arr = all.filter((it) => it.status !== ('removed' as any))

  if (filter?.module && filter.module !== 'all') {
    arr = arr.filter((it) => it.module === filter.module)
  }
  if (filter?.chapter_id && filter.chapter_id !== 'all') {
    arr = arr.filter((it) => it.chapter_id === filter.chapter_id)
  }
  if (filter?.source_type && filter.source_type !== 'all') {
    arr = arr.filter((it) => it.source_type === filter.source_type)
  }
  if (filter?.status && filter.status !== 'all') {
    arr = arr.filter((it) => it.status === filter.status)
  }

  return arr.sort(
    (a, b) => new Date(b.last_wrong_at).getTime() - new Date(a.last_wrong_at).getTime()
  )
}

/** 原始写入（去重合并）。内部函数，外部用 addWrongItem / markMastered 等 */
function writeAll(items: WrongItem[]): void {
  store.set(STORAGE_KEY, items)
}

/** 内部：根据 id 更新（或创建）一个条目 */
function upsert(input: Omit<WrongItem,
  'wrong_count' | 'first_wrong_at' | 'last_wrong_at' | 'status' | 'review_count' | 'last_reviewed_at'
> & Partial<WrongItem> & { wrong_count_inc?: number }): WrongItem {
  const all = store.get<WrongItem[]>(STORAGE_KEY, [])
  const idx = all.findIndex((it) => it.id === input.id)
  const now = nowISO()

  if (idx >= 0) {
    const exist = all[idx]
    const updated: WrongItem = {
      ...exist,
      ...input,
      wrong_count: (exist.wrong_count || 0) + (input.wrong_count_inc ?? 1),
      status: 'unmastered',            // 再错必回退
      last_wrong_at: now,
    }
    all[idx] = updated
    writeAll(all)
    return updated
  } else {
    const created: WrongItem = {
      id: input.id,
      module: input.module,
      question_id: input.question_id,
      point_id: input.point_id,
      chapter_id: input.chapter_id,
      source_type: input.source_type,
      source_id: input.source_id,
      stem_snapshot: input.stem_snapshot,
      question_snapshot: input.question_snapshot,
      user_answer: input.user_answer,
      correct_answer: input.correct_answer,
      explanation: input.explanation,
      wrong_count: input.wrong_count_inc ?? 1,
      first_wrong_at: now,
      last_wrong_at: now,
      status: 'unmastered',
      review_count: 0,
      last_reviewed_at: '',
    }
    all.unshift(created)
    writeAll(all)
    return created
  }
}

export function addWrongItem(input: {
  module: WrongModule
  question_id: string
  point_id?: string
  chapter_id: string
  source_type: WrongSourceType
  source_id: string
  stem_snapshot: string
  question_snapshot: any
  user_answer: string
  correct_answer: string
  explanation: string
}): WrongItem {
  const id = makeId(input.module, input.question_id, input.point_id)
  return upsert({
    ...input,
    id,
    stem_snapshot: truncateStem(input.stem_snapshot),
  })
}

export function markMastered(id: string): void {
  const all = store.get<WrongItem[]>(STORAGE_KEY, [])
  const item = all.find((it) => it.id === id)
  if (item) {
    item.status = 'mastered'
    item.last_reviewed_at = nowISO()
    item.review_count += 1
    writeAll(all)
  }
}

export function markUnmastered(id: string): void {
  const all = store.get<WrongItem[]>(STORAGE_KEY, [])
  const item = all.find((it) => it.id === id)
  if (item) {
    item.status = 'unmastered'
    writeAll(all)
  }
}

export function removeWrongItem(id: string): void {
  const all = store.get<WrongItem[]>(STORAGE_KEY, [])
  const filtered = all.filter((it) => it.id !== id)
  writeAll(filtered)
}

/** 重做一次（正确 / 错误都会调）。wrongBook 引擎内部使用 */
export function recordReviewAttempt(id: string, correct: boolean): void {
  const all = store.get<WrongItem[]>(STORAGE_KEY, [])
  const item = all.find((it) => it.id === id)
  if (item) {
    item.review_count += 1
    item.last_reviewed_at = nowISO()
    if (correct) {
      // 答对不自动标记 mastered，由用户手动操作
      // 仅更新 reviewed 时间
    } else {
      item.wrong_count += 1
      item.status = 'unmastered'
      item.last_wrong_at = nowISO()
    }
    writeAll(all)
  }
}

// ---------- 统计 ----------

export function getWrongStats(): {
  total: number
  unmastered: number
  mastered: number
  byModule: { choice: number; case: number }
  byChapter: Record<string, number>          // chapterId -> 未掌握错题数
  bySource: Record<string, number>           // source_type -> 数量
} {
  const all = store.get<WrongItem[]>(STORAGE_KEY, [])
  const alive = all.filter((it) => it.status !== ('removed' as any))

  let unmastered = 0
  let mastered = 0
  const byModule = { choice: 0, case: 0 }
  const byChapter: Record<string, number> = {}
  const bySource: Record<string, number> = {}

  for (const it of alive) {
    if (it.status === 'mastered') mastered++
    else unmastered++
    byModule[it.module] = (byModule[it.module] || 0) + 1
    if (it.status !== 'mastered') {
      byChapter[it.chapter_id] = (byChapter[it.chapter_id] || 0) + 1
    }
    bySource[it.source_type] = (bySource[it.source_type] || 0) + 1
  }

  return {
    total: alive.length,
    unmastered,
    mastered,
    byModule,
    byChapter,
    bySource,
  }
}

// ---------- 批量：从真题 / 模拟考卷中筛选错题 ----------

/**
 * 交卷后调用：根据 exam 的题目列表 + 用户答案，找出选择题答错的题，批量入库。
 * mock 模式下，如果 mock 快照丢失则跳过。
 */
export function recordChoiceWrongFromExam(params: {
  examId: string
  mode: 'real' | 'mock'
  answers: Record<string, string>
}): number {
  const { examId, mode, answers } = params
  let choiceQuestions: ChoiceQuestion[] = []

  if (mode === 'real') {
    try {
      const exam = getRealExam(examId)
      choiceQuestions = exam.sections
        .find((s) => s.type === 'choice')
        ?.questions as ChoiceQuestion[]
        ?? []
    } catch {
      return 0
    }
  } else {
    const mock = getMockExam(examId)
    if (!mock) return 0
    choiceQuestions = mock.sections
      .find((s) => s.type === 'choice')
      ?.questions as ChoiceQuestion[]
      ?? []
  }

  let added = 0
  for (const q of choiceQuestions) {
    const ua = answers[q.question_id] ?? ''
    const result = gradeChoice(q, ua)
    if (!result.correct) {
      addWrongItem({
        module: 'choice',
        question_id: q.question_id,
        chapter_id: q.chapter_id ?? 'unknown',
        source_type: mode === 'real' ? 'real_exam' : 'mock_exam',
        source_id: examId,
        stem_snapshot: q.stem,
        question_snapshot: q,
        user_answer: ua,
        correct_answer: q.answer,
        explanation: q.explanation,
      })
      added++
    }
  }
  return added
}

// ---------- FSRS 迁移（向后兼容） ----------

/**
 * 若 wrong_book 为空但 fsrs_cards 非空，尝试从 fsrs_cards 反查题目生成初始错题记录。
 * 反查失败则跳过并 console.warn。返回迁移条数。
 *
 * fsrs_cards 结构：{ cardId, questionId, mode, lastReviewRating, ... }
 */
export function migrateFromFsrsIfNeeded(): number {
  const existing = store.get<WrongItem[]>(STORAGE_KEY, [])
  if (existing.length > 0) return 0

  let cards: any[] = []
  try {
    cards = store.get<any[]>('fsrs_cards', [])
  } catch {
    return 0
  }
  if (!cards || cards.length === 0) return 0

  let migrated = 0
  for (const card of cards) {
    try {
      const qid = card.questionId ?? card.question_id
      if (!qid) continue
      // 反查：优先从 choice 题库
      // 为避免循环依赖，这里用 import.meta.glob 动态查 data/choice/*.yaml 的方式太重。
      // 简单策略：card 已含 question_snapshot 字段（从 reviewLoader 存入）则直接用
      const snap = card.question_snapshot
      if (!snap) continue

      // 已在错题本？
      const id = makeId('choice', qid)
      const dup = existing.find((it) => it.id === id)
      if (dup) continue

      addWrongItem({
        module: 'choice',
        question_id: qid,
        chapter_id: snap.chapter_id ?? 'unknown',
        source_type: 'review',
        source_id: qid,
        stem_snapshot: snap.stem ?? '',
        question_snapshot: snap,
        user_answer: snap.last_user_answer ?? '',
        correct_answer: snap.answer ?? '',
        explanation: snap.explanation ?? '',
      })
      migrated++
    } catch (e) {
      console.warn('[wrongBook] fsrs 单条迁移跳过', e)
    }
  }
  return migrated
}

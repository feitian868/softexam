/**
 * chapterPractice —— 章节练习取题 + 阶段判定
 * M2a: basic 部分 + 两档 stage（保留，扩展）
 * M2b: real 阶段取题、comprehensive 阶段取题、四档 stage 判定、进度写入函数
 *
 * 第 10 轮重构：动态目标 + 兜底抽题，不再写死 5/3/5。
 *   - basic: 优先 difficulty∈{1,2} 且 source∈{chapter, real_exam}，不足时用 3 档 / real_exam / 其他题补足，上限 5。
 *   - real: 优先 source='real_exam'，不足时用该章其他题补，上限 3。
 *   - comprehensive: 优先 source='chapter' && difficulty=3，不足时用该章其他题补，上限 5。
 *   - 三阶段数组长度即该章实际目标（getStageTargets 返回）。
 */
import type { ChoiceQuestion } from './choiceEngine'
import * as store from '@/storage/localStore'
import { getChoiceQuestions, getChapterMeta } from '@/dataLoader'

// ---------- 类型 ----------

export type ChapterStage = 'basic' | 'real' | 'comprehensive' | 'done'

export interface ChapterProgress {
  chapterId: string
  basicDoneIds: string[]
  realDoneIds: string[]
  realCorrectIds?: string[]
  comprehensiveDone: boolean
  lastPracticedAt: string
}

export interface StageTargets {
  basic: number
  real: number
  comprehensive: number
}

export interface StageQuestions {
  basic: ChoiceQuestion[]
  real: ChoiceQuestion[]
  comprehensive: ChoiceQuestion[]
}

export interface DailyChapterPractice {
  basic: ChoiceQuestion[]
  real: ChoiceQuestion[]
}

const PROGRESS_KEY = 'chapter_progress'
const BASIC_MAX = 5
const REAL_MAX = 3
const COMPH_MAX = 5

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function dedupeByQuestionId(qs: ChoiceQuestion[]): ChoiceQuestion[] {
  const seen = new Set<string>()
  return qs.filter((q) => {
    if (seen.has(q.question_id)) return false
    seen.add(q.question_id)
    return true
  })
}

// ---------- 取题（含兜底） ----------

export function getChapterStages(chapterId: string): StageQuestions {
  const all = getChoiceQuestions(chapterId)

  // basic: 优先 difficulty∈{1,2} 且 source∈{chapter, real_exam}
  let basic = all.filter(
    (q) => (q.source === 'chapter' || q.source === 'real_exam') && (q.difficulty === 1 || q.difficulty === 2),
  )
  // 兜底 1: difficulty=3 chapter
  if (basic.length < BASIC_MAX) {
    const remain = all.filter(
      (q) => q.difficulty === 3 && q.source === 'chapter' && !basic.includes(q),
    )
    basic = [...basic, ...remain]
  }
  // 兜底 2: real_exam 所有
  if (basic.length < BASIC_MAX) {
    const remain = all.filter((q) => q.source === 'real_exam' && !basic.includes(q))
    basic = [...basic, ...remain]
  }
  // 兜底 3: 该章其余所有题（包括其他 source / difficulty）
  if (basic.length < BASIC_MAX) {
    const remain = all.filter((q) => !basic.includes(q))
    basic = [...basic, ...remain]
  }
  basic = dedupeByQuestionId(basic).slice(0, BASIC_MAX)

  // real: 优先 source='real_exam'
  let real = all.filter((q) => q.source === 'real_exam')
  // 兜底: 该章其余题
  if (real.length < REAL_MAX) {
    const remain = all.filter((q) => !real.includes(q))
    real = [...real, ...remain]
  }
  real = dedupeByQuestionId(real).slice(0, REAL_MAX)

  // comprehensive: 优先 source='chapter' && difficulty=3
  let comprehensive = all.filter((q) => q.source === 'chapter' && q.difficulty === 3)
  // 兜底: 该章其余题
  if (comprehensive.length < COMPH_MAX) {
    const remain = all.filter((q) => !comprehensive.includes(q))
    comprehensive = [...comprehensive, ...remain]
  }
  comprehensive = dedupeByQuestionId(comprehensive).slice(0, COMPH_MAX)

  return { basic, real, comprehensive }
}

/** 动态目标：每章三阶段实际取题数组长度 */
export function getStageTargets(chapterId: string): StageTargets {
  const stages = getChapterStages(chapterId)
  return {
    basic: stages.basic.length,
    real: stages.real.length,
    comprehensive: stages.comprehensive.length,
  }
}

/** DailyChapterPractice —— 保留原接口，内部走动态取题 */
export function getDailyChapterPractice(chapterId: string): DailyChapterPractice {
  const stages = getChapterStages(chapterId)
  return { basic: stages.basic, real: stages.real }
}

/** Comprehensive —— 保留原接口 */
export function getChapterComprehensive(chapterId: string): ChoiceQuestion[] {
  return getChapterStages(chapterId).comprehensive
}

// ---------- 进度读写 ----------

export function getChapterProgress(chapterId: string): ChapterProgress {
  const all = store.get<Record<string, ChapterProgress>>(PROGRESS_KEY, {})
  const raw = all[chapterId]
  if (!raw) {
    return {
      chapterId,
      basicDoneIds: [],
      realDoneIds: [],
      realCorrectIds: [],
      comprehensiveDone: false,
      lastPracticedAt: '',
    }
  }
  // 向后兼容
  return {
    ...raw,
    basicDoneIds: raw.basicDoneIds ?? [],
    realDoneIds: raw.realDoneIds ?? [],
    realCorrectIds: raw.realCorrectIds ?? [],
  }
}

export function saveChapterProgress(progress: ChapterProgress): void {
  const all = store.get<Record<string, ChapterProgress>>(PROGRESS_KEY, {})
  all[progress.chapterId] = progress
  store.set(PROGRESS_KEY, all)
}

export function appendBasicDoneIds(chapterId: string, ids: string[]): void {
  const prog = getChapterProgress(chapterId)
  const set = new Set([...prog.basicDoneIds, ...ids])
  prog.basicDoneIds = Array.from(set)
  prog.lastPracticedAt = new Date().toISOString()
  saveChapterProgress(prog)
}

// ---------- 阶段判定（动态阈值） ----------

/**
 * 判定时使用 getStageTargets 动态值。若目标为 0 则视为"该阶段自动完成"。
 */
export function getChapterStage(chapterId: string): ChapterStage {
  const prog = getChapterProgress(chapterId)
  if (prog.comprehensiveDone) return 'done'

  const targets = getStageTargets(chapterId)

  // 旧进度兼容：basicDoneIds 里可能有已不在题库中的 id
  // 改用"有效 id 数量" vs 动态目标
  const stages = getChapterStages(chapterId)
  const basicIdsSet = new Set(stages.basic.map((q) => q.question_id))
  const realIdsSet = new Set(stages.real.map((q) => q.question_id))

  const basicValidCount = prog.basicDoneIds.filter((id) => basicIdsSet.has(id)).length
  const realValidCount = prog.realDoneIds.filter((id) => realIdsSet.has(id)).length

  // basic 目标为 0 视为已完成（不会发生，但兜底）
  const basicTarget = targets.basic
  const basicOk = basicTarget === 0 || basicValidCount >= basicTarget

  const realTarget = targets.real
  const realOk = realTarget === 0 || realValidCount >= realTarget

  // real 全对：realCorrectIds 是 real 阶段答案正确的 id
  // 若 realTarget=0 → 视为全对
  const realCorrectIds = new Set(prog.realCorrectIds ?? [])
  const realCorrectCount = realIdsSet.size > 0
    ? prog.realDoneIds.filter((id) => realIdsSet.has(id) && realCorrectIds.has(id)).length
    : 0
  const realAllCorrect = realTarget === 0 || realCorrectCount >= realValidCount || (realValidCount >= realTarget && realCorrectCount >= realValidCount)

  // comprehensive 目标为 0 → 自动满足
  if (basicOk && realOk && (realTarget === 0 || realValidCount >= realTarget) && realAllCorrect) {
    return 'comprehensive'
  }
  if (basicOk) return 'real'
  return 'basic'
}

/** 进度条（basic 阶段） */
export function getChapterProgressBar(chapterId: string): { done: number; target: number } {
  const prog = getChapterProgress(chapterId)
  const stages = getChapterStages(chapterId)
  const basicIdsSet = new Set(stages.basic.map((q) => q.question_id))
  const validDone = prog.basicDoneIds.filter((id) => basicIdsSet.has(id)).length
  return { done: validDone, target: stages.basic.length }
}

/** 第一个未 done 的章节 */
export function getFirstIncompleteChapterId(): string | null {
  const chapters = getChapterMeta()
  for (const ch of chapters) {
    if (getChapterStage(ch.id) !== 'done') return ch.id
  }
  return null
}

// ---------- 进度写入 ----------

export function recordBasicResult(chapterId: string, questionIds: string[]): void {
  appendBasicDoneIds(chapterId, questionIds)
}

export function recordRealResult(
  chapterId: string,
  questionIds: string[],
  correctIds: string[],
): void {
  const prog = getChapterProgress(chapterId)
  prog.realDoneIds = questionIds
  prog.realCorrectIds = correctIds
  prog.lastPracticedAt = new Date().toISOString()
  saveChapterProgress(prog)
}

export function markComprehensiveDone(chapterId: string): void {
  const prog = getChapterProgress(chapterId)
  prog.comprehensiveDone = true
  prog.lastPracticedAt = new Date().toISOString()
  saveChapterProgress(prog)
}

export function resetChapterStage(
  chapterId: string,
  stage: 'real' | 'comprehensive',
): void {
  const prog = getChapterProgress(chapterId)
  if (stage === 'real') {
    prog.realDoneIds = []
    prog.realCorrectIds = []
  } else if (stage === 'comprehensive') {
    prog.comprehensiveDone = false
  }
  prog.lastPracticedAt = new Date().toISOString()
  saveChapterProgress(prog)
}

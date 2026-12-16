/**
 * 统一加载器：章节树、选择题题库、找茬题、后续真题/模拟题
 * 保持 M1 接口兼容，新功能追加导出。
 */
import { load } from 'js-yaml'
import type { CaseQuestion } from '@/matcher/caseMatcher'
import type { ChoiceQuestion } from '@/engine/choiceEngine'

// ============ M1：找茬题 ============
import q1 from '@data/case/2024-05-case1-q1.yaml?raw'
import q2 from '@data/case/2024-05-case2-q2.yaml?raw'
import q3 from '@data/case/2023-11-case3-q3.yaml?raw'
import q4 from '@data/case/2023-11-case4-q4.yaml?raw'
import q5 from '@data/case/2024-03-case5-q1.yaml?raw'
import q6 from '@data/case/2024-11-case6-q6.yaml?raw'
import q7 from '@data/case/2024-11-case7-q7.yaml?raw'
import q8 from '@data/case/2023-05-case8-q8.yaml?raw'
import q9 from '@data/case/2023-05-case9-q9.yaml?raw'
import q10 from '@data/case/2022-11-case10-q10.yaml?raw'
import q11 from '@data/case/2022-05-case11-q11.yaml?raw'
import q12 from '@data/case/2021-11-case12-q12.yaml?raw'
import q13 from '@data/case/2021-05-case13-q13.yaml?raw'
import q14 from '@data/case/2020-11-case14-q14.yaml?raw'
import q15 from '@data/case/2020-11-case15-q15.yaml?raw'

const rawCaseList: string[] = [q1, q2, q3, q4, q5, q6, q7, q8, q9, q10, q11, q12, q13, q14, q15]
const CASE_QUESTIONS: CaseQuestion[] = rawCaseList.map((raw) => load(raw) as CaseQuestion)

export function listQuestions(): CaseQuestion[] { return CASE_QUESTIONS }
export function getQuestion(id: string): CaseQuestion | undefined {
  return CASE_QUESTIONS.find((q) => q.question_id === id)
}
export function getFirstQuestionId(): string { return CASE_QUESTIONS[0].question_id }

// ============ M2a：章节树 ============
import chaptersRaw from '@data/chapters.json'

export interface ChapterSection {
  id: string
  title: string
  keyPoints: string[]
}
export interface ChapterMeta {
  id: string
  title: string
  type: 'tech' | 'mgmt' | 'other'
  weight: number
  sections: ChapterSection[]
}

const CHAPTERS = (chaptersRaw as { chapters: ChapterMeta[] }).chapters

export function getChapterMeta(): ChapterMeta[] { return CHAPTERS }
export function getChapterById(id: string): ChapterMeta | undefined {
  return CHAPTERS.find((c) => c.id === id)
}

// ============ M2a：选择题题库（24 章，动态加载） ============
const choiceModules = import.meta.glob<{ default: string }>('@data/choice/*.yaml', {
  eager: true,
  query: '?raw',
  import: 'default',
})

const CHOICE_QUESTIONS: ChoiceQuestion[] = []
for (const [path, raw] of Object.entries(choiceModules)) {
  if (typeof raw !== 'string') continue
  const list = load(raw) as ChoiceQuestion[]
  CHOICE_QUESTIONS.push(...list)
}

/** 返回指定章的全部选择题（可能为空数组） */
export function getChoiceQuestions(chapterId: string): ChoiceQuestion[] {
  return CHOICE_QUESTIONS.filter((q) => q.chapter_id === chapterId)
}

/** 返回全部选择题 */
export function getAllChoiceQuestions(): ChoiceQuestion[] {
  return CHOICE_QUESTIONS
}

/** 按 question_id 查选择题 */
export function getChoiceById(questionId: string): ChoiceQuestion | undefined {
  return CHOICE_QUESTIONS.find((q) => q.question_id === questionId)
}

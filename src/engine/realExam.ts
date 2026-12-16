/**
 * realExam —— 真题套题加载、判分、存储
 * v2: 支持内联题目、syllabus_version / completeness 元数据、引用缺失时跳过（不白屏）
 */
import * as store from '@/storage/localStore'
import { load as yamlLoad } from 'js-yaml'
import type { ChoiceQuestion } from '@/engine/choiceEngine'
import { gradeChoice } from '@/engine/choiceEngine'
import { getChoiceById } from '@/dataLoader'

export interface CaseQuestionRef {
  question_id: string
  stem: string
  stem_anchors?: string[]
  points?: { point_id: string; content: string; core_terms?: string[]; error_type?: string; score?: number }[]
}

export interface EssayQuestion {
  essay_id: string
  title: string
  requirement: string
  reference: { framework: string; key_points: string[] }
}

export interface RealExamMeta {
  examId: string
  title: string
  year?: number
  session?: string            // 上/下半年
  syllabus_version?: 'v3' | 'v4'
  completeness?: 'full_recall' | 'representative' | 'curated'
  note?: string
  sectionSummary: { choice: number; case: number; essay: number }
  warnings?: string[]
}

export interface RealExam {
  examId: string
  title: string
  year?: number
  session?: string
  syllabus_version?: 'v3' | 'v4'
  completeness?: 'full_recall' | 'representative' | 'curated'
  note?: string
  sections: RealExamSection[]
  warnings?: string[]
}

export interface RealExamSection {
  type: 'choice' | 'case' | 'essay'
  duration_min: number
  questions: ChoiceQuestion[] | CaseQuestionRef[] | EssayQuestion[]
}

export interface ExamScore {
  choice: { correct: number; total: number }
  case: { answered: boolean; selfReportedScore?: number }
  essay: { submitted: boolean; wordCount?: number }
}

export interface ExamRecord {
  examId: string
  mode: 'real' | 'mock'
  startedAt: string
  submittedAt: string
  answers: Record<string, string>
  score: ExamScore
}

const RECORDS_KEY = 'exam_records'

// ---------- 原始真题 YAML 类型 ----------

interface RawInlineChoice {
  question_id: string; chapter_id?: string; section_id?: string
  type: 'single' | 'multiple'; difficulty?: number
  stem: string; options: string[]; answer: string; explanation: string
  knowledge_point?: string; source?: string; exam_year?: string
}

interface RawInlineCase {
  question_id: string; stem: string; stem_anchors?: string[]
  points?: { point_id: string; content: string; core_terms?: string[]; error_type?: string; score?: number }[]
}

interface RawExamSection {
  type: 'choice' | 'case' | 'essay'
  duration_min: number
  question_ids?: string[]
  questions?: RawInlineChoice[] | RawInlineCase[]  // 内联
  essay?: EssayQuestion[]
}

interface RawExam {
  exam_id: string
  title: string
  year?: number
  session?: string
  syllabus_version?: 'v3' | 'v4'
  completeness?: 'full_recall' | 'representative' | 'curated'
  note?: string
  sections: RawExamSection[]
}

// 原始加载（import.meta.glob 动态）
const examRawModules = import.meta.glob<{ default: string }>('@data/exam/real-*.yaml', {
  eager: true, query: '?raw', import: 'default',
})

const ALL_RAW_EXAMS: RawExam[] = []
for (const [, raw] of Object.entries(examRawModules)) {
  if (typeof raw !== 'string') continue
  try {
    const exam = yamlLoad(raw) as RawExam
    if (exam && exam.exam_id) ALL_RAW_EXAMS.push(exam)
  } catch { /* skip broken yaml */ }
}
ALL_RAW_EXAMS.sort((a, b) => b.exam_id.localeCompare(a.exam_id))

// case 种子引用（复用 data/case/）
const caseRawModules = import.meta.glob<{ default: string }>('@data/case/*.yaml', {
  eager: true, query: '?raw', import: 'default',
})
const CASE_SEEDS: Record<string, CaseQuestionRef> = {}
for (const [, raw] of Object.entries(caseRawModules)) {
  if (typeof raw !== 'string') continue
  try {
    const q = yamlLoad(raw) as CaseQuestionRef & { question_id: string }
    if (q?.question_id) CASE_SEEDS[q.question_id] = q
  } catch { /* skip */ }
}

// ---------- 辅助：内联题转 ChoiceQuestion ----------
function inlineChoiceToChoiceQuestion(q: RawInlineChoice): ChoiceQuestion {
  return {
    question_id: q.question_id,
    chapter_id: q.chapter_id ?? 'unknown',
    section_id: q.section_id ?? 'unknown',
    source: (q.source ?? 'real_exam') as 'real_exam' | 'chapter',
    difficulty: (q.difficulty ?? 2) as 1 | 2 | 3,
    type: q.type as 'single' | 'multiple',
    stem: q.stem,
    options: q.options,
    answer: q.answer,
    explanation: q.explanation,
    knowledge_point: q.knowledge_point ?? '',
    exam_year: q.exam_year,
  }
}

// ---------- 加载 ----------

export function loadRealExams(): RealExamMeta[] {
  return ALL_RAW_EXAMS.map((e) => {
    const summary = { choice: 0, case: 0, essay: 0 }
    for (const s of e.sections) {
      if (s.type === 'choice') {
        summary.choice = (s.question_ids?.length ?? 0) + ((s.questions as RawInlineChoice[])?.length ?? 0)
      } else if (s.type === 'case') {
        summary.case = (s.question_ids?.length ?? 0) + ((s.questions as RawInlineCase[])?.length ?? 0)
      } else if (s.type === 'essay') {
        summary.essay = s.essay?.length ?? 0
      }
    }
    return {
      examId: e.exam_id,
      title: e.title,
      year: e.year,
      session: e.session,
      syllabus_version: e.syllabus_version,
      completeness: e.completeness,
      note: e.note,
      sectionSummary: summary,
    }
  })
}

export function getRealExam(examId: string): RealExam {
  const raw = ALL_RAW_EXAMS.find((e) => e.exam_id === examId)
  if (!raw) throw new Error(`真题 ${examId} 不存在`)

  const warnings: string[] = []
  const sections: RealExamSection[] = raw.sections.map((s) => {
    if (s.type === 'choice') {
      const questions: ChoiceQuestion[] = []
      for (const qid of s.question_ids ?? []) {
        const q = getChoiceById(qid)
        if (q) questions.push(q)
        else warnings.push(`选择题 ID 不存在：${qid}`)
      }
      for (const q of (s.questions as RawInlineChoice[]) ?? []) {
        questions.push(inlineChoiceToChoiceQuestion(q))
      }
      return { type: 'choice', duration_min: s.duration_min, questions }
    }
    if (s.type === 'case') {
      const questions: CaseQuestionRef[] = []
      for (const qid of s.question_ids ?? []) {
        const q = CASE_SEEDS[qid]
        if (q) questions.push(q)
        else warnings.push(`案例题 ID 不存在：${qid}`)
      }
      for (const q of (s.questions as RawInlineCase[]) ?? []) {
        questions.push(q)
      }
      return { type: 'case', duration_min: s.duration_min, questions }
    }
    return { type: 'essay', duration_min: s.duration_min, questions: (s.essay ?? []) as EssayQuestion[] }
  })

  return {
    examId: raw.exam_id,
    title: raw.title,
    year: raw.year,
    session: raw.session,
    syllabus_version: raw.syllabus_version,
    completeness: raw.completeness,
    note: raw.note,
    sections,
    warnings,
  }
}

// ---------- 判分 ----------

export function gradeRealExam(examId: string, answers: Record<string, string>): ExamScore {
  let correct = 0
  let totalChoice = 0
  let caseAnswered = false
  let essaySubmitted = false
  let essayWordCount = 0

  let exam: RealExam | null = null
  try { exam = getRealExam(examId) } catch { /* return all-zero */ }
  if (!exam) {
    return { choice: { correct: 0, total: 0 }, case: { answered: false }, essay: { submitted: false } }
  }

  for (const sec of exam.sections) {
    if (sec.type === 'choice') {
      for (const q of sec.questions as ChoiceQuestion[]) {
        totalChoice++
        if (gradeChoice(q, answers[q.question_id] ?? '').correct) correct++
      }
    } else if (sec.type === 'case') {
      for (const q of sec.questions as CaseQuestionRef[]) {
        if ((answers[q.question_id] ?? '').trim().length > 10) caseAnswered = true
      }
    } else if (sec.type === 'essay') {
      for (const e of sec.questions as EssayQuestion[]) {
        const key = `essay:${e.essay_id}`
        const txt = (answers[key] ?? '').trim()
        if (txt.length > 20) { essaySubmitted = true; essayWordCount = txt.length }
      }
    }
  }

  return {
    choice: { correct, total: totalChoice },
    case: { answered: caseAnswered },
    essay: { submitted: essaySubmitted, wordCount: essayWordCount },
  }
}

// ---------- 存储 ----------

export function saveExamRecord(record: ExamRecord): void {
  const all = store.get<ExamRecord[]>(RECORDS_KEY, [])
  all.push(record)
  store.set(RECORDS_KEY, all)
}

export function getExamRecords(examId?: string): ExamRecord[] {
  const all = store.get<ExamRecord[]>(RECORDS_KEY, [])
  const filtered = examId ? all.filter((r) => r.examId === examId) : all
  return filtered.sort(
    (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime(),
  )
}

export function getLatestExamRecord(examId: string): ExamRecord | null {
  const arr = getExamRecords(examId)
  return arr.length > 0 ? arr[0] : null
}

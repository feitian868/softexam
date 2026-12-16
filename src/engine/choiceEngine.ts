/**
 * choiceEngine —— 选择题判分引擎
 */

export type ChoiceType = 'single' | 'multiple'
export type ChoiceSource = 'chapter' | 'real_exam' | 'mock'

export interface ChoiceQuestion {
  question_id: string
  chapter_id: string
  section_id: string
  type: ChoiceType
  source: ChoiceSource
  difficulty: 1 | 2 | 3
  stem: string
  options: string[]
  answer: string          // 单选字母 or 多选字母组合
  explanation: string
  knowledge_point: string
  exam_year?: string
}

/** 归一化：去空格、转大写、按字母排序 */
function normalizeLetters(s: string): string {
  return s.replace(/\s+/g, '').toUpperCase().split('').sort().join('')
}

export interface GradeResult {
  correct: boolean
  expected: string
  explanation: string
}

/**
 * 判分。单选精确比对；多选字母集合比对（顺序无关）。
 * 用户未作答（空字符串）也判 false。
 */
export function gradeChoice(question: ChoiceQuestion, userAnswer: string): GradeResult {
  const expectedNorm = normalizeLetters(question.answer)
  const userNorm = normalizeLetters(userAnswer ?? '')

  if (!userNorm) {
    return {
      correct: false,
      expected: question.answer.toUpperCase(),
      explanation: question.explanation,
    }
  }

  const correct = userNorm === expectedNorm

  return {
    correct,
    expected: question.answer.toUpperCase(),
    explanation: question.explanation,
  }
}

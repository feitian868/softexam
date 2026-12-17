import { useMemo, useState, useEffect } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getChapterById } from '@/dataLoader'
import {
  getDailyChapterPractice,
  getChapterComprehensive,
  getChapterStage,
  recordBasicResult,
  recordRealResult,
  markComprehensiveDone,
  resetChapterStage,
  type ChapterStage,
} from '@/engine/chapterPractice'
import { gradeChoice, type ChoiceQuestion, type GradeResult } from '@/engine/choiceEngine'
import { reviewCard } from '@/srs/scheduler'
import { addWrongItem } from '@/engine/wrongBook'

type PracticeStage = 'basic' | 'real' | 'comprehensive'

interface AnsweredItem {
  questionId: string
  userAnswer: string
  result: GradeResult
}

const STAGE_LABEL: Record<PracticeStage, { label: string; color: string }> = {
  basic:          { label: '基础练习',   color: 'bg-blue-600' },
  real:           { label: '章节真题',   color: 'bg-green-600' },
  comprehensive:  { label: '章节综合',   color: 'bg-purple-600' },
}

/** 该 stage 是否需要解锁检查 */
function isStageUnlocked(chapterId: string, stage: PracticeStage): boolean {
  const current = getChapterStage(chapterId)
  const order: PracticeStage[] = ['basic', 'real', 'comprehensive']
  const targetIdx = order.indexOf(stage)
  const currentIdx = order.indexOf(current as PracticeStage)
  return targetIdx <= currentIdx || current === 'done'
}

/** 根据 stage 取题 */
function getStageQuestions(chapterId: string, stage: PracticeStage): ChoiceQuestion[] {
  if (stage === 'basic') return getDailyChapterPractice(chapterId).basic
  if (stage === 'real') return getDailyChapterPractice(chapterId).real
  return getChapterComprehensive(chapterId)
}

/** 交卷后调用对应写入接口 */
function applyStageResult(
  chapterId: string,
  stage: PracticeStage,
  answered: AnsweredItem[],
): { allCorrect: boolean; correctCount: number; totalCount: number } {
  const questionIds = answered.map((a) => a.questionId)
  const correctIds = answered.filter((a) => a.result.correct).map((a) => a.questionId)
  const allCorrect = correctIds.length === questionIds.length
  const correctCount = correctIds.length
  const totalCount = questionIds.length

  if (stage === 'basic') {
    recordBasicResult(chapterId, questionIds)
  } else if (stage === 'real') {
    recordRealResult(chapterId, questionIds, correctIds)
  } else if (stage === 'comprehensive') {
    markComprehensiveDone(chapterId)
  }

  return { allCorrect, correctCount, totalCount }
}

/** 全部题入 FSRS（答错/中等入，答对不入新卡） */
function enqueueFSRS(answered: AnsweredItem[]) {
  for (const a of answered) {
    const rating: 0 | 2 = a.result.correct ? 2 : 0
    reviewCard(a.questionId, 'choice', rating)
  }
}

export default function ChapterPracticePage() {
  const navigate = useNavigate()
  const { id = '', stage = 'basic' } = useParams<{ id: string; stage?: string }>()
  const practiceStage = (stage as PracticeStage) || 'basic'

  const chapter = getChapterById(id)
  const stageInfo = STAGE_LABEL[practiceStage]

  // 未解锁时显示拦截页
  const unlocked = isStageUnlocked(id, practiceStage)
  const questions: ChoiceQuestion[] = useMemo(
    () => getStageQuestions(id, practiceStage),
    [id, practiceStage],
  )

  const [currentIdx, setCurrentIdx] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [submitted, setSubmitted] = useState(false)
  const [answeredResult, setAnsweredResult] = useState<AnsweredItem[] | null>(null)
  const [showConfirm, setShowConfirm] = useState(false)

  // === 关键修复：stage 或 chapterId 变化时彻底重置状态，避免上一阶段残留 ===
  useEffect(() => {
    setCurrentIdx(0)
    setAnswers({})
    setSubmitted(false)
    setAnsweredResult(null)
    setShowConfirm(false)
  }, [id, practiceStage])

  if (!chapter) {
    return (
      <div className="p-8 text-center">
        <p className="text-gray-500">找不到章节：{id}</p>
        <Link to="/chapters" className="mt-4 inline-block text-indigo-600 hover:underline">← 返回章节列表</Link>
      </div>
    )
  }

  if (!unlocked) {
    return (
      <div className="p-8 text-center bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="text-4xl mb-3">🔒</div>
        <h3 className="font-bold text-lg text-gray-900 mb-2">该阶段未解锁</h3>
        <p className="text-sm text-gray-600 mb-4">
          {practiceStage === 'real'
            ? `完成基础练习 ${questions.length > 0 ? questions.length : 'N'} 题后解锁真题`
            : '完成基础练习 + 真题全部答对后解锁综合题'}
        </p>
        <button
          onClick={() => navigate(`/chapters/${id}`)}
          className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm"
        >
          返回章节详情
        </button>
      </div>
    )
  }

  if (questions.length === 0) {
    return (
      <div className="p-8 text-center bg-white rounded-xl shadow-sm border border-gray-200">
        <p className="text-gray-500 mb-2">本章 {practiceStage} 阶段暂无可练习题目。</p>
        <button
          onClick={() => navigate(`/chapters/${id}`)}
          className="mt-2 text-indigo-600 hover:underline"
        >
          ← 返回章节详情
        </button>
      </div>
    )
  }

  const currentQ = questions[currentIdx]
  const total = questions.length

  // ============ 结果视图 ============
  if (submitted && answeredResult) {
    const correctCount = answeredResult.filter((a) => a.result.correct).length
    const answeredCount = answeredResult.filter((a) => a.userAnswer.trim() !== '').length
    const rate = total > 0 ? Math.round((correctCount / total) * 100) : 0
    // 不调 applyStageResult（已在 doSubmit 里写入），直接算
    const allCorrect = correctCount === total
    const nextStage: PracticeStage | null =
      practiceStage === 'basic' ? 'real' :
      practiceStage === 'real' && allCorrect ? 'comprehensive' : null
    // 检查 nextStage 是否已解锁
    const nextStageUnlocked = nextStage ? isStageUnlocked(id, nextStage) : false

    let bannerColor = ''
    let bannerText = ''
    let bannerExtra = null as React.ReactNode

    if (practiceStage === 'real' && !allCorrect) {
      bannerColor = 'bg-orange-50 border-orange-300 text-orange-800'
      bannerText = '⚠️ 未全对，需重做真题以解锁综合题'
      bannerExtra = (
        <button
          onClick={() => {
            resetChapterStage(id, 'real')
            navigate(`/chapters/${id}`)
          }}
          className="ml-3 px-3 py-1.5 bg-orange-500 text-white rounded hover:bg-orange-600 text-xs font-medium"
        >
          重做真题
        </button>
      )
    } else if (practiceStage === 'real' && allCorrect) {
      bannerColor = 'bg-green-50 border-green-300 text-green-800'
      bannerText = '🎉 恭喜！章节综合题已解锁'
      bannerExtra = (
        <button
          onClick={() => navigate(`/chapters/${id}/practice/comprehensive`)}
          className="ml-3 px-3 py-1.5 bg-green-600 text-white rounded hover:bg-green-700 text-xs font-medium"
        >
          去挑战综合题 →
        </button>
      )
    } else if (practiceStage === 'comprehensive') {
      bannerColor = 'bg-indigo-50 border-indigo-300 text-indigo-800'
      bannerText = `🏁 ${chapter.title} · 已完成！`
    } else {
      bannerColor = rate >= 80
        ? 'bg-green-50 border-green-300 text-green-800'
        : rate >= 50
          ? 'bg-yellow-50 border-yellow-300 text-yellow-800'
          : 'bg-red-50 border-red-300 text-red-800'
      bannerText = rate >= 80 ? '不错！大部分都掌握了' : rate >= 50 ? '继续加油，错题已加入复习队列' : '别灰心，多复习基础概念'
    }

    return (
      <div className="space-y-5">
        <div className="flex items-center gap-2 text-sm">
          <Link to={`/chapters/${id}`} className="text-indigo-600 hover:underline">← 返回 {chapter.title}</Link>
        </div>

        {/* 结果 banner */}
        <div className={`rounded-xl border-2 ${bannerColor} p-4 flex items-center`}>
          <div className="flex-1">
            <div className="text-lg font-bold">{correctCount} / {total} · {rate}%</div>
            <div className="text-sm mt-0.5">{bannerText}</div>
          </div>
          {bannerExtra}
        </div>

        {/* 逐题 */}
        <section className="space-y-4">
          {questions.map((q, i) => {
            const a = answeredResult[i]!
            const ok = a.result.correct
            return (
              <div key={q.question_id} className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
                <div className="flex items-start gap-2 mb-2">
                  <span className={`flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                    ok ? 'bg-green-500 text-white' : 'bg-red-500 text-white'
                  }`}>{ok ? '✓' : '✗'}</span>
                  <div className="flex-1">
                    <p className="font-medium text-gray-900">{q.stem}</p>
                  </div>
                </div>
                <div className="space-y-1 text-sm pl-8 mb-3">
                  {q.options.map((opt) => {
                    const letter = opt.charAt(0)
                    const isCorrect = a.result.expected.includes(letter)
                    const isUser = a.userAnswer.toUpperCase().includes(letter)
                    return (
                      <div
                        key={opt}
                        className={`px-2 py-1 rounded ${
                          isCorrect
                            ? 'bg-green-50 text-green-700'
                            : isUser && !isCorrect
                              ? 'bg-red-50 text-red-700'
                              : 'text-gray-600'
                        }`}
                      >
                        {opt}
                        {isCorrect && <span className="ml-1 text-xs">（正确）</span>}
                        {isUser && !isCorrect && <span className="ml-1 text-xs">（你的选择）</span>}
                      </div>
                    )
                  })}
                </div>
                <div className="pl-8 text-xs text-gray-500">
                  <span className="font-medium text-gray-700">正确答案：</span>{a.result.expected}　　
                  <span className="font-medium text-gray-700">解析：</span>{a.result.explanation}
                </div>
              </div>
            )
          })}
        </section>

        {/* 底部按钮 */}
        <div className="flex gap-3 flex-wrap">
          <button
            onClick={() => navigate(`/chapters/${id}`)}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-sm"
          >
            返回章节详情
          </button>
          <button
            onClick={() => {
              setAnswers({})
              setCurrentIdx(0)
              setAnsweredResult(null)
              setSubmitted(false)
            }}
            className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm"
          >
            再做一遍
          </button>
          {nextStage && nextStageUnlocked && (
            <button
              onClick={() => navigate(`/chapters/${id}/practice/${nextStage}`)}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm font-medium"
            >
              进入{STAGE_LABEL[nextStage].label} →
            </button>
          )}
          {practiceStage !== 'comprehensive' && !nextStageUnlocked && (
            <span className="self-center text-xs text-gray-500">
              {nextStage === 'comprehensive'
                ? '真题全对后解锁综合题'
                : '完成基础练习后解锁真题'}
            </span>
          )}
        </div>
      </div>
    )
  }

  // ============ 答题视图 ============
  const isSingle = currentQ.type === 'single'
  const selected = answers[currentQ.question_id] ?? ''

  function doSubmit() {
    const answered: AnsweredItem[] = questions.map((q) => {
      const ua = answers[q.question_id] ?? ''
      const res = gradeChoice(q, ua)
      return { questionId: q.question_id, userAnswer: ua, result: res }
    })
    enqueueFSRS(answered)
    applyStageResult(id, practiceStage, answered)

    // ---- 错题本埋点（章节练习）----
    for (let i = 0; i < answered.length; i++) {
      const a = answered[i]!
      if (a.result.correct) continue
      const q = questions[i]!
      addWrongItem({
        module: 'choice',
        question_id: q.question_id,
        chapter_id: q.chapter_id,
        source_type: 'chapter_practice',
        source_id: id,
        stem_snapshot: q.stem,
        question_snapshot: q,
        user_answer: a.userAnswer,
        correct_answer: q.answer,
        explanation: q.explanation,
      })
    }

    setAnsweredResult(answered)
    setSubmitted(true)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm">
        <Link to={`/chapters/${id}`} className="text-indigo-600 hover:underline">← {chapter.title}</Link>
        <span className="text-gray-400">/</span>
        <span className="text-gray-600">{stageInfo.label}</span>
      </div>

      {/* 进度 */}
      <div className="flex items-center justify-between bg-white rounded-lg shadow-sm border border-gray-200 p-3">
        <span className="text-sm text-gray-600">第 {currentIdx + 1} / {total} 题</span>
        <div className="flex gap-1">
          {questions.map((_, i) => (
            <div
              key={i}
              className={`w-3 h-3 rounded-full ${
                i < currentIdx
                  ? 'bg-green-500'
                  : i === currentIdx
                    ? 'bg-indigo-500 ring-2 ring-indigo-200'
                    : 'bg-gray-200'
              }`}
            />
          ))}
        </div>
      </div>

      {/* 题干 */}
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <div className="flex gap-2 mb-3">
          <span className={`text-xs px-2 py-0.5 rounded text-white ${stageInfo.color}`}>{stageInfo.label}</span>
          <span className={`text-xs px-2 py-0.5 rounded ${isSingle ? 'bg-blue-100 text-blue-700' : 'bg-orange-100 text-orange-700'}`}>
            {isSingle ? '单选' : '多选'}
          </span>
          <span className="text-xs text-gray-400 self-center">知识点：{currentQ.knowledge_point}</span>
        </div>
        <p className="text-gray-900 text-base font-medium leading-relaxed mb-5">{currentQ.stem}</p>

        {/* 选项 */}
        <div className="space-y-2">
          {currentQ.options.map((opt) => {
            const letter = opt.charAt(0)
            const checked = isSingle ? selected === letter : selected.includes(letter)
            return (
              <label
                key={opt}
                className={`flex items-center gap-3 p-3 border rounded-lg cursor-pointer transition-all ${
                  checked
                    ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-300'
                    : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                }`}
              >
                <input
                  type={isSingle ? 'radio' : 'checkbox'}
                  name={`q-${currentQ.question_id}`}
                  checked={checked}
                  onChange={() => {
                    if (isSingle) {
                      setAnswers((prev) => ({ ...prev, [currentQ.question_id]: letter }))
                    } else {
                      const cur = (answers[currentQ.question_id] ?? '').split('')
                      const idx = cur.indexOf(letter)
                      if (idx >= 0) cur.splice(idx, 1)
                      else cur.push(letter)
                      cur.sort()
                      setAnswers((prev) => ({ ...prev, [currentQ.question_id]: cur.join('') }))
                    }
                  }}
                  className="accent-indigo-600"
                />
                <span className="text-gray-800">{opt}</span>
              </label>
            )
          })}
        </div>
      </section>

      {/* 底部按钮 */}
      <div className="flex items-center gap-3 justify-between">
        <button
          onClick={() => setCurrentIdx(Math.max(0, currentIdx - 1))}
          disabled={currentIdx === 0}
          className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
        >
          ← 上一题
        </button>
        {currentIdx < total - 1 ? (
          <button
            onClick={() => setCurrentIdx(currentIdx + 1)}
            className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium"
          >
            下一题 →
          </button>
        ) : (
          <button
            onClick={() => setShowConfirm(true)}
            className="px-5 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm font-medium"
          >
            提交判分
          </button>
        )}
      </div>

      {/* 交卷确认 */}
      {showConfirm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl p-6 w-80">
            <h3 className="font-bold text-lg text-gray-900 mb-2">确认交卷？</h3>
            <p className="text-gray-600 text-sm mb-4">
              已答 {Object.keys(answers).filter((k) => answers[k]?.trim()).length} / {total}
              ，提交后将自动判分。
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowConfirm(false)}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-sm"
              >
                再看看
              </button>
              <button
                onClick={() => { setShowConfirm(false); doSubmit() }}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm"
              >
                确认交卷
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

import { useMemo, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { listQuestions, getQuestion } from '@/dataLoader'
import { scoreCase, type CaseQuestion, type PointFeedback } from '@/matcher/caseMatcher'
import * as store from '@/storage/localStore'
import { addWrongItem } from '@/engine/wrongBook'

// ---------- 错题本记录（M1 暂用简单数组，后续 M2+ 迁移到 ts-fsrs） ----------
const WRONG_KEY = 'wrong_book_v1'

interface WrongEntry {
  question_id: string
  point_ids: string[]
  answered_at: string // ISO
  total: number
  max: number
}

function loadWrongBook(): WrongEntry[] {
  return store.get<WrongEntry[]>(WRONG_KEY, [])
}

function addToWrongBook(entry: WrongEntry) {
  const book = loadWrongBook()
  book.push(entry)
  store.set(WRONG_KEY, book)
}

// ---------- 判定结果可视化 ----------

const VERDICT_ICON: Record<string, { icon: string; label: string; color: string }> = {
  full:     { icon: '✅', label: '全对',   color: 'bg-green-100 text-green-800 border-green-300' },
  half:     { icon: '🟡', label: '半对',   color: 'bg-yellow-100 text-yellow-800 border-yellow-300' },
  detached: { icon: '🟡', label: '脱题',   color: 'bg-orange-100 text-orange-800 border-orange-300' },
  zero:     { icon: '❌', label: '未命中', color: 'bg-gray-100 text-gray-700 border-gray-300' },
  misused:  { icon: '⚠️', label: '术语用反', color: 'bg-red-100 text-red-800 border-red-300' },
}

// ---------- 锚点高亮渲染 ----------

function HighlightedStem({ stem, anchors }: { stem: string; anchors: string[] }) {
  if (anchors.length === 0) return <p className="whitespace-pre-wrap leading-relaxed">{stem}</p>
  // 构造一个正则，把所有锚点用捕获组圈住
  const sorted = [...anchors].sort((a, b) => b.length - a.length)
  const parts: React.ReactNode[] = []
  let remaining = stem
  let keyIdx = 0
  while (remaining.length > 0) {
    let matched: { idx: number; text: string } | null = null
    for (const a of sorted) {
      const i = remaining.indexOf(a)
      if (i !== -1 && (matched === null || i < matched.idx)) {
        matched = { idx: i, text: a }
      }
    }
    if (matched === null) {
      parts.push(remaining)
      break
    }
    if (matched.idx > 0) parts.push(remaining.slice(0, matched.idx))
    parts.push(
      <mark key={`a${keyIdx++}`} className="bg-yellow-200 px-0.5 rounded">
        {matched.text}
      </mark>,
    )
    remaining = remaining.slice(matched.idx + matched.text.length)
  }
  return <p className="whitespace-pre-wrap leading-relaxed">{parts}</p>
}

// ---------- 主组件 ----------

export default function CasePracticePage() {
  const navigate = useNavigate()
  const params = useParams<{ questionId?: string }>()
  const allQuestions = useMemo(() => listQuestions(), [])

  // 定位当前题目：优先从路由参数取，否则取第一题
  const currentId = params.questionId || allQuestions[0]?.question_id
  const question: CaseQuestion | undefined = getQuestion(currentId)

  const [answer, setAnswer] = useState('')
  const [feedbacks, setFeedbacks] = useState<PointFeedback[] | null>(null)
  const [totalScore, setTotalScore] = useState<{ t: number; m: number } | null>(null)
  const [submitted, setSubmitted] = useState(false)

  if (!question) {
    return (
      <div className="p-8 text-center text-gray-500">
        <p>找不到该题目：{currentId}</p>
        <button
          className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
          onClick={() => navigate('/case')}
        >
          返回题目列表
        </button>
      </div>
    )
  }

  const currentIdx = allQuestions.findIndex((q) => q.question_id === question.question_id)
  const hasNext = currentIdx >= 0 && currentIdx < allQuestions.length - 1

  function handleSubmit() {
    if (!answer.trim()) return
    const res = scoreCase(answer, question!)
    setFeedbacks(res.feedbacks)
    setTotalScore({ t: res.total, m: res.max })
    setSubmitted(true)

    // 自动入错题本（得分未达 80% 即记录）
    const ratio = res.max > 0 ? res.total / res.max : 0
    if (ratio < 0.8) {
      const wrongPointIds = res.feedbacks
        .filter((f) => f.score < f.expected_score)
        .map((f) => f.point_id)
      addToWrongBook({
        question_id: question!.question_id,
        point_ids: wrongPointIds,
        answered_at: new Date().toISOString(),
        total: res.total,
        max: res.max,
      })
    }

    // 新错题本引擎：逐得分点记录（verdict !== 'full'）
    for (const fb of res.feedbacks) {
      if (fb.verdict === 'full') continue
      const point = question!.points?.find((p) => p.point_id === fb.point_id)
      addWrongItem({
        module: 'case',
        question_id: question!.question_id,
        point_id: fb.point_id,
        chapter_id: 'other',
        source_type: 'case_practice',
        source_id: question!.question_id,
        stem_snapshot: question!.stem,
        question_snapshot: { question, point },
        user_answer: answer,
        correct_answer: point?.core_terms?.join('/') ?? point?.error_type ?? '',
        explanation: fb.hint ?? point?.error_type ?? '',
      })
    }
  }

  function handleReset() {
    setAnswer('')
    setFeedbacks(null)
    setTotalScore(null)
    setSubmitted(false)
  }

  function handleNext() {
    if (hasNext) {
      const next = allQuestions[currentIdx + 1]
      navigate(`/case/${next.question_id}`)
      handleReset()
    }
  }

  return (
    <div className="space-y-6">
      {/* 题目导航 */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-sm text-gray-500">案例题：</span>
        {allQuestions.map((q, i) => (
          <button
            key={q.question_id}
            onClick={() => {
              navigate(`/case/${q.question_id}`)
              handleReset()
            }}
            className={`px-2 py-1 text-xs rounded border transition-colors ${
              q.question_id === question.question_id
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
            }`}
          >
            Q{i + 1}
          </button>
        ))}
      </div>

      {/* 上半区：题干 */}
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <div className="flex items-start justify-between mb-3">
          <h2 className="text-lg font-semibold text-gray-900">{question.question_id}</h2>
          <span className="text-xs text-gray-400">{question.source}</span>
        </div>
        <div className="text-sm text-gray-800 mb-4">
          <HighlightedStem stem={question.stem} anchors={question.stem_anchors} />
        </div>
        <div className="text-xs text-gray-500">
          标注的黄色部分为题干线索，回答时可引用。
        </div>
      </section>

      {/* 下半区：作答与反馈 */}
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        {!submitted ? (
          <>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              请指出案例中的问题（至少命中以下 {question.points.length} 个得分点）：
            </label>
            <textarea
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              rows={8}
              placeholder="例如：项目组没有走变更控制流程，直接让开发修改了需求……"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 resize-y text-sm"
            />
            <div className="mt-3 flex gap-3">
              <button
                onClick={handleSubmit}
                disabled={!answer.trim()}
                className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-sm font-medium"
              >
                提交判分
              </button>
              <button
                onClick={handleReset}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-sm"
              >
                清空重写
              </button>
            </div>
          </>
        ) : (
          <>
            {/* 总分卡 */}
            <div className="flex items-center gap-4 mb-4 pb-4 border-b">
              <div
                className={`text-2xl font-bold ${
                  totalScore && totalScore.t / totalScore.m >= 0.8
                    ? 'text-green-600'
                    : totalScore && totalScore.t / totalScore.m >= 0.5
                      ? 'text-yellow-600'
                      : 'text-red-600'
                }`}
              >
                {totalScore?.t} / {totalScore?.m}
              </div>
              <div className="text-sm text-gray-500">
                {totalScore && totalScore.t / totalScore.m >= 0.8
                  ? '不错，大部分得分点都命中了！'
                  : totalScore && totalScore.t / totalScore.m >= 0.5
                    ? '继续努力，还有提升空间。'
                    : '多复习一下知识点的教材原词。'}
              </div>
            </div>

            {/* 逐得分点反馈 */}
            <div className="space-y-3">
              {feedbacks?.map((f) => {
                const vc = VERDICT_ICON[f.verdict]
                return (
                  <div
                    key={f.point_id}
                    className={`rounded-lg border p-3 text-sm ${vc.color}`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-base">{vc.icon}</span>
                      <span className="font-medium">{f.point_id}</span>
                      <span className="ml-auto font-mono">
                        {f.score.toFixed(1)} / {f.expected_score}
                      </span>
                      <span className="text-xs opacity-80">[{vc.label}]</span>
                    </div>
                    <p className="text-xs opacity-90">{f.hint}</p>
                  </div>
                )
              })}
            </div>

            {/* 底部按钮 */}
            <div className="mt-4 pt-4 border-t flex gap-3">
              <button
                onClick={handleReset}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-sm"
              >
                再试一次
              </button>
              {hasNext && (
                <button
                  onClick={handleNext}
                  className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium"
                >
                  下一题 →
                </button>
              )}
              {!hasNext && (
                <div className="text-sm text-gray-500 self-center">已完成全部 M1 示例题 🎉</div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  )
}

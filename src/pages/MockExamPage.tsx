import { useState, useMemo, useEffect } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getMockExam, gradeMockExam, type MockExam, type EssayQuestion } from '@/engine/mockExam'
import { saveExamRecord } from '@/engine/realExam'
import type { ChoiceQuestion } from '@/engine/choiceEngine'
import { gradeChoice } from '@/engine/choiceEngine'
import { reviewCard } from '@/srs/scheduler'
import { recordChoiceWrongFromExam } from '@/engine/wrongBook'
import type { CaseQuestion } from '@/matcher/caseMatcher'

type TabKey = 'choice' | 'case' | 'essay'
const ANSWERS_KEY = (mockId: string) => `mock_answers_${mockId}`

export default function MockExamPage() {
  const navigate = useNavigate()
  const { mockId = '' } = useParams()

  const [currentTab, setCurrentTab] = useState<TabKey>('choice')
  const [currentIdx, setCurrentIdx] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem(ANSWERS_KEY(mockId)) || '{}') } catch { return {} }
  })
  const [showConfirm, setShowConfirm] = useState(false)

  const exam: MockExam | null = useMemo(() => getMockExam(mockId), [mockId])

  // 切换或关闭时持久化
  useEffect(() => {
    localStorage.setItem(ANSWERS_KEY(mockId), JSON.stringify(answers))
  }, [answers, mockId])

  if (!exam) {
    return (
      <div className="p-8 text-center bg-white rounded-xl shadow-sm border border-gray-200">
        <p className="text-red-600 font-medium mb-2">模拟卷不存在（可能已被清理）</p>
        <Link to="/exam/mock" className="text-indigo-600 hover:underline">← 返回模拟列表</Link>
      </div>
    )
  }

  const choiceSection = exam.sections.find((s) => s.type === 'choice')!
  const caseSection = exam.sections.find((s) => s.type === 'case')!
  const essaySection = exam.sections.find((s) => s.type === 'essay')!
  const choices = choiceSection.questions as ChoiceQuestion[]
  const cases = caseSection.questions as CaseQuestion[]
  const essays = essaySection.questions as EssayQuestion[]

  function doSubmit() {
    const score = gradeMockExam(exam!, answers)

    // FSRS 入队（错题）
    for (const q of choices) {
      const ua = answers[q.question_id] ?? ''
      if (!gradeChoice(q, ua).correct) reviewCard(q.question_id, 'choice', 0)
    }

    // 错题本埋点（模拟考交卷）
    recordChoiceWrongFromExam({ examId: mockId, mode: 'mock', answers })

    const record = {
      examId: mockId,
      mode: 'mock' as const,
      startedAt: new Date(Date.now() - 1000).toISOString(),
      submittedAt: new Date().toISOString(),
      answers: { ...answers },
      score,
    }
    saveExamRecord(record)
    localStorage.removeItem(ANSWERS_KEY(mockId))
    setShowConfirm(false)
    navigate(`/exam/result/${mockId}`)
  }

  function renderChoice() {
    const q = choices[currentIdx]
    if (!q) return <div className="p-8 text-center text-gray-500">本套卷无选择题</div>
    const isSingle = q.type === 'single'
    const selected = answers[q.question_id] ?? ''

    return (
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <div className="flex gap-2 mb-3">
          <span className={`text-xs px-2 py-0.5 rounded ${isSingle ? 'bg-blue-100 text-blue-700' : 'bg-orange-100 text-orange-700'}`}>
            {isSingle ? '单选' : '多选'}
          </span>
          <span className="text-xs text-gray-400 self-center">知识点：{q.knowledge_point}</span>
        </div>
        <p className="text-gray-900 text-base font-medium leading-relaxed mb-5">{q.stem}</p>

        <div className="space-y-2">
          {q.options.map((opt) => {
            const letter = opt.charAt(0)
            const checked = isSingle ? selected === letter : selected.includes(letter)
            return (
              <label
                key={opt}
                className={`flex items-center gap-3 p-3 border rounded-lg cursor-pointer transition-all ${
                  checked ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-300' : 'border-gray-200 hover:bg-gray-50'
                }`}
              >
                <input
                  type={isSingle ? 'radio' : 'checkbox'}
                  name={`mock-q-${q.question_id}`}
                  checked={checked}
                  onChange={() => {
                    if (isSingle) {
                      setAnswers((p) => ({ ...p, [q.question_id]: letter }))
                    } else {
                      const cur = (answers[q.question_id] ?? '').split('')
                      const idx = cur.indexOf(letter)
                      if (idx >= 0) cur.splice(idx, 1)
                      else cur.push(letter)
                      cur.sort()
                      setAnswers((p) => ({ ...p, [q.question_id]: cur.join('') }))
                    }
                  }}
                  className="accent-indigo-600"
                />
                <span>{opt}</span>
              </label>
            )
          })}
        </div>
      </section>
    )
  }

  function renderCase() {
    const q = cases[currentIdx]
    if (!q) return <div className="p-8 text-center text-gray-500">本套卷无案例题</div>
    const userAns = answers[q.question_id] ?? ''
    return (
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <div className="mb-3 text-sm">
          <span className="text-xs px-2 py-0.5 rounded bg-green-100 text-green-700">案例分析</span>
          <span className="ml-2 text-xs text-gray-400">随机抽取自 data/case/ 种子</span>
        </div>
        <div className="mb-4 p-3 bg-gray-50 rounded border border-gray-100 text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">
          {q.stem}
        </div>
        <textarea
          className="w-full min-h-[160px] p-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-300 text-sm"
          placeholder="请输入你的找茬分析和改进建议"
          value={userAns}
          onChange={(e) => setAnswers((p) => ({ ...p, [q.question_id]: e.target.value }))}
        />
        <div className="text-xs text-gray-400 mt-1 text-right">{userAns.length} 字</div>
      </section>
    )
  }

  function renderEssay() {
    const e = essays[currentIdx]
    if (!e) return <div className="p-8 text-center text-gray-500">本套卷无论文题</div>
    const key = `essay:${e.essay_id}`
    const userAns = answers[key] ?? ''
    let fullEssayHint = ''
    try {
      const cur = JSON.parse(localStorage.getItem(`mock_answers_${mockId}`) || '{}') as Record<string, string>
      const fullContent = cur[key] ?? ''
      if (fullContent.length > userAns.length) fullEssayHint = `💡 已写完整论文 ${fullContent.length} 字（建议在编辑器保存后交卷）`
    } catch { /* ignore */ }
    return (
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="text-sm">
            <span className="text-xs px-2 py-0.5 rounded bg-purple-100 text-purple-700">论文</span>
            <span className="ml-2 text-xs text-gray-400">M5：完整表单 + 规则自检</span>
          </div>
          <Link
            to={`/essay/write/${mockId}/${e.essay_id}`}
            target="_blank"
            className="px-3 py-1.5 bg-purple-600 text-white rounded-lg hover:bg-purple-700 text-xs font-medium"
          >
            ✍️ 打开完整编辑器
          </Link>
        </div>
        <h3 className="font-bold text-gray-900 mb-2">{e.title}</h3>
        <p className="text-sm text-gray-600 mb-4">{e.requirement}</p>
        {fullEssayHint && (
          <div className="text-xs text-green-600 bg-green-50 border border-green-200 rounded p-2 mb-2">{fullEssayHint}</div>
        )}
        <textarea
          className="w-full min-h-[160px] p-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-300 text-sm"
          placeholder="快速填写要点（500 字以内）。如需完整 2000 字 + 规则自检，请打开完整编辑器。"
          value={userAns}
          onChange={(ev) => setAnswers((p) => ({ ...p, [key]: ev.target.value }))}
          maxLength={500}
        />
        <div className="text-xs text-gray-400 mt-1 text-right">{userAns.length} / 500 字</div>
      </section>
    )
  }

  // 概览
  const choiceDone = choices.filter((q) => (answers[q.question_id] ?? '').trim()).length
  const caseDone = cases.filter((q) => (answers[q.question_id] ?? '').trim().length > 10).length
  const essayDone = essays.filter((e) => (answers[`essay:${e.essay_id}`] ?? '').trim().length > 20).length

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm">
        <Link to="/exam/mock" className="text-indigo-600 hover:underline">← 模拟列表</Link>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
        <h2 className="font-bold text-gray-900 mb-2">🎯 模拟考试 · <span className="font-mono text-xs text-gray-500">{mockId}</span></h2>
        <div className="flex gap-4 text-xs">
          <span className={`${choiceDone === choices.length ? 'text-green-600' : 'text-gray-600'}`}>选择 {choiceDone}/{choices.length}</span>
          <span className={`${caseDone === cases.length ? 'text-green-600' : 'text-gray-600'}`}>案例 {caseDone}/{cases.length}</span>
          <span className={`${essayDone === essays.length ? 'text-green-600' : 'text-gray-600'}`}>论文 {essayDone}/{essays.length}</span>
          <span className="ml-auto text-gray-400">答案自动暂存于本地</span>
        </div>
      </div>

      {/* Section 标签 */}
      <div className="flex gap-2">
        {[{ key: 'choice', label: `选择题 ${choices.length}` },
          { key: 'case', label: `案例 ${cases.length}` },
          { key: 'essay', label: `论文 ${essays.length}` }].map((t) => (
          <button
            key={t.key}
            onClick={() => { setCurrentTab(t.key as TabKey); setCurrentIdx(0) }}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
              currentTab === t.key
                ? 'bg-indigo-600 text-white'
                : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 主区域 */}
      {currentTab === 'choice' && renderChoice()}
      {currentTab === 'case' && renderCase()}
      {currentTab === 'essay' && renderEssay()}

      {/* 底部控制 */}
      <div className="flex items-center justify-between">
        {currentTab === 'choice' && (
          <button
            onClick={() => setCurrentIdx(Math.max(0, currentIdx - 1))}
            disabled={currentIdx === 0}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 disabled:opacity-50 text-sm"
          >
            ← 上一题
          </button>
        )}
        {currentTab === 'choice' && (
          <div className="flex gap-1">
            {choices.map((_, i) => (
              <div key={i} className={`w-3 h-3 rounded-full ${i === currentIdx ? 'bg-indigo-500' : 'bg-gray-200'}`} />
            ))}
          </div>
        )}
        {currentTab === 'choice' && (
          <button
            onClick={() => currentIdx < choices.length - 1 ? setCurrentIdx(currentIdx + 1) : setShowConfirm(true)}
            className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium"
          >
            {currentIdx < choices.length - 1 ? '下一题 →' : '交卷'}
          </button>
        )}
        {currentTab !== 'choice' && (
          <button
            onClick={() => setShowConfirm(true)}
            className="ml-auto px-5 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm font-medium"
          >
            交卷
          </button>
        )}
      </div>

      {/* 交卷确认 */}
      {showConfirm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl p-6 w-96">
            <h3 className="font-bold text-lg text-gray-900 mb-2">确认交卷？</h3>
            <div className="text-sm text-gray-600 mb-4 space-y-1">
              <div>选择题：{choiceDone} / {choices.length}</div>
              <div>案例：{caseDone} / {cases.length}</div>
              <div>论文：{essayDone} / {essays.length}</div>
            </div>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setShowConfirm(false)} className="px-4 py-2 bg-gray-100 rounded-lg text-sm">再看看</button>
              <button onClick={doSubmit} className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm">确认交卷</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  getRealExam,
  getLatestExamRecord,
  type CaseQuestionRef,
  type EssayQuestion as RealEssayQuestion,
} from '@/engine/realExam'
import { getMockExam } from '@/engine/mockExam'
import type { EssayQuestion as MockEssayQuestion } from '@/engine/mockExam'
import type { ChoiceQuestion } from '@/engine/choiceEngine'
import { gradeChoice } from '@/engine/choiceEngine'

// mock 路径下，case 题用 data/case/ 种子；这里统一用 any[] 处理两种 case 类型
// mock 的 EssayQuestion 结构和 realEssay 完全一致
type AnyCase = { question_id: string; stem: string; points?: Array<{ point_id: string; score?: number; content: string; core_terms?: string[] }> }
type AnyEssay = RealEssayQuestion | MockEssayQuestion

export default function ExamResultPage() {
  const navigate = useNavigate()
  const { examId = '' } = useParams()

  const isMock = examId.startsWith('mock-')
  const homeRoute = isMock ? '/exam/mock' : '/exam/real'
  const redoRoute = isMock ? `/exam/mock/${examId}` : `/exam/real/${examId}`

  const latest = getLatestExamRecord(examId)
  const result = isMock
    ? (() => {
        const m = getMockExam(examId)
        if (!m) return null
        const choiceSec = m.sections.find((s) => s.type === 'choice')!
        const caseSec = m.sections.find((s) => s.type === 'case')!
        const essaySec = m.sections.find((s) => s.type === 'essay')!
        return {
          title: `模拟考试 · ${m.mockId}`,
          choices: choiceSec.questions as ChoiceQuestion[],
          cases: caseSec.questions as AnyCase[],
          essays: essaySec.questions as AnyEssay[],
        }
      })()
    : (() => {
        try {
          const e = getRealExam(examId)
          return {
            title: e.title,
            choices: (e.sections.find((s) => s.type === 'choice')?.questions ?? []) as ChoiceQuestion[],
            cases: ((e.sections.find((s) => s.type === 'case')?.questions ?? []) as CaseQuestionRef[]) as AnyCase[],
            essays: (e.sections.find((s) => s.type === 'essay')?.questions ?? []) as AnyEssay[],
          }
        } catch { return null }
      })()

  if (!result || !latest) {
    return (
      <div className="p-8 text-center">
        <p className="text-gray-500 mb-4">找不到考试 {examId} 的记录</p>
        <Link to={homeRoute} className="text-indigo-600 hover:underline">← 返回列表</Link>
      </div>
    )
  }

  const choices = result.choices
  const cases = result.cases
  const essays = result.essays

  // 重新判一次（保证 expected / explanation 等有完整信息）
  const choiceDetails = choices.map((q) => {
    const ua = latest.answers[q.question_id] ?? ''
    const g = gradeChoice(q, ua)
    return { q, ua, ...g }
  })

  const rate = latest.score.choice.total > 0
    ? Math.round((latest.score.choice.correct / latest.score.choice.total) * 100)
    : 0
  const bannerColor = rate >= 80 ? 'bg-green-50 text-green-800 border-green-200'
    : rate >= 50 ? 'bg-yellow-50 text-yellow-800 border-yellow-200'
    : 'bg-red-50 text-red-800 border-red-200'

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-sm">
        <Link to={homeRoute} className="text-indigo-600 hover:underline">← {isMock ? '模拟列表' : '真题列表'}</Link>
      </div>

      {/* 顶部统计卡 */}
      <section className={`rounded-xl shadow-sm border-2 ${bannerColor} p-5`}>
        <h2 className="text-lg font-bold mb-3">{result.title} · 交卷结果</h2>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div>
            <div className="text-3xl font-bold">{latest.score.choice.correct}/{latest.score.choice.total}</div>
            <div className="text-xs opacity-75 mt-0.5">选择题 · 正确率 {rate}%</div>
          </div>
          <div>
            <div className="text-2xl font-bold">{latest.score.case.answered ? '✓' : '—'}</div>
            <div className="text-xs opacity-75 mt-0.5">案例题{latest.score.case.answered ? '已作答' : '未作答'}</div>
          </div>
          <div>
            <div className="text-2xl font-bold">{latest.score.essay.submitted ? '✓' : '—'}</div>
            <div className="text-xs opacity-75 mt-0.5">论文{latest.score.essay.submitted ? `已提交（${latest.score.essay.wordCount} 字）` : '未提交'}</div>
          </div>
        </div>
      </section>

      {/* 选择题 */}
      <section>
        <h3 className="font-bold text-gray-900 mb-2">📘 选择题（{latest.score.choice.correct}/{latest.score.choice.total}）</h3>
        <div className="space-y-3">
          {choiceDetails.map((d, i) => (
            <div key={d.q.question_id} className={`bg-white rounded-xl shadow-sm border p-4 ${d.correct ? 'border-gray-200' : 'border-red-200'}`}>
              <div className="flex items-start gap-2 mb-2">
                <span className={`flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${d.correct ? 'bg-green-500 text-white' : 'bg-red-500 text-white'}`}>
                  {d.correct ? '✓' : '✗'}
                </span>
                <div className="flex-1">
                  <p className="font-medium text-gray-900 text-sm">{i + 1}. {d.q.stem}</p>
                </div>
              </div>
              <div className="space-y-1 text-sm pl-8 mb-3">
                {d.q.options.map((opt) => {
                  const letter = opt.charAt(0)
                  const isCorrect = d.expected.includes(letter)
                  const isUser = d.ua.toUpperCase().includes(letter)
                  return (
                    <div
                      key={opt}
                      className={`px-2 py-1 rounded ${isCorrect ? 'bg-green-50 text-green-700' : isUser && !isCorrect ? 'bg-red-50 text-red-700' : 'text-gray-600'}`}
                    >
                      {opt}
                      {isCorrect && <span className="ml-1 text-xs">（正确）</span>}
                      {isUser && !isCorrect && <span className="ml-1 text-xs">（你的选择）</span>}
                    </div>
                  )
                })}
              </div>
              <div className="pl-8 text-xs space-y-0.5">
                <div><span className="font-medium text-gray-700">你的答案：</span>{d.ua || '（未作答）'}</div>
                <div><span className="font-medium text-gray-700">正确答案：</span>{d.expected}</div>
                <div><span className="font-medium text-gray-700">解析：</span>{d.explanation}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 案例题 */}
      {cases.length > 0 && (
        <section>
          <h3 className="font-bold text-gray-900 mb-2">📕 案例题</h3>
          <div className="space-y-3">
            {cases.map((q, i) => {
              const userAns = latest.answers[q.question_id] ?? ''
              return (
                <div key={q.question_id} className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
                  <div className="font-medium text-gray-900 text-sm mb-2">{i + 1}. {q.question_id}</div>
                  <div className="p-3 bg-gray-50 rounded border border-gray-100 text-xs text-gray-700 whitespace-pre-wrap mb-3">
                    {q.stem}
                  </div>
                  <div className="text-sm mb-2">
                    <span className="font-medium text-gray-700">你的答案：</span>
                    <span className="text-gray-500">{userAns.trim() || '（未作答）'}</span>
                  </div>
                  {q.points && q.points.length > 0 ? (
                    <div className="mt-2 pt-3 border-t border-gray-100">
                      <div className="text-xs font-medium text-indigo-700 mb-1">📌 参考答案得分点（{q.points.length} 项）</div>
                      <ul className="space-y-1 text-xs">
                        {q.points.map((p) => (
                          <li key={p.point_id} className="flex gap-2">
                            <span className="flex-shrink-0 text-gray-400 font-mono">·</span>
                            <span className="text-gray-700">
                              <span className="text-indigo-600 font-medium">{p.point_id}</span>
                              {p.score ? <span className="text-gray-400 ml-1">（{p.score}分）</span> : ''}
                              <span className="text-gray-600"> {p.content}</span>
                              {p.core_terms?.length ? (
                                <span className="text-xs text-gray-400 ml-1">术语：{p.core_terms.join(' / ')}</span>
                              ) : null}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <div className="mt-2 pt-3 border-t border-gray-100 text-xs text-gray-400">
                      本案例种子暂未配置得分点，后续里程碑补充。
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* 论文题 */}
      {essays.length > 0 && (
        <section>
          <h3 className="font-bold text-gray-900 mb-2">📗 论文题</h3>
          <div className="space-y-3">
            {essays.map((e) => {
              const userAns = latest.answers[`essay:${e.essay_id}`] ?? ''
              return (
                <div key={e.essay_id} className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
                  <div className="font-medium text-gray-900 text-sm mb-1">{e.title}</div>
                  <div className="text-xs text-gray-600 mb-3">要求：{e.requirement}</div>
                  <div className="text-sm mb-2">
                    <span className="font-medium text-gray-700">你的要点：</span>
                    <span className="text-gray-500">{userAns.trim() || '（未提交）'}</span>
                  </div>
                  <div className="mt-2 pt-3 border-t border-gray-100">
                    <div className="text-xs font-medium text-purple-700 mb-1">📌 参考答案</div>
                    <div className="text-xs text-gray-700 mb-2">
                      <span className="font-medium">参考框架：</span>{e.reference.framework}
                    </div>
                    <div className="text-xs text-gray-700">
                      <span className="font-medium">评分要点：</span>
                      <ul className="list-disc pl-4 mt-1 space-y-0.5">
                        {e.reference.key_points.map((kp) => (
                          <li key={kp}>{kp}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* 底部按钮 —— 区分 real / mock */}
      <div className="flex gap-3">
        <button
          onClick={() => navigate(homeRoute)}
          className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-sm"
        >
          返回{isMock ? '模拟' : '真题'}列表
        </button>
        <button
          onClick={() => navigate(redoRoute)}
          className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm"
        >
          再做一遍
        </button>
      </div>
    </div>
  )
}

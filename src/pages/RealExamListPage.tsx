import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { loadRealExams, getLatestExamRecord } from '@/engine/realExam'

const YEAR_CHOICES = ['全部', '2026', '2025', '2024', '2023', '2022', '2021', '2020']

function SyllabusBadge({ v }: { v?: string }) {
  if (!v) return null
  const color = v === 'v4' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
  return <span className={`text-[10px] px-1.5 py-0.5 rounded ${color} font-medium`}>{v}</span>
}
function CompletenessBadge({ c }: { c?: string }) {
  if (!c) return null
  const map: Record<string, string> = {
    full_recall: 'bg-blue-100 text-blue-700',
    representative: 'bg-slate-100 text-slate-600',
    curated: 'bg-gray-100 text-gray-500',
  }
  const label = { full_recall: '逐字还原', representative: '代表性整理', curated: '结构化示例' }[c] ?? c
  return <span className={`text-[10px] px-1.5 py-0.5 rounded ${map[c] ?? 'bg-gray-100'} font-medium`}>{label}</span>
}

export default function RealExamListPage() {
  const exams = loadRealExams()
  const [yearFilter, setYearFilter] = useState('全部')

  const filtered = useMemo(() => {
    if (yearFilter === '全部') return exams
    return exams.filter((e) => e.year === Number(yearFilter))
  }, [exams, yearFilter])

  // 按年份倒序分组
  const grouped = useMemo(() => {
    const map = new Map<number, typeof exams>()
    for (const e of filtered) {
      const y = e.year ?? 0
      if (!map.has(y)) map.set(y, [])
      map.get(y)!.push(e)
    }
    // 组内按 examId 倒序（下半年优先）
    for (const arr of map.values()) arr.sort((a, b) => b.examId.localeCompare(a.examId))
    return Array.from(map.entries()).sort((a, b) => b[0] - a[0])
  }, [filtered])

  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-xl font-bold text-gray-900">📝 真题考试（2020–2026）</h2>
        <span className="text-xs text-gray-500">共 {exams.length} 套 · 分年训练</span>
      </div>

      {/* 年份筛选 */}
      <div className="flex flex-wrap gap-2 mb-5">
        {YEAR_CHOICES.map((y) => (
          <button
            key={y}
            onClick={() => setYearFilter(y)}
            className={`text-xs px-3 py-1.5 rounded-full border transition-all ${
              yearFilter === y
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                : 'bg-white text-gray-600 border-gray-200 hover:border-indigo-300'
            }`}
          >
            {y}
          </button>
        ))}
      </div>

      {grouped.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 text-center">
          <p className="text-gray-500">该年份暂无真题套题</p>
        </div>
      ) : (
        grouped.map(([year, arr]) => (
          <section key={year} className="mb-8">
            <div className="flex items-baseline gap-3 mb-3">
              <h3 className="text-base font-bold text-gray-800">{year === 0 ? '待分类' : `${year} 年`}</h3>
              <span className="text-xs text-gray-400">{arr.length} 套</span>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {arr.map((exam) => {
                const latest = getLatestExamRecord(exam.examId)
                const noQuestions = exam.sectionSummary.choice === 0 && exam.sectionSummary.case === 0 && exam.sectionSummary.essay === 0
                return (
                  <Link
                    key={exam.examId}
                    to={`/exam/real/${exam.examId}`}
                    className={`block bg-white rounded-xl shadow-sm border p-5 transition-all ${
                      noQuestions
                        ? 'border-dashed border-gray-300 opacity-70 cursor-default'
                        : 'border-gray-200 hover:shadow-md hover:border-indigo-300'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <h3 className="font-bold text-gray-900">{exam.title}</h3>
                      <span className="text-xs px-2 py-0.5 rounded bg-indigo-100 text-indigo-700 font-mono">
                        {exam.examId}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 mb-3">
                      <SyllabusBadge v={exam.syllabus_version} />
                      <CompletenessBadge c={exam.completeness} />
                    </div>

                    <div className="flex gap-3 text-xs text-gray-500 mb-3">
                      <span>{exam.sectionSummary.choice} 选择</span>
                      <span>·</span>
                      <span>{exam.sectionSummary.case} 案例</span>
                      <span>·</span>
                      <span>{exam.sectionSummary.essay} 论文</span>
                      <span className="ml-auto">参考 360 分钟</span>
                    </div>

                    {exam.note && (
                      <p className="text-[11px] text-gray-400 mb-2 leading-relaxed">
                        📌 {exam.note}
                      </p>
                    )}

                    <p className="text-[10px] text-orange-500 mb-2 leading-relaxed font-medium">
                      ⚠️ 本套为 AI 生成的代表性训练题，非官方原卷逐字还原，用于知识点训练
                    </p>

                    {noQuestions ? (
                      <div className="text-xs text-gray-400 bg-gray-50 rounded p-2">题目待补充 · 结构已建立</div>
                    ) : latest ? (
                      <div className="text-xs text-gray-600 bg-gray-50 rounded p-2">
                        上次交卷：{latest.submittedAt.slice(0, 10)} · 选择 {latest.score.choice.correct}/{latest.score.choice.total}
                        {latest.score.case.answered ? ' · 案例已答' : ''}
                        {latest.score.essay.submitted ? ' · 论文已提交' : ''}
                      </div>
                    ) : (
                      <div className="text-xs text-gray-400 bg-gray-50 rounded p-2">未作答</div>
                    )}

                    <div className="mt-3 text-sm font-medium text-indigo-600">开始作答 →</div>
                  </Link>
                )
              })}
            </div>
          </section>
        ))
      )}
    </div>
  )
}

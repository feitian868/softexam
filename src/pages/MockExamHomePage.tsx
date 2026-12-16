import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  generateMockExam,
  listMockExams,
  getAvailableCounts,
  type MockExamMeta,
} from '@/engine/mockExam'

function formatDate(iso: string): string {
  try {
    const d = new Date(iso)
    const pad = (n: number) => n.toString().padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  } catch { return iso }
}

export default function MockExamHomePage() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const list = listMockExams()
  const counts = getAvailableCounts()

  function handleGenerate() {
    setLoading(true)
    try {
      const exam = generateMockExam()
      navigate(`/exam/mock/${exam.mockId}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-gray-900">🎯 模拟考试</h2>
        <Link to="/exam/real" className="text-xs text-indigo-600 hover:underline">→ 真题专区</Link>
      </div>

      {/* 说明卡 */}
      <section className="bg-gradient-to-r from-indigo-50 to-purple-50 rounded-xl border border-indigo-100 p-5">
        <h3 className="font-bold text-gray-900 mb-1">按章节权重 + 真题样式 · 随机组卷</h3>
        <p className="text-sm text-gray-600 mb-3">系统从现有题库中按章节权重自动组卷，用于考前模拟。每次点击生成新的模拟卷，题目随机、案例随机、论文主题随机。</p>
        <div className="flex flex-wrap gap-3 text-xs text-gray-600 mb-4">
          <span className="px-2 py-0.5 bg-white rounded border border-gray-200">可用选择题 {counts.choice} 题（目标 {counts.choiceTarget}）</span>
          <span className="px-2 py-0.5 bg-white rounded border border-gray-200">案例 {counts.case} 题</span>
          <span className="px-2 py-0.5 bg-white rounded border border-gray-200">论文主题 {counts.essay} 个</span>
        </div>
        <button
          onClick={handleGenerate}
          disabled={loading}
          className="px-6 py-2.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed font-medium text-sm shadow-sm"
        >
          {loading ? '生成中…' : '🎲 生成模拟考试'}
        </button>
      </section>

      {/* 历史 */}
      <section>
        <h3 className="font-bold text-gray-900 mb-2">📁 历史模拟卷</h3>
        {list.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 p-6 text-center text-sm text-gray-400">
            暂无模拟记录，点击上方按钮生成第一套模拟卷
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {list.map((m: MockExamMeta) => (
              <button
                key={m.mockId}
                onClick={() => navigate(m.status === 'submitted' ? `/exam/result/${m.mockId}` : `/exam/mock/${m.mockId}`)}
                className="block w-full text-left bg-white rounded-xl shadow-sm border border-gray-200 hover:shadow-md hover:border-indigo-300 transition-all p-4"
              >
                <div className="flex items-start justify-between mb-1">
                  <span className="font-mono text-xs text-gray-500">{m.mockId}</span>
                  <span className={`text-xs px-2 py-0.5 rounded ${m.status === 'submitted' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                    {m.status === 'submitted' ? '已完成' : '进行中'}
                  </span>
                </div>
                <div className="text-xs text-gray-600 mb-2">
                  {m.choiceCount} 选择 · {m.caseCount} 案例 · {m.essayCount} 论文
                </div>
                <div className="flex justify-between text-xs text-gray-400">
                  <span>{formatDate(m.createdAt)}</span>
                  {m.lastScore && m.status === 'submitted' ? (
                    <span className="text-indigo-600 font-medium">选择 {m.lastScore.choice.correct}/{m.lastScore.choice.total}</span>
                  ) : null}
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

import { useEffect, useState, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import * as store from '@/storage/localStore'
import type { ProjectCard } from '@/engine/essayEngine'

const SEVEN_FIELDS: { key: keyof ProjectCard; label: string; placeholder: string }[] = [
  { key: 'industry', label: '行业/领域', placeholder: '如：金融、电信、政务、制造业…' },
  { key: 'systemName', label: '项目名称', placeholder: '如：银联支付清算系统' },
  { key: 'budget', label: '预算金额', placeholder: '如：500 万、2000 万…' },
  { key: 'duration', label: '工期', placeholder: '如：12 个月、18 个月…' },
  { key: 'teamSize', label: '团队规模', placeholder: '如：30 人、50 人…' },
  { key: 'role', label: '本人角色', placeholder: '如：项目经理、需求分析师…' },
  { key: 'problems', label: '真实问题（2-3 条）', placeholder: '每条一行：\n范围蔓延、需求变更频繁……' },
]

const COMPLETED_LABELS = [
  '系统名称明确',
  '预算已填',
  '工期已填',
  '团队规模已填',
  '本人角色明确',
  '行业明确',
  '真实问题 ≥ 2 条',
]

function loadCard(): ProjectCard {
  const saved = store.get<Partial<ProjectCard> | null>('project_card', null)
  return {
    industry: '',
    systemName: '',
    budget: '',
    duration: '',
    teamSize: '',
    role: '',
    problems: [],
    completed: [false, false, false, false, false, false, false],
    ...(saved ?? {}),
  }
}

function computeCompleted(card: ProjectCard): boolean[] {
  return [
    !!card.systemName.trim(),
    !!card.budget.trim(),
    !!card.duration.trim(),
    !!card.teamSize.trim(),
    !!card.role.trim(),
    !!card.industry.trim(),
    (card.problems.length >= 2 || (card.problems.length === 1 && card.problems[0].trim().split(/\r?\n/).length >= 2)),
  ]
}

function cardFromValue(values: Record<string, string>): ProjectCard {
  const problems = (values.problems ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  const base: ProjectCard = {
    industry: values.industry ?? '',
    systemName: values.systemName ?? '',
    budget: values.budget ?? '',
    duration: values.duration ?? '',
    teamSize: values.teamSize ?? '',
    role: values.role ?? '',
    problems,
    completed: [],
  }
  base.completed = computeCompleted(base)
  return base
}

export default function ProjectCardPage() {
  const navigate = useNavigate()
  const initialCard = loadCard()
  const [values, setValues] = useState<Record<string, string>>(() => ({
    industry: initialCard.industry,
    systemName: initialCard.systemName,
    budget: initialCard.budget,
    duration: initialCard.duration,
    teamSize: initialCard.teamSize,
    role: initialCard.role,
    problems: initialCard.problems.join('\n'),
  }))
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const saveTimer = useRef<number | null>(null)

  // 1s debounce 自动保存
  useEffect(() => {
    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => {
      const card = cardFromValue(values)
      store.set('project_card', card)
      setSavedAt(new Date().toLocaleTimeString('zh-CN', { hour12: false }))
    }, 800)
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current)
    }
  }, [values])

  const card = cardFromValue(values)
  const doneCount = card.completed.filter(Boolean).length

  return (
    <div className="space-y-4 max-w-2xl">
      <div className="flex items-center gap-2 text-sm">
        <Link to="/essay" className="text-indigo-600 hover:underline">← 论文首页</Link>
      </div>

      {/* 完成度卡 */}
      <section className={`rounded-xl border p-5 ${
        doneCount === 7 ? 'bg-green-50 border-green-200'
        : doneCount >= 4 ? 'bg-amber-50 border-amber-200'
        : 'bg-white border-gray-200'
      }`}>
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-bold text-gray-900">💼 项目卡片</h2>
          <div className="text-sm font-medium">
            完成 <span className={doneCount === 7 ? 'text-green-600' : 'text-amber-600'}>{doneCount}</span> / 7
          </div>
        </div>
        <div className="h-2 w-full bg-white rounded-full overflow-hidden mb-3">
          <div
            className={`h-full transition-all ${doneCount === 7 ? 'bg-green-500' : 'bg-indigo-500'}`}
            style={{ width: `${(doneCount / 7) * 100}%` }}
          />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {COMPLETED_LABELS.map((label, i) => (
            <span key={i} className={card.completed[i] ? 'text-green-700' : 'text-gray-400'}>
              {card.completed[i] ? '✓' : '○'} {label}
            </span>
          ))}
        </div>
        <div className="text-[11px] text-gray-400 mt-2">
          填写后论文自检会启用"背景自洽性红线"（检查正文是否提及项目名称）
        </div>
        {savedAt && (
          <div className="text-[11px] text-indigo-600 mt-1">已自动保存 {savedAt}</div>
        )}
      </section>

      {/* 表单 */}
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 space-y-4">
        {SEVEN_FIELDS.map((f) => {
          const isMulti = f.key === 'problems'
          return (
            <div key={f.key}>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {f.label}
              </label>
              {isMulti ? (
                <textarea
                  className="w-full min-h-[100px] p-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-300 text-sm"
                  placeholder={f.placeholder}
                  value={values.problems}
                  onChange={(e) => setValues((p) => ({ ...p, problems: e.target.value }))}
                />
              ) : (
                <input
                  type="text"
                  className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-300 text-sm"
                  placeholder={f.placeholder}
                  value={values[f.key as string]}
                  onChange={(e) => setValues((p) => ({ ...p, [f.key as string]: e.target.value }))}
                />
              )}
            </div>
          )
        })}
        <div className="flex gap-2 pt-2">
          <Link to="/essay" className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium">
            去写论文 →
          </Link>
          <button
            onClick={() => {
              if (confirm('确认清空项目卡片？')) {
                store.set('project_card', null)
                location.reload()
              }
            }}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-sm"
          >
            清空
          </button>
        </div>
      </section>
    </div>
  )
}

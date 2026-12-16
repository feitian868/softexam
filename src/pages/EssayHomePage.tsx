import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import * as store from '@/storage/localStore'
import type { EssayCheckResult } from '@/engine/essayEngine'

/**
 * 独立论文草稿结构（localStorage['essay_drafts']）
 * 同时也是 mockExam 论文草稿的超集
 */
export interface EssayDraft {
  draftId: string
  mockExamId?: string
  essayId: string
  title: string
  reference?: { framework: string; key_points: string[] }   // local 草稿可带，mock 草稿从卷里取
  content: string
  createdAt: string
  updatedAt: string
  lastCheck?: EssayCheckResult
}

function getDrafts(): EssayDraft[] {
  return store.get<EssayDraft[]>('essay_drafts', [])
}
function setDrafts(ds: EssayDraft[]): void {
  store.set('essay_drafts', ds)
}

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso)
    const pad = (n: number) => n.toString().padStart(2, '0')
    return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  } catch { return iso }
}

export default function EssayHomePage() {
  const navigate = useNavigate()
  const [drafts, setDrafts] = useState<EssayDraft[]>(() => getDrafts().sort(
    (a, b) => b.updatedAt.localeCompare(a.updatedAt)
  ))
  const [deleting, setDeleting] = useState<EssayDraft | null>(null)

  function handleNew() {
    const now = new Date().toISOString()
    const idx = drafts.length + 1
    const title = `论文草稿 ${idx}`
    const draft: EssayDraft = {
      draftId: `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      essayId: `local-${Date.now().toString(36)}`,
      title,
      reference: {
        framework: '摘要→背景→规划→执行→监控→总结→展望',
        key_points: ['范围基准', '变更控制流程', 'WBS 分解原则'],
      },
      content: '',
      createdAt: now,
      updatedAt: now,
    }
    const all = [draft, ...drafts]
    setDrafts(all)
    setDrafts(all)
    // ★ 写 localStorage（直接写，避免 React state 还未 flush）
    store.set('essay_drafts', all)
    navigate(`/essay/write/local/${draft.draftId}`)
  }

  function handleDelete(draft: EssayDraft) {
    setDeleting(draft)
  }
  function confirmDelete() {
    if (!deleting) return
    const all = drafts.filter((d) => d.draftId !== deleting.draftId)
    setDrafts(all)
    setDrafts(all)
    setDeleting(null)
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-gray-900">📗 论文写作</h2>
        <Link to="/" className="text-xs text-gray-400 hover:text-gray-600">← 回到今日</Link>
      </div>

      {/* 顶部操作卡 */}
      <section className="bg-gradient-to-r from-purple-50 to-indigo-50 rounded-xl border border-purple-100 p-5">
        <div className="flex flex-wrap gap-2 mb-3">
          <Link
            to="/essay/card"
            className="px-4 py-2 bg-white border border-purple-200 text-purple-700 rounded-lg hover:bg-purple-50 text-sm font-medium shadow-sm"
          >
            💼 填写项目卡片
          </Link>
          <button
            onClick={handleNew}
            className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 text-sm font-medium shadow-sm"
          >
            ✍️ 新建论文
          </button>
          <Link
            to="/exam/mock"
            className="px-4 py-2 text-gray-600 hover:text-indigo-600 text-sm"
          >
            从模拟卷打开已有论文 →
          </Link>
        </div>
        <p className="text-xs text-gray-600">
          填写项目卡片后，论文自检会自动启用"背景自洽性红线"检查正文是否提及项目名称。
          每次编辑自动保存到浏览器本地，导出 JSON 可备份全部草稿。
        </p>
      </section>

      {/* 草稿列表 */}
      <section>
        <h3 className="font-bold text-gray-900 mb-2">📁 草稿（{drafts.length}）</h3>
        {drafts.length === 0 ? (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 text-center text-sm text-gray-400">
            <div className="text-3xl mb-2">📄</div>
            还没有论文草稿，点击上方"✍️ 新建论文"开始
          </div>
        ) : (
          <div className="space-y-2">
            {drafts.map((d) => (
              <div
                key={d.draftId}
                className="bg-white rounded-xl shadow-sm border border-gray-200 hover:border-indigo-300 transition-all p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0 cursor-pointer" onClick={() => navigate(`/essay/write/local/${d.draftId}`)}>
                    <div className="flex items-center gap-2 mb-1">
                      <h4 className="font-semibold text-gray-900 truncate hover:text-indigo-600">{d.title}</h4>
                      {d.mockExamId && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700">
                          来自模拟卷
                        </span>
                      )}
                      {d.content.length === 0 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-500">草稿</span>
                      )}
                    </div>
                    <div className="text-xs text-gray-500 mb-2 truncate">
                      {d.content.slice(0, 80) || '（空草稿，点击开始写）'}
                    </div>
                    <div className="flex gap-3 text-[11px] text-gray-400">
                      <span>字数 <span className="text-gray-600 font-medium">{d.content.length}</span></span>
                      {d.lastCheck && (
                        <span>自检 <span className={`font-medium ${
                          d.lastCheck.grade === 'excellent' ? 'text-green-600' :
                          d.lastCheck.grade === 'good' ? 'text-blue-600' :
                          d.lastCheck.grade === 'pass' ? 'text-amber-600' : 'text-red-600'
                        }`}>{d.lastCheck.totalScore}/100</span></span>
                      )}
                      <span>更新 {formatShortDate(d.updatedAt)}</span>
                    </div>
                  </div>
                  <div className="flex gap-1 flex-shrink-0">
                    <button
                      onClick={() => navigate(`/essay/write/local/${d.draftId}`)}
                      className="px-2.5 py-1 bg-indigo-600 text-white rounded text-xs hover:bg-indigo-700"
                    >
                      继续编辑
                    </button>
                    <button
                      onClick={() => handleDelete(d)}
                      className="px-2.5 py-1 bg-gray-100 text-gray-600 rounded text-xs hover:bg-red-100 hover:text-red-600"
                    >
                      删除
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 删除确认模态（不用 window.confirm） */}
      {deleting && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl p-5 w-80">
            <h3 className="font-bold text-gray-900 mb-2">确认删除？</h3>
            <p className="text-sm text-gray-600 mb-4">
              草稿「{deleting.title}」将被永久删除，此操作不可恢复。
            </p>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setDeleting(null)}
                className="px-3 py-1.5 bg-gray-100 rounded text-sm"
              >
                取消
              </button>
              <button
                onClick={confirmDelete}
                className="px-3 py-1.5 bg-red-600 text-white rounded text-sm hover:bg-red-700"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getChapterById } from '@/dataLoader'
import {
  getChapterStage,
  getDailyChapterPractice,
  getChapterComprehensive,
  getFirstIncompleteChapterId,
  type ChapterStage,
} from '@/engine/chapterPractice'
import { getDueCards } from '@/srs/scheduler'
import { getWrongStats } from '@/engine/wrongBook'
import * as store from '@/storage/localStore'
import { downloadExport, triggerImport, type ImportResult } from '@/engine/dataIO'

const STAGE_LABEL: Record<ChapterStage, string> = {
  basic: '基础练习',
  real: '章节真题',
  comprehensive: '章节综合',
  done: '已完成',
}

export default function TodayPage() {
  // ============ 区块一：到期复习队列 ============
  const dueCards = getDueCards()
  const groupByModule: Record<string, typeof dueCards> = {}
  for (const c of dueCards) {
    const mod = c.module === 'choice' ? '选择题' : c.module === 'case' ? '案例找茬' : '计算题'
    if (!groupByModule[mod]) groupByModule[mod] = []
    groupByModule[mod].push(c)
  }

  // ============ 区块二：今日章节学习 ============
  const todayChapterId = getFirstIncompleteChapterId()
  const allDone = todayChapterId === null
  const todayChapter = todayChapterId ? getChapterById(todayChapterId) : null
  const todayStage: ChapterStage = todayChapterId ? getChapterStage(todayChapterId) : 'done'

  const practiceInfo = todayChapterId
    ? getDailyChapterPractice(todayChapterId)
    : { basic: [], real: [] }
  const compInfo = todayChapterId ? getChapterComprehensive(todayChapterId) : []

  const todayTasks: { label: string; count: number; target: string; btnLabel: string; enabled: boolean }[] = []
  if (allDone) {
    // 全部章节 done
  } else if (todayChapter) {
    if (todayStage === 'basic') {
      todayTasks.push({
        label: '今日章节练习',
        count: practiceInfo.basic.length,
        target: `/chapters/${todayChapter.id}/practice/basic`,
        btnLabel: '开始练习',
        enabled: true,
      })
    } else if (todayStage === 'real') {
      todayTasks.push({
        label: '今日章节练习（基础重做）',
        count: practiceInfo.basic.length,
        target: `/chapters/${todayChapter.id}/practice/basic`,
        btnLabel: '开始练习',
        enabled: true,
      })
      todayTasks.push({
        label: '今日章节真题',
        count: practiceInfo.real.length,
        target: `/chapters/${todayChapter.id}/practice/real`,
        btnLabel: '开始真题',
        enabled: true,
      })
    } else if (todayStage === 'comprehensive') {
      todayTasks.push({
        label: '章节综合题',
        count: compInfo.length,
        target: `/chapters/${todayChapter.id}/practice/comprehensive`,
        btnLabel: '开始综合题',
        enabled: true,
      })
    }
  }

  // ============ 区块三：论文进度占位 ============
  const projectCardRaw = store.get<{ completed?: boolean[] } | null>('project_card', null) ?? null
  const pcDone = projectCardRaw?.completed?.filter(Boolean).length ?? 0
  const pcTotal = 7

  // ============ 区块四：数据管理 ============
  const [importMsg, setImportMsg] = useState<string | null>(null)

  async function handleExport() {
    downloadExport()
  }
  async function handleImport() {
    try {
      const r: ImportResult = await triggerImport()
      setImportMsg(`✅ 导入完成：成功 ${r.loaded}/${r.total} 项（跳过 ${r.skipped}）。建议刷新页面以加载新数据。`)
    } catch (e: any) {
      setImportMsg(`❌ 导入失败：${e?.message ?? e}`)
    }
  }

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-bold text-gray-900">📅 今日学习</h2>

      {/* 区块一：到期复习队列 */}
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <h3 className="font-bold text-gray-900 mb-3 flex items-center gap-2">
          <span>🔁 到期复习</span>
          {dueCards.length > 0 && (
            <span className="text-xs px-2 py-0.5 rounded bg-orange-100 text-orange-700">
              {dueCards.length} 张到期
            </span>
          )}
        </h3>
        {dueCards.length === 0 ? (
          <div className="text-sm text-gray-500 py-3">
            ✨ 今日无到期复习，继续保持
          </div>
        ) : (
          <div className="space-y-3">
            {Object.entries(groupByModule).map(([mod, cards]) => (
              <div key={mod} className="border-l-4 border-indigo-200 pl-3">
                <div className="font-medium text-sm text-gray-800 mb-1">
                  {mod} <span className="text-xs text-gray-500">({cards.length})</span>
                </div>
                <ul className="text-xs text-gray-500 space-y-0.5">
                  {cards.slice(0, 3).map((c) => (
                    <li key={c.id}>• {c.id} <span className="text-gray-400">({c.lastVerdict})</span></li>
                  ))}
                  {cards.length > 3 && <li className="text-gray-400">…及其他 {cards.length - 3} 道</li>}
                </ul>
              </div>
            ))}
          </div>
        )}
        {dueCards.length > 0 ? (
          <Link
            to="/review"
            className="mt-4 inline-block px-4 py-1.5 bg-indigo-600 text-white rounded text-sm hover:bg-indigo-700"
          >
            开始复习 →
          </Link>
        ) : (
          <button
            disabled
            className="mt-4 inline-block px-4 py-1.5 bg-gray-100 text-gray-400 rounded text-sm cursor-not-allowed"
            title="今日无到期卡片"
          >
            开始复习（无到期）
          </button>
        )}
      </section>

      {/* 区块一点五：错题本入口 */}
      {(() => {
        const wStats = getWrongStats()
        if (wStats.total === 0) return null
        return (
          <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
            <h3 className="font-bold text-gray-900 mb-2 flex items-center gap-2">
              📒 错题本
              {wStats.unmastered > 0 && (
                <span className="text-xs px-2 py-0.5 rounded bg-red-100 text-red-700">
                  {wStats.unmastered} 未掌握
                </span>
              )}
            </h3>
            <p className="text-xs text-gray-500 mb-3">
              共 {wStats.total} 道错题 · 选择 {wStats.byModule.choice} / 案例 {wStats.byModule.case} · 章节分布 {Object.keys(wStats.byChapter).length} 个
            </p>
            <Link
              to="/wrong"
              className="inline-block px-4 py-1.5 bg-red-500 text-white rounded text-sm hover:bg-red-600"
            >
              去错题本重做 →
            </Link>
          </section>
        )
      })()}

      {/* 区块二：今日章节学习 */}
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <h3 className="font-bold text-gray-900 mb-3">📚 今日章节学习</h3>
        {allDone ? (
          <div className="text-sm text-gray-500">
            🎉 所有 24 章已学完！可自由选择章节复习。
          </div>
        ) : todayChapter ? (
          <>
            <div className="text-sm text-gray-600 mb-3">
              今日目标：<span className="font-bold text-indigo-700">{todayChapter.title}</span>
              <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-gray-100">
                当前阶段：{STAGE_LABEL[todayStage]}
              </span>
            </div>
            <div className="space-y-2">
              {todayTasks.map((t) => (
                <Link
                  key={t.label}
                  to={t.target}
                  className="flex items-center justify-between p-3 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-all cursor-pointer"
                >
                  <div>
                    <div className="font-medium text-gray-800">{t.label}</div>
                    <div className="text-xs text-gray-500 mt-0.5">{t.count} 题</div>
                  </div>
                  <div className="px-3 py-1.5 bg-indigo-600 text-white rounded text-sm">
                    {t.btnLabel} →
                  </div>
                </Link>
              ))}
            </div>
            {todayStage !== 'done' && (
              <Link
                to={`/chapters/${todayChapter.id}`}
                className="text-xs text-gray-500 hover:text-indigo-600 mt-3 inline-block"
              >
                查看章节详情 →
              </Link>
            )}
          </>
        ) : null}
        <div className="mt-3 pt-3 border-t border-gray-100">
          <Link to="/chapters" className="text-xs text-indigo-600 hover:underline">
            🔀 选择其他章节 →
          </Link>
        </div>
      </section>

      {/* 区块三：论文进度占位 */}
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <h3 className="font-bold text-gray-900 mb-3">✍️ 论文进度</h3>
        <div className="text-sm text-gray-600 mb-3">
          项目卡片完成度：{pcDone}/{pcTotal}
        </div>
        <div className="h-2 bg-gray-100 rounded-full overflow-hidden mb-2">
          <div
            className="h-full bg-amber-500"
            style={{ width: `${(pcDone / pcTotal) * 100}%` }}
          />
        </div>
        <p className="text-xs text-gray-400">
          论文完整表单待 M5 里程碑开放，本占位用于展示项目卡片完成度。
        </p>
      </section>

      {/* 区块四：数据管理 */}
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <h3 className="font-bold text-gray-900 mb-3">📦 数据管理</h3>
        <p className="text-xs text-gray-500 mb-3">
          所有学习数据（章节进度、真题/模拟记录、FSRS 错题队列、论文草稿）都存储在当前浏览器中。
          建议定期导出备份，或在更换设备时导入恢复。
        </p>
        <div className="flex gap-2">
          <button
            onClick={handleExport}
            className="px-3 py-1.5 bg-indigo-600 text-white rounded text-xs hover:bg-indigo-700"
          >
            ⬇️ 导出全部数据（JSON）
          </button>
          <button
            onClick={handleImport}
            className="px-3 py-1.5 bg-green-600 text-white rounded text-xs hover:bg-green-700"
          >
            ⬆️ 从文件导入
          </button>
          <button
            onClick={() => {
              if (confirm('⚠️ 确认清空所有学习数据？此操作不可撤销。')) {
                store.clearAll()
                location.reload()
              }
            }}
            className="px-3 py-1.5 bg-gray-100 text-gray-700 rounded text-xs hover:bg-gray-200"
          >
            清空全部
          </button>
        </div>
        {importMsg && (
          <div className="mt-3 text-xs text-gray-600 bg-gray-50 p-2 rounded">{importMsg}</div>
        )}
      </section>
    </div>
  )
}

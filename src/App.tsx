import { Routes, Route, Link, useLocation } from 'react-router-dom'
import CasePracticePage from './pages/CasePracticePage'
import ChapterListPage from './pages/ChapterListPage'
import ChapterDetailPage from './pages/ChapterDetailPage'
import ChapterPracticePage from './pages/ChapterPracticePage'
import TodayPage from './pages/TodayPage'
import RealExamListPage from './pages/RealExamListPage'
import RealExamPage from './pages/RealExamPage'
import ExamResultPage from './pages/ExamResultPage'
import MockExamHomePage from './pages/MockExamHomePage'
import MockExamPage from './pages/MockExamPage'
import ReviewPage from './pages/ReviewPage'
import EssayFormPage from './pages/EssayFormPage'
import EssayHomePage from './pages/EssayHomePage'
import ProjectCardPage from './pages/ProjectCardPage'
import WrongBookPage from './pages/WrongBookPage'

export default function App() {
  const loc = useLocation()

  return (
    <div className="min-h-screen">
      <header className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white py-4 px-6 shadow-md">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <Link to="/" className="text-xl font-bold hover:opacity-90">
            软考高项备考
          </Link>
          <nav className="flex gap-3 text-sm">
            <Link
              to="/"
              className={`px-3 py-1.5 rounded-lg transition ${
                loc.pathname === '/' ? 'bg-white/20' : 'hover:bg-white/10'
              }`}
            >
              🏠 今日
            </Link>
            <Link
              to="/chapters"
              className={`px-3 py-1.5 rounded-lg transition ${
                loc.pathname.startsWith('/chapters')
                  ? 'bg-white/20'
                  : 'hover:bg-white/10'
              }`}
            >
              📚 章节
            </Link>
            <Link
              to="/case"
              className={`px-3 py-1.5 rounded-lg transition ${
                loc.pathname.startsWith('/case') ? 'bg-white/20' : 'hover:bg-white/10'
              }`}
            >
              📝 案例找茬
            </Link>
            <Link
              to="/exam/real"
              className={`px-3 py-1.5 rounded-lg transition ${
                loc.pathname.startsWith('/exam/real') ? 'bg-white/20' : 'hover:bg-white/10'
              }`}
            >
              📋 真题
            </Link>
            <Link
              to="/exam/mock"
              className={`px-3 py-1.5 rounded-lg transition ${
                loc.pathname.startsWith('/exam/mock') ? 'bg-white/20' : 'hover:bg-white/10'
              }`}
            >
              🎯 模拟
            </Link>
            <Link
              to="/essay"
              className={`px-3 py-1.5 rounded-lg transition ${
                loc.pathname.startsWith('/essay') ? 'bg-white/20' : 'hover:bg-white/10'
              }`}
            >
              📗 论文
            </Link>
            <Link
              to="/wrong"
              className={`px-3 py-1.5 rounded-lg transition ${
                loc.pathname.startsWith('/wrong') ? 'bg-white/20' : 'hover:bg-white/10'
              }`}
            >
              📒 错题本
            </Link>
          </nav>
        </div>
      </header>
      <main className="max-w-4xl mx-auto p-4">
        <Routes>
          <Route path="/" element={<TodayPage />} />
          {/* M1 原有路由 */}
          <Route path="/case" element={<CasePracticePage />} />
          <Route path="/case/:questionId" element={<CasePracticePage />} />
          {/* M2a/M2b 章节路由 */}
          <Route path="/chapters" element={<ChapterListPage />} />
          <Route path="/chapters/:id" element={<ChapterDetailPage />} />
          <Route path="/chapters/:id/practice/:stage" element={<ChapterPracticePage />} />
          {/* 兼容 M2a 旧路由 */}
          <Route path="/chapters/:id/practice/basic" element={<ChapterPracticePage />} />
          {/* M3a 真题路由 */}
          <Route path="/exam/real" element={<RealExamListPage />} />
          <Route path="/exam/real/:examId" element={<RealExamPage />} />
          {/* M3b 模拟路由 */}
          <Route path="/exam/mock" element={<MockExamHomePage />} />
          <Route path="/exam/mock/:mockId" element={<MockExamPage />} />
          {/* 结果页：统一入口，ExamResultPage 内部按 mock- 前缀分支 */}
          <Route path="/exam/result/:examId" element={<ExamResultPage />} />
          {/* M4: ReviewPage —— FSRS 到期题复习队列 */}
          <Route path="/review" element={<ReviewPage />} />
          {/* M5: 论文独立入口 + 项目卡片 */}
          <Route path="/essay" element={<EssayHomePage />} />
          <Route path="/essay/card" element={<ProjectCardPage />} />
          {/* 论文编辑器：mock 卷 / 本地草稿 两种路径 */}
          <Route path="/essay/write/:mockExamId/:essayId" element={<EssayFormPage />} />
          {/* 错题本专区 */}
          <Route path="/wrong" element={<WrongBookPage />} />
        </Routes>
      </main>
      <footer className="text-center text-xs text-gray-400 py-6">
        数据仅存储于本机浏览器 · 纯前端无后端
      </footer>
    </div>
  )
}

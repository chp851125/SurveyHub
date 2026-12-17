import { lazy, Suspense } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import AppLayout from '../components/AppLayout'
import AdminAuditPage from '../pages/AdminAuditPage'
import AdminUsersPage from '../pages/AdminUsersPage'
import ForbiddenPage from '../pages/ForbiddenPage'
import HomePage from '../pages/HomePage'
import LoginPage from '../pages/LoginPage'
import MyResponsesPage from '../pages/MyResponsesPage'
import NotFoundPage from '../pages/NotFoundPage'
import SurveyEditPage from '../pages/SurveyEditPage'
import SurveyFillPage from '../pages/SurveyFillPage'
import SurveyPreviewPage from '../pages/SurveyPreviewPage'
import SurveyReportPage from '../pages/SurveyReportPage'
import SurveyResultsPage from '../pages/SurveyResultsPage'
import TemplatesPage from '../pages/TemplatesPage'

// 只在開發模式載入；正式建置時此分支會被移除
const DevCheckPage = import.meta.env.DEV ? lazy(() => import('../pages/DevCheckPage')) : null

export default function AppRouter() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<HomePage />} />
          <Route path="/templates" element={<TemplatesPage />} />
          <Route path="/surveys/:id/edit" element={<SurveyEditPage />} />
          <Route path="/surveys/:id/preview" element={<SurveyPreviewPage />} />
          <Route path="/s/:id" element={<SurveyFillPage />} />
          <Route path="/surveys/:id/results" element={<SurveyResultsPage />} />
          <Route path="/surveys/:id/report" element={<SurveyReportPage />} />
          <Route path="/my" element={<MyResponsesPage />} />
          <Route path="/admin/users" element={<AdminUsersPage />} />
          <Route path="/admin/audit" element={<AdminAuditPage />} />
          {DevCheckPage && (
            <Route
              path="/dev/check"
              element={
                <Suspense fallback={null}>
                  <DevCheckPage />
                </Suspense>
              }
            />
          )}
          <Route path="/403" element={<ForbiddenPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}

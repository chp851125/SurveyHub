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
          <Route path="/403" element={<ForbiddenPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}

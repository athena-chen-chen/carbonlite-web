
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ActivityDataPage } from '../pages/ActivityDataPage';
import { FactorsExperiencePage } from '../pages/FactorsExperiencePage';
import { MetricsSummaryPage } from '../pages/MetricsSummaryPage';
import { UploadPage } from '../pages/UploadPage';
import { AppNav } from '../components/AppNav';
import { FeedbackWidget } from '../components/FeedbackWidget';
import { SentryRouteContext } from '../components/SentryRouteContext';
import { SentryTestErrorButton } from '../components/SentryTestErrorButton';
import ReportingPage from '../pages/ReportingPage';
import CarbonLiteLandingPage from '../pages/LandingPage';
import NotFound from '../pages/NotFound';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import PilotPage from '../pages/PilotPage';
import CalculatorPage from '../pages/CalculatorPage';
import { ProtectedRoute } from '../auth/ProtectedRoute';
import { FeedbackManagementPage } from '../pages/FeedbackManagementPage';
import { AuditLogPage } from '../pages/AuditLogPage';
import { UserActivityPage } from '../pages/UserActivityPage';
import { FactorSourcesPage } from '../pages/FactorSourcesPage';
import { FactorDetailsPage } from '../pages/FactorDetailsPage';
import { AdminRoute } from '../auth/AdminRoute';
import { PilotReviewInstructionsRoute } from '../auth/PilotReviewInstructionsRoute';
import { AnalyticsRouteTracker } from '../components/AnalyticsRouteTracker';
import { GA4RouteTracker } from '../components/GA4RouteTracker';
import { RouteMetadataManager } from '../seo/RouteMetadataManager';
import PrivacyPolicyPage from '../pages/PrivacyPolicyPage';
import TermsOfUsePage from '../pages/TermsOfUsePage';
import AboutPage from '../pages/AboutPage';
import MethodologyPage from '../pages/MethodologyPage';
import DataCollectionGuidePage from '../pages/DataCollectionGuidePage';
import PaidPilotScopePage from '../pages/PaidPilotScopePage';
import ForgotPasswordPage from '../pages/ForgotPasswordPage';
import SetPasswordPage from '../pages/SetPasswordPage';
import PilotReviewersPage from '../pages/PilotReviewersPage';
import PilotReviewInstructionsPage from '../pages/PilotReviewInstructionsPage';
import { OrganizationProfilePage } from '../pages/OrganizationProfilePage';
import {
  INPUT_DATA_ROUTE,
  INPUT_REVIEW_ROUTE,
  LEGACY_UPLOAD_ROUTE,
} from '../constants/routes';

function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ minHeight: '100vh', background: '#fafafa' }}>
      <AppNav />
      <main style={{ padding: '24px 0' }}>{children}</main>
      <FeedbackWidget />
      <SentryTestErrorButton />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <SentryRouteContext />
      <AnalyticsRouteTracker />
      <GA4RouteTracker />
      <RouteMetadataManager />
      <Routes>
        <Route path="/" element={<CarbonLiteLandingPage />} />
        <Route path="/pilot" element={<PilotPage />} />
        <Route path="/calculator" element={<CalculatorPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/set-password" element={<SetPasswordPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/privacy" element={<PrivacyPolicyPage />} />
        <Route path="/terms" element={<TermsOfUsePage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/methodology/:slug" element={<MethodologyPage />} />
        <Route path="/paid-pilot-scope" element={<PaidPilotScopePage />} />

        <Route
          path="/data-records"
          element={
            <ProtectedRoute>
              <AppShell>
                <ActivityDataPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="/data-collection-guide"
          element={
            <ProtectedRoute>
              <AppShell>
                <DataCollectionGuidePage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="/activity-data"
          element={
            <ProtectedRoute>
              <AppShell>
                <ActivityDataPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="/activity-records"
          element={
            <ProtectedRoute>
              <AppShell>
                <ActivityDataPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="/conversion-factors"
          element={
            <ProtectedRoute>
              <AppShell>
                <FactorsExperiencePage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="/metrics-summary"
          element={
            <ProtectedRoute>
              <AppShell>
                <MetricsSummaryPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="/calculation-review"
          element={
            <ProtectedRoute>
              <AppShell>
                <MetricsSummaryPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="/organization-profile"
          element={
            <ProtectedRoute>
              <AppShell>
                <OrganizationProfilePage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path={INPUT_DATA_ROUTE}
          element={
            <ProtectedRoute>
              <AppShell>
                <UploadPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path={INPUT_REVIEW_ROUTE}
          element={<Navigate to={`${INPUT_DATA_ROUTE}?section=review`} replace />}
        />

        <Route
          path={LEGACY_UPLOAD_ROUTE}
          element={
            <ProtectedRoute>
              <AppShell>
                <UploadPage />
              </AppShell>
            </ProtectedRoute>
          }
        />
      
        <Route
          path="/reports"
          element={
            <ProtectedRoute>
              <AppShell>
                <ReportingPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/pilot-reviewers"
          element={
            <ProtectedRoute>
              <AdminRoute>
                <AppShell>
                  <PilotReviewersPage />
                </AppShell>
              </AdminRoute>
            </ProtectedRoute>
          }
        />

        <Route
          path="/pilot-review-instructions"
          element={
            <ProtectedRoute>
              <PilotReviewInstructionsRoute>
                <AppShell>
                  <PilotReviewInstructionsPage />
                </AppShell>
              </PilotReviewInstructionsRoute>
            </ProtectedRoute>
          }
        />

        <Route
          path="/feedback"
          element={
            <ProtectedRoute>
              <AdminRoute>
                <AppShell>
                  <FeedbackManagementPage />
                </AppShell>
              </AdminRoute>
            </ProtectedRoute>
          }
        />

        <Route
          path="/audit-log"
          element={
            <ProtectedRoute>
              <AdminRoute>
                <AppShell>
                  <AuditLogPage />
                </AppShell>
              </AdminRoute>
            </ProtectedRoute>
          }
        />

        <Route
          path="/activity"
          element={
            <ProtectedRoute>
              <AppShell>
                <UserActivityPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="/factor-sources"
          element={
            <ProtectedRoute>
              <AdminRoute>
                <AppShell>
                  <FactorSourcesPage />
                </AppShell>
              </AdminRoute>
            </ProtectedRoute>
          }
        />

        <Route
          path="/factor-details/:factorVersionId"
          element={
            <ProtectedRoute>
              <AdminRoute>
                <AppShell>
                  <FactorDetailsPage />
                </AppShell>
              </AdminRoute>
            </ProtectedRoute>
          }
        />

        <Route
          path="/factors/:factorVersionId"
          element={
            <ProtectedRoute>
              <AdminRoute>
                <AppShell>
                  <FactorDetailsPage />
                </AppShell>
              </AdminRoute>
            </ProtectedRoute>
          }
        />

        <Route
          path="/user-activity"
          element={
            <ProtectedRoute>
              <AdminRoute>
                <AppShell>
                  <UserActivityPage />
                </AppShell>
              </AdminRoute>
            </ProtectedRoute>
          }
        />

        <Route
          path="/reporting"
          element={
            <ProtectedRoute>
              <AppShell>
                <ReportingPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="*"
          element={
            <AppShell>
              <NotFound />
            </AppShell>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}

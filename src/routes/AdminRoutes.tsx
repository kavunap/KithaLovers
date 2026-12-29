import type { RouteObject } from 'react-router-dom';
import AppHeader from '../components/AppHeader';
import {
  AdminDashboardPage,
  AdminModerationPage,
} from '../pages/AdminPages';
import {
  AdminAuditLogsPage,
  AdminDeletionRequestsPage,
} from '../pages/AdminCompliancePages';
import { AdminVerificationsPage } from '../pages/VerificationPages';
import { AdminMembershipPaymentsPage } from '../pages/MembershipPages';
import { AdminReportsPage } from '../pages/AdminReportsPage';
import { AdminMemberManagementPage } from '../pages/AdminMemberManagementPage';
import { AdminMonitoringPage } from '../pages/AdminMonitoringPage';
import { AdminMessageAccessPage } from '../pages/AdminMessageAccessPage';
import { AdminPlatformConfigurationPage } from '../pages/AdminPlatformConfigurationPage';
import { AdminDataManagementPage } from '../pages/AdminDataManagementPage';

function ProtectedAdminModeration() {
  return <AdminModerationPage HeaderComponent={AppHeader} />;
}

/** Administrator-only route definitions, kept separate from member routes. */
const adminRoutes: RouteObject[] = [
  { path: '/admin/dashboard', element: <AdminDashboardPage HeaderComponent={AppHeader} /> },
  { path: '/admin/data-management', element: <AdminDataManagementPage HeaderComponent={AppHeader} /> },
  { path: '/admin/reports', element: <AdminReportsPage HeaderComponent={AppHeader} /> },
  { path: '/admin/monitoring', element: <AdminMonitoringPage HeaderComponent={AppHeader} /> },
  { path: '/admin/membership-payments', element: <AdminMembershipPaymentsPage HeaderComponent={AppHeader} /> },
  { path: '/admin/platform-configuration', element: <AdminPlatformConfigurationPage HeaderComponent={AppHeader} /> },
  { path: '/admin/moderation', element: <ProtectedAdminModeration /> },
  { path: '/admin/message-access', element: <AdminMessageAccessPage HeaderComponent={AppHeader} /> },
  { path: '/admin/users', element: <AdminMemberManagementPage HeaderComponent={AppHeader} /> },
  { path: '/admin/audit-logs', element: <AdminAuditLogsPage HeaderComponent={AppHeader} /> },
  { path: '/admin/deletion-requests', element: <AdminDeletionRequestsPage HeaderComponent={AppHeader} /> },
  { path: '/admin/verifications', element: <AdminVerificationsPage HeaderComponent={AppHeader} /> },
];

export default adminRoutes;

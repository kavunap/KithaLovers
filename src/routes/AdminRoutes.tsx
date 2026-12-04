import type { RouteObject } from 'react-router-dom';
import AppHeader from '../components/AppHeader';
import {
  AdminDashboardPage,
  AdminModerationPage,
  AdminUsersPage,
} from '../pages/AdminPages';
import {
  AdminAuditLogsPage,
  AdminDeletionRequestsPage,
} from '../pages/AdminCompliancePages';
import { AdminVerificationsPage } from '../pages/VerificationPages';
import { AdminMembershipPaymentsPage } from '../pages/MembershipPages';

function ProtectedAdminModeration() {
  return <AdminModerationPage HeaderComponent={AppHeader} />;
}

/** Administrator-only route definitions, kept separate from member routes. */
const adminRoutes: RouteObject[] = [
  { path: '/admin/dashboard', element: <AdminDashboardPage HeaderComponent={AppHeader} /> },
  { path: '/admin/membership-payments', element: <AdminMembershipPaymentsPage HeaderComponent={AppHeader} /> },
  { path: '/admin/moderation', element: <ProtectedAdminModeration /> },
  { path: '/admin/users', element: <AdminUsersPage HeaderComponent={AppHeader} /> },
  { path: '/admin/audit-logs', element: <AdminAuditLogsPage HeaderComponent={AppHeader} /> },
  { path: '/admin/deletion-requests', element: <AdminDeletionRequestsPage HeaderComponent={AppHeader} /> },
  { path: '/admin/verifications', element: <AdminVerificationsPage HeaderComponent={AppHeader} /> },
];

export default adminRoutes;

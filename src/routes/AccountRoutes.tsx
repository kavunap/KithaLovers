import type { RouteObject } from 'react-router-dom';
import AppHeader from '../components/AppHeader';
import { ProtectedSettings, ProtectedAccountSecurity } from '../pages/AccountPages';
import { SafetyCenterPage } from '../pages/SafetyCenterPage';
import { HelpCenterPage } from '../pages/HelpCenterPage';
import { ProfileSetupPage } from '../pages/ProfilePages';
import { NotificationPreferencesPage, NotificationCenterPage } from '../pages/NotificationPages';
import { VerificationPage } from '../pages/VerificationPages';
import { MembershipPage } from '../pages/MembershipPages';

/** Account, profile, safety, notification and membership routes. */
const accountRoutes: RouteObject[] = [
  { path: '/profile-setup', element: <ProfileSetupPage HeaderComponent={AppHeader} /> },
  { path: '/settings', element: <ProtectedSettings HeaderComponent={AppHeader} /> },
  { path: '/notifications', element: <NotificationPreferencesPage HeaderComponent={AppHeader} /> },
  { path: '/notification-center', element: <NotificationCenterPage HeaderComponent={AppHeader} /> },
  { path: '/verification', element: <VerificationPage HeaderComponent={AppHeader} /> },
  { path: '/security', element: <ProtectedAccountSecurity HeaderComponent={AppHeader} /> },
  { path: '/safety', element: <SafetyCenterPage HeaderComponent={AppHeader} /> },
  { path: '/help', element: <HelpCenterPage HeaderComponent={AppHeader} /> },
  { path: '/membership', element: <MembershipPage HeaderComponent={AppHeader} /> },
];

export default accountRoutes;

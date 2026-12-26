import type { RouteObject } from 'react-router-dom';
import AppHeader from '../components/AppHeader';
import { ProtectedConnections } from '../pages/ConnectionPages';
import { ProtectedMessages } from '../pages/ProtectedMessages';
import { CallHistoryPage } from '../pages/CallHistoryPage';
import {
  ProtectedDiscover,
  ProtectedFavorites,
} from '../pages/DiscoveryPages';
import { MemberProfilePage } from '../pages/MemberProfilePage';
import {
  PresencePrivacyPage,
  MemberDashboardPage,
  ProfileActivityPage,
  BlockedUsersPage,
} from '../pages/MemberPages';

/** Signed-in member routes, grouped for easier maintenance. */
const memberRoutes: RouteObject[] = [
  { path: '/dashboard', element: <MemberDashboardPage HeaderComponent={AppHeader} /> },
  { path: '/discover', element: <ProtectedDiscover HeaderComponent={AppHeader} /> },
  { path: '/favorites', element: <ProtectedFavorites HeaderComponent={AppHeader} /> },
  { path: '/profile-activity', element: <ProfileActivityPage HeaderComponent={AppHeader} /> },
  { path: '/blocked-users', element: <BlockedUsersPage HeaderComponent={AppHeader} /> },
  { path: '/presence-privacy', element: <PresencePrivacyPage HeaderComponent={AppHeader} /> },
  { path: '/members/:memberId', element: <MemberProfilePage HeaderComponent={AppHeader} /> },
  { path: '/connections', element: <ProtectedConnections HeaderComponent={AppHeader} /> },
  { path: '/messages/:matchId', element: <ProtectedMessages HeaderComponent={AppHeader} /> },
  { path: '/call-history', element: <CallHistoryPage HeaderComponent={AppHeader} /> },
];

export default memberRoutes;

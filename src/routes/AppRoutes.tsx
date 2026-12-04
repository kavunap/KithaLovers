import { useRoutes, type RouteObject } from 'react-router-dom';
import AppHeader from '../components/AppHeader';
import { HomePage } from '../pages/PublicPages';
import publicRoutes from './PublicRoutes';
import accountRoutes from './AccountRoutes';
import adminRoutes from './AdminRoutes';
import memberRoutes from './MemberRoutes';

/** Composes route groups while keeping the fallback route last. */
export default function AppRoutes() {
  const routes: RouteObject[] = [
    ...publicRoutes,
    ...accountRoutes,
    ...adminRoutes,
    ...memberRoutes,
    { path: '*', element: <HomePage HeaderComponent={AppHeader} /> },
  ];

  return useRoutes(routes);
}

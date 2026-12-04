import type { RouteObject } from 'react-router-dom';
import { HomePage, AuthPage } from '../pages/PublicPages';
import AppHeader from '../components/AppHeader';

/** Public-facing routes: landing page and authentication. */
const publicRoutes: RouteObject[] = [
  { path: '/', element: <HomePage HeaderComponent={AppHeader} /> },
  { path: '/login', element: <AuthPage mode="login" /> },
  { path: '/signup', element: <AuthPage mode="signup" /> },
];

export default publicRoutes;

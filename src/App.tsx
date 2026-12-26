import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { PresenceHeartbeat } from './presence/Presence';
import AppRoutes from './routes/AppRoutes';
import { GlobalIncomingCallManager } from './components/messaging/GlobalIncomingCallManager';
import { PlatformTelemetry } from './components/PlatformTelemetry';
import { recordPlatformEvent } from './lib/platform-monitoring';

// Keep navigation predictable when moving between pages.
function NavigationScrollManager() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}

type Stage44BoundaryState = { hasError: boolean };
class Stage44ErrorBoundary extends Component<{ children: ReactNode }, Stage44BoundaryState> {
  state: Stage44BoundaryState = { hasError: false };
  static getDerivedStateFromError(): Stage44BoundaryState { return { hasError: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('KithaLovers page error:', error, info.componentStack);
    recordPlatformEvent('react_render_error', 'react_render_error', window.location.pathname, 'error');
  }
  render() {
    if (this.state.hasError) return <div className="stage44-error" role="alert">
      <div className="stage44-error-card"><ShieldCheck size={32}/><h1>Something went wrong</h1>
      <p>This page could not be displayed. Your account information has not been changed by this error.</p>
      <button className="button" type="button" onClick={() => this.setState({ hasError: false })}>Try again</button>
      <button className="button button-outline" type="button" onClick={() => window.location.assign('/dashboard')}>Go to dashboard</button>
      </div></div>;
    return this.props.children;
  }
}

export default function App() {
  return (
    <Stage44ErrorBoundary>
      <NavigationScrollManager />
      <PresenceHeartbeat />
      <PlatformTelemetry />
      <GlobalIncomingCallManager />
      <AppRoutes />
    </Stage44ErrorBoundary>
  );
}

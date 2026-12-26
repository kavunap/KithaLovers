import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { PresenceHeartbeat } from './presence/Presence';
import AppRoutes from './routes/AppRoutes';
import { GlobalIncomingCallManager } from './components/messaging/GlobalIncomingCallManager';
import { PlatformTelemetry } from './components/PlatformTelemetry';
import { recordPlatformEvent } from './lib/platform-monitoring';
import { supabase } from './lib/supabase';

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

function PlatformMaintenanceGate() {
  const [checking, setChecking] = useState(true);
  const [maintenance, setMaintenance] = useState(false);

  useEffect(() => {
    const client = supabase;
    if (!client) { setChecking(false); return; }
    let alive = true;
    const refresh = async () => {
      const { data: { session } } = await client.auth.getSession();
      if (!session) {
        if (alive) { setMaintenance(false); setChecking(false); }
        return;
      }
      const { data, error } = await client.rpc('platform_member_access_allowed');
      if (!alive) return;
      // Fail open on RPC/network errors so a temporary control-plane outage
      // cannot lock members out. Database RLS/RPC checks remain authoritative.
      if (!error) setMaintenance(data === false);
      setChecking(false);
    };
    void refresh();
    const { data: { subscription } } = client.auth.onAuthStateChange(() => {
      // Run after the auth callback returns; Supabase advises against awaiting
      // additional Supabase operations inside onAuthStateChange.
      void Promise.resolve().then(refresh);
    });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);

  if (checking) return <div className="kl-platform-gate-loading" role="status">Checking platform availability…</div>;
  if (maintenance) return <main className="kl-platform-maintenance" role="status">
    <div className="kl-platform-maintenance-card">
      <span className="kl-platform-maintenance-icon"><ShieldCheck size={30}/></span>
      <p className="kl-platform-maintenance-eyebrow">KITHALOVERS · TEMPORARILY UNAVAILABLE</p>
      <h1>We’ll be back soon.</h1>
      <p>We’re carrying out platform maintenance to improve your experience. Please check back shortly.</p>
      <button type="button" className="button" onClick={() => window.location.reload()}>Check again</button>
    </div>
  </main>;
  return <AppRoutes />;
}

export default function App() {
  return (
    <Stage44ErrorBoundary>
      <NavigationScrollManager />
      <PresenceHeartbeat />
      <PlatformTelemetry />
      <GlobalIncomingCallManager />
      <PlatformMaintenanceGate />
    </Stage44ErrorBoundary>
  );
}

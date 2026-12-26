import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { recordPlatformEvent } from '../lib/platform-monitoring';

/** Captures generic client-health signals without collecting exception messages or page content. */
export function PlatformTelemetry() {
  const { pathname } = useLocation();
  const lastSent = useRef<Record<string, number>>({});
  const checkedInitialLoad = useRef(false);

  useEffect(() => {
    const send = (key: string, type: 'frontend_runtime_error' | 'unhandled_promise_rejection' | 'slow_page_load', code: 'runtime_error' | 'unhandled_rejection' | 'slow_page_load') => {
      const now = Date.now();
      if (now - (lastSent.current[key] ?? 0) < 60_000) return;
      lastSent.current[key] = now;
      recordPlatformEvent(type, code, window.location.pathname, type === 'slow_page_load' ? 'warning' : 'error');
    };
    const onError = () => send('runtime', 'frontend_runtime_error', 'runtime_error');
    const onRejection = () => send('rejection', 'unhandled_promise_rejection', 'unhandled_rejection');
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  useEffect(() => {
    if (checkedInitialLoad.current) return;
    checkedInitialLoad.current = true;
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (nav && nav.loadEventEnd > 0 && nav.loadEventEnd - nav.startTime > 5000) {
      recordPlatformEvent('slow_page_load', 'slow_page_load', pathname, 'warning');
    }
  }, [pathname]);

  return null;
}

import { supabase } from './supabase';

export type PlatformEventType =
  | 'frontend_runtime_error'
  | 'unhandled_promise_rejection'
  | 'react_render_error'
  | 'slow_page_load';

/** Records an allowlisted event code only; never send exception text or user content. */
export function recordPlatformEvent(
  eventType: PlatformEventType,
  eventCode: 'runtime_error' | 'unhandled_rejection' | 'react_render_error' | 'slow_page_load',
  route: string,
  severity: 'info' | 'warning' | 'error' = 'error',
) {
  if (!supabase) return;
  void (async () => {
    try {
      const { error } = await supabase.rpc('record_platform_monitor_event', {
        p_event_type: eventType,
        p_severity: severity,
        p_event_code: eventCode,
        p_route: route,
      });
      if (error) console.debug('Platform telemetry is not enabled yet.');
    } catch {
      // Monitoring must never interrupt the member experience.
    }
  })();
}

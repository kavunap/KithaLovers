import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { supabase } from '../lib/supabase';
import type { HeaderAlert } from '../lib/app-types';

export type HeaderAlertsState = {
  recentAlerts: HeaderAlert[];
  alertsError: string;
  alertsBusy: boolean;
  markAlertRead: (id: string) => Promise<void>;
  markAllAlertsRead: () => Promise<void>;
};

/** Owns recent notification loading and read actions for the shared header. */
export default function useHeaderAlerts(
  sessionEmail: string | null,
  setNotificationCount: Dispatch<SetStateAction<number>>,
): HeaderAlertsState {
  const [recentAlerts, setRecentAlerts] = useState<HeaderAlert[]>([]);
  const [alertsError, setAlertsError] = useState('');
  const [alertsBusy, setAlertsBusy] = useState(false);

  useEffect(() => {
    if (!supabase || !sessionEmail) {
      setRecentAlerts([]);
      setAlertsError('');
      return;
    }
    let active = true;
    const refresh = async () => {
      const { data: { user } } = await supabase!.auth.getUser();
      if (!user || !active) return;
      const { data, error } = await supabase!.from('user_notifications')
        .select('id,type,title,created_at,read_at,entity_id')
        .eq('user_id', user.id).order('created_at', { ascending: false }).limit(8);
      if (!active) return;
      if (error) setAlertsError(error.message);
      else { setRecentAlerts((data ?? []) as HeaderAlert[]); setAlertsError(''); }
    };
    void refresh();
    const onChange = () => { void refresh(); };
    window.addEventListener('kitha:activity-changed', onChange);
    const timer = window.setInterval(onChange, 45000);
    return () => {
      active = false;
      window.removeEventListener('kitha:activity-changed', onChange);
      window.clearInterval(timer);
    };
  }, [sessionEmail]);

  async function markAlertRead(id: string) {
    if (!supabase) return;
    setAlertsBusy(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const readAt = new Date().toISOString();
        const { error } = await supabase.from('user_notifications').update({ read_at: readAt })
          .eq('id', id).eq('user_id', user.id).is('read_at', null);
        if (error) setAlertsError(error.message);
        else {
          setRecentAlerts(rows => rows.map(row => row.id === id ? { ...row, read_at: readAt } : row));
          setNotificationCount(count => Math.max(0, count - 1));
          window.dispatchEvent(new Event('kitha:activity-changed'));
        }
      }
    } finally {
      setAlertsBusy(false);
    }
  }

  async function markAllAlertsRead() {
    if (!supabase) return;
    setAlertsBusy(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const readAt = new Date().toISOString();
        const { error } = await supabase.from('user_notifications').update({ read_at: readAt })
          .eq('user_id', user.id).is('read_at', null);
        if (error) setAlertsError(error.message);
        else {
          setRecentAlerts(rows => rows.map(row => ({ ...row, read_at: row.read_at ?? readAt })));
          setNotificationCount(0);
          window.dispatchEvent(new Event('kitha:activity-changed'));
        }
      }
    } finally {
      setAlertsBusy(false);
    }
  }

  return {
    recentAlerts,
    alertsError,
    alertsBusy,
    markAlertRead,
    markAllAlertsRead,
  };
}

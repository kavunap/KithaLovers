import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { supabase } from '../lib/supabase';

export type HeaderSessionState = {
  sessionEmail: string | null;
  isAdmin: boolean;
  requestCount: number;
  unreadCount: number;
  notificationCount: number;
  setNotificationCount: Dispatch<SetStateAction<number>>;
};

/** Owns the signed-in header identity and realtime activity badge counts. */
export default function useHeaderSession(): HeaderSessionState {
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [requestCount, setRequestCount] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationCount, setNotificationCount] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (alive) { setSessionEmail(data.session?.user.email ?? null); setIsAdmin(data.session?.user.app_metadata?.role === 'admin'); }
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (alive) { setSessionEmail(session?.user.email ?? null); setIsAdmin(session?.user.app_metadata?.role === 'admin'); }
      if (!session) { setRequestCount(0); setUnreadCount(0); setNotificationCount(0); }
    });
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | undefined;
    async function refreshBadges() {
      const { data: { user } } = await supabase!.auth.getUser();
      if (!alive || !user) { setRequestCount(0); setUnreadCount(0); return; }
      const [requests, matches, notifications] = await Promise.all([
        supabase!.from('connection_requests').select('id', { count: 'exact', head: true }).eq('recipient_id', user.id).eq('status', 'pending'),
        supabase!.from('matches').select('id').or(`user_one.eq.${user.id},user_two.eq.${user.id}`),
        supabase!.from('user_notifications').select('id', { count: 'exact', head: true }).eq('user_id', user.id).is('read_at', null)
      ]);
      if (!alive) return;
      setRequestCount(requests.count ?? 0);
      setNotificationCount(notifications.error ? 0 : (notifications.count ?? 0));
      if (matches.error || !matches.data?.length) { setUnreadCount(0); return; }
      const { count, error } = await supabase!.from('messages').select('id', { count: 'exact', head: true }).in('match_id', matches.data.map(m => m.id)).neq('sender_id', user.id).is('read_at', null);
      if (alive) setUnreadCount(error ? 0 : (count ?? 0));
    }
    void refreshBadges();
    channel = supabase.channel(`header-notifications-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => { void refreshBadges(); window.dispatchEvent(new Event('kitha:activity-changed')); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'connection_requests' }, () => { void refreshBadges(); window.dispatchEvent(new Event('kitha:activity-changed')); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_notifications' }, () => { void refreshBadges(); window.dispatchEvent(new Event('kitha:activity-changed')); })
      .subscribe();
    return () => { alive = false; subscription.unsubscribe(); if (channel) void supabase!.removeChannel(channel); };
  }, []);

  return { sessionEmail, isAdmin, requestCount, unreadCount, notificationCount, setNotificationCount };
}

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

type PresenceResult = { online: boolean; last_seen: string | null };
export function PresenceIndicator({ memberId }: { memberId: string }) {
  const [presence, setPresence] = useState<PresenceResult | null>(null);
  useEffect(() => {
    if (!supabase || !memberId) return;
    let active = true;
    const refresh = async () => {
      const { data, error } = await supabase!.rpc('get_member_presence', { target_member_id: memberId });
      if (active) setPresence(error ? null : (data as PresenceResult));
    };
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [memberId]);
  if (!presence) return null;
  if (presence.online) return <span className="stage26-presence"><span className="stage26-dot"/> Online</span>;
  if (!presence.last_seen) return <span className="stage26-presence muted">Activity hidden</span>;
  const minutes = Math.max(1, Math.floor((Date.now() - new Date(presence.last_seen).getTime()) / 60000));
  const label = minutes < 60 ? `${minutes}m ago` : minutes < 1440 ? `${Math.floor(minutes / 60)}h ago` : `${Math.floor(minutes / 1440)}d ago`;
  return <span className="stage26-presence muted">Last active {label}</span>;
}
export function PresenceHeartbeat() {
  useEffect(() => {
    if (!supabase) return;
    let running = true;
    let uid = '';
    let busy = false;
    const ping = async () => {
      if (!running || !uid || document.visibilityState !== 'visible' || busy) return;
      busy = true;
      await supabase!.rpc('touch_my_presence');
      busy = false;
    };
    void supabase.auth.getUser().then(({ data }) => { if (running) { uid = data.user?.id || ''; void ping(); } });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => { uid = session?.user.id || ''; if (uid) void ping(); });
    const timer = window.setInterval(() => { void ping(); }, 45000);
    const onVisible = () => { void ping(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { running = false; subscription.unsubscribe(); window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, []);
  return null;
}

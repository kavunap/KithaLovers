import React, { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Heart, MessageCircle, Users, LoaderCircle, Trash2, Bell, CheckCheck, RefreshCw, Inbox } from 'lucide-react';
import { supabase } from '../lib/supabase';

export function NotificationPreferencesPage({ HeaderComponent }: { HeaderComponent: React.ComponentType }) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [preferences, setPreferences] = useState({
    in_app_connection_requests: true,
    in_app_matches: true,
    in_app_messages: true,
    email_connection_requests: false,
    email_matches: true,
    email_messages: false,
    email_product_updates: false,
  });

  useEffect(() => {
    let alive = true;
    async function loadPreferences() {
      if (!supabase) {
        setNotice('Supabase is not configured. Add your project URL and anon key to enable notification preferences.');
        setLoading(false);
        return;
      }
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) {
        navigate('/login');
        return;
      }
      const { data, error } = await supabase
        .from('notification_preferences')
        .select('in_app_connection_requests,in_app_matches,in_app_messages,email_connection_requests,email_matches,email_messages,email_product_updates')
        .eq('user_id', user.id)
        .maybeSingle();
      if (!alive) return;
      if (error) {
        setNotice(`Could not load preferences: ${error.message}. Run the Stage 16 SQL migration, then reload.`);
      } else if (data) {
        setPreferences(current => ({ ...current, ...data }));
      }
      setLoading(false);
    }
    void loadPreferences();
    return () => { alive = false; };
  }, [navigate]);

  function updatePreference(key: keyof typeof preferences, value: boolean) {
    setPreferences(current => ({ ...current, [key]: value }));
    setNotice('');
  }

  async function savePreferences(e: FormEvent) {
    e.preventDefault();
    if (!supabase) {
      setNotice('Supabase is not configured.');
      return;
    }
    setSaving(true);
    setNotice('');
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      setSaving(false);
      navigate('/login');
      return;
    }
    const { error } = await supabase.from('notification_preferences').upsert({
      user_id: user.id,
      ...preferences,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });
    setSaving(false);
    if (error) {
      setNotice(`Could not save preferences: ${error.message}. Confirm that the Stage 16 SQL migration has been run.`);
      return;
    }
    setNotice('Your notification preferences have been saved.');
  }

  const inAppRows: { key: keyof typeof preferences; title: string; description: string }[] = [
    { key: 'in_app_connection_requests', title: 'Connection requests', description: 'Show in-app indicators when someone requests to connect.' },
    { key: 'in_app_matches', title: 'New matches', description: 'Show in-app indicators when a mutual connection is created.' },
    { key: 'in_app_messages', title: 'New messages', description: 'Show unread-message indicators in the app.' },
  ];
  const emailRows: { key: keyof typeof preferences; title: string; description: string }[] = [
    { key: 'email_connection_requests', title: 'Connection requests', description: 'Email me when someone requests to connect.' },
    { key: 'email_matches', title: 'New matches', description: 'Email me when a mutual match is created.' },
    { key: 'email_messages', title: 'New messages', description: 'Email me when I receive a new message. Message text is never included in notification emails.' },
    { key: 'email_product_updates', title: 'Occasional product updates', description: 'Receive occasional news about KithaLovers features and improvements.' },
  ];

  return <div className="app-page">
    <HeaderComponent />
    <main className="discover-app wrap notification-page">
      <div className="app-title">
        <div><div className="eyebrow">Make it yours</div><h1>Notification preferences</h1><p>Choose which updates you want to see and which emails you would like to receive.</p></div>
        <Link to="/settings" className="text-link">← Account settings</Link>
      </div>
      {loading ? <div className="connection-section settings-panel"><p>Loading your preferences…</p></div> : <>
        <form onSubmit={savePreferences}>
          <section className="connection-section settings-panel notification-panel">
            <div className="settings-heading"><div><h2>In-app notifications</h2><p>Control notification indicators inside KithaLovers.</p></div></div>
            <div className="preference-list">
              {inAppRows.map(row => <label className="preference-row" key={row.key}>
                <span className="preference-copy"><strong>{row.title}</strong><small>{row.description}</small></span>
                <input type="checkbox" checked={preferences[row.key]} onChange={e => updatePreference(row.key, e.target.checked)} aria-label={row.title} />
              </label>)}
            </div>
          </section>
          <section className="connection-section settings-panel notification-panel">
            <div className="settings-heading"><div><h2>Email notifications</h2><p>Choose which email alerts you would like to opt into.</p></div></div>
            <div className="preference-list">
              {emailRows.map(row => <label className="preference-row" key={row.key}>
                <span className="preference-copy"><strong>{row.title}</strong><small>{row.description}</small></span>
                <input type="checkbox" checked={preferences[row.key]} onChange={e => updatePreference(row.key, e.target.checked)} aria-label={row.title} />
              </label>)}
            </div>
            <p className="notification-privacy-note">Privacy note: email alerts should contain only a brief event notice and a secure link back to KithaLovers—not private message content or another member’s sensitive details.</p>
          </section>
          <div className="notification-save-row"><button className="button" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save preferences'}</button><Link to="/help" className="text-link">Visit Help Center →</Link></div>
        </form>
        {notice && <div className="notice" role="status">{notice}</div>}
      </>}
      <p className="notification-footnote">Your choices are stored privately with your account. Actual email delivery requires a configured server-side email provider and event sender. Never place provider API keys in browser code.</p>
    </main>
  </div>;
}

export function NotificationCenterPage({ HeaderComponent }: { HeaderComponent: React.ComponentType }) {
  const navigate = useNavigate();
  const [userId, setUserId] = useState('');
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [clearingRead, setClearingRead] = useState(false);
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const unreadCount = notifications.filter(item => !item.read_at).length;
  const readCount = notifications.filter(item => Boolean(item.read_at)).length;

  async function loadNotifications(showLoading = true) {
    if (!supabase) {
      setNotice('Supabase is not configured. Add your project URL and anon key to load notifications.');
      setLoading(false);
      return;
    }
    if (showLoading) setLoading(true);
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) { navigate('/login'); return; }
    setUserId(user.id);
    const { data, error } = await supabase.from('user_notifications')
      .select('id,type,title,body,target_path,actor_id,entity_id,read_at,created_at')
      .eq('user_id', user.id).order('created_at', { ascending: false }).limit(100);
    if (error) {
      setNotice(`Could not load notifications: ${error.message}. Apply supabase/stage18_in_app_notifications.sql first.`);
    } else {
      setNotifications(data ?? []);
      setNotice('');
    }
    setLoading(false);
  }

  useEffect(() => {
    void loadNotifications();
    if (!supabase) return;
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | undefined;
    let alive = true;
    supabase.auth.getUser().then(({ data }) => {
      if (!alive || !data.user) return;
      channel = supabase!.channel(`notification-center-${data.user.id}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'user_notifications', filter: `user_id=eq.${data.user.id}` }, () => { void loadNotifications(false); })
        .subscribe();
    });
    return () => { alive = false; if (channel) void supabase!.removeChannel(channel); };
  }, [navigate]);

  async function markRead(id: string) {
    if (!supabase || !userId) return;
    const now = new Date().toISOString();
    const { error } = await supabase.from('user_notifications').update({ read_at: now }).eq('id', id).eq('user_id', userId).is('read_at', null);
    if (error) { setNotice(`Could not mark notification as read: ${error.message}`); return; }
    setNotifications(current => current.map(item => item.id === id ? { ...item, read_at: now } : item));
  }

  async function markAllRead() {
    if (!supabase || !userId || unreadCount === 0) return;
    setBusy(true); setNotice('');
    const now = new Date().toISOString();
    const { error } = await supabase.from('user_notifications').update({ read_at: now }).eq('user_id', userId).is('read_at', null);
    setBusy(false);
    if (error) { setNotice(`Could not mark notifications as read: ${error.message}`); return; }
    setNotifications(current => current.map(item => item.read_at ? item : { ...item, read_at: now }));
    setNotice('All notifications marked as read.');
  }

  async function deleteNotification(id: string) {
    if (!supabase || !userId || deletingId) return;
    const item = notifications.find(row => row.id === id);
    if (!item) return;
    if (!window.confirm('Delete this notification? This cannot be undone.')) return;
    setDeletingId(id);
    setNotice('');
    const { error } = await supabase.from('user_notifications')
      .delete().eq('id', id).eq('user_id', userId);
    setDeletingId(null);
    if (error) {
      setNotice(`Could not delete notification: ${error.message}. Apply supabase/stage20_notification_controls.sql if needed.`);
      return;
    }
    setNotifications(current => current.filter(row => row.id !== id));
    setNotice('Notification deleted.');
  }

  async function clearReadNotifications() {
    if (!supabase || !userId || readCount === 0 || clearingRead) return;
    if (!window.confirm(`Delete all ${readCount} read notification${readCount === 1 ? '' : 's'}? Unread notifications will be kept.`)) return;
    setClearingRead(true);
    setNotice('');
    const { error } = await supabase.from('user_notifications')
      .delete().eq('user_id', userId).not('read_at', 'is', null);
    setClearingRead(false);
    if (error) {
      setNotice(`Could not clear read notifications: ${error.message}. Apply supabase/stage20_notification_controls.sql if needed.`);
      return;
    }
    setNotifications(current => current.filter(item => !item.read_at));
    setNotice('Read notifications cleared. Unread notifications were kept.');
  }

  function notificationDestination(item: any): string {
    // Build destinations from known notification types instead of trusting a stored path.
    // The destination pages perform their own signed-in-user / resource-access checks.
    const entityId = typeof item.entity_id === 'string' ? item.entity_id : '';
    if (item.type === 'connection_request') {
      return entityId ? `/connections?requestId=${encodeURIComponent(entityId)}` : '/connections';
    }
    if ((item.type === 'match' || item.type === 'message') && entityId) {
      return `/messages/${encodeURIComponent(entityId)}`;
    }
    return '/connections';
  }

  async function openNotification(item: any) {
    if (!item.read_at) await markRead(item.id);
    navigate(notificationDestination(item));
  }

  const visible = filter === 'unread' ? notifications.filter(item => !item.read_at) : notifications;
  return <div className="app-page"><HeaderComponent /><main className="discover-app wrap notification-center-page">
    <div className="app-title"><div><div className="eyebrow"><Bell size={14}/> Stay in the loop</div><h1>Notification center</h1><p>Your connection requests, matches, and messages—all in one place.</p></div><Link to="/notifications" className="text-link">Notification preferences →</Link></div>
    <section className="connection-section notification-center-panel">
      <div className="notification-center-toolbar"><div><h2>Recent activity <span className="count-pill">{unreadCount} unread</span></h2><p>Showing up to 100 recent notifications. Private message contents are never shown here.</p></div><div className="notification-center-actions"><button type="button" className="button button-small button-outline" onClick={() => void loadNotifications()} disabled={loading || busy || clearingRead}><RefreshCw size={14}/> Refresh</button><button type="button" className="button button-small button-outline" onClick={() => void clearReadNotifications()} disabled={clearingRead || busy || readCount === 0}>{clearingRead ? 'Clearing…' : <><Trash2 size={14}/> Clear read ({readCount})</>}</button><button type="button" className="button button-small" onClick={() => void markAllRead()} disabled={busy || clearingRead || unreadCount === 0}>{busy ? 'Updating…' : <><CheckCheck size={15}/> Mark all read</>}</button></div></div>
      <div className="notification-filter-tabs"><button type="button" className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>All ({notifications.length})</button><button type="button" className={filter === 'unread' ? 'active' : ''} onClick={() => setFilter('unread')}>Unread ({unreadCount})</button></div>
      {loading ? <p className="empty-copy notification-center-empty">Loading notifications…</p> : visible.length ? <div className="notification-feed">{visible.map(item => <article key={item.id} className={`notification-item ${item.read_at ? 'notification-read' : 'notification-unread'}`}>
        <div className="notification-item-icon">{item.type === 'message' ? <MessageCircle size={19}/> : item.type === 'match' ? <Heart size={19}/> : <Users size={19}/>}</div>
        <button type="button" className="notification-item-content" onClick={() => void openNotification(item)}><span className="notification-item-title">{item.title}</span><span className="notification-item-body">{item.body}</span><time>{new Date(item.created_at).toLocaleString()}</time></button>
        {!item.read_at && <button type="button" className="notification-mark-read" aria-label="Mark notification as read" title="Mark as read" onClick={() => void markRead(item.id)}><CheckCheck size={17}/></button>}
        <button type="button" className="notification-delete" aria-label="Delete notification" title="Delete notification" disabled={deletingId === item.id || clearingRead} onClick={() => void deleteNotification(item.id)}>{deletingId === item.id ? <LoaderCircle size={16} className="spin"/> : <Trash2 size={16}/>}</button>
        {!item.read_at && <span className="notification-unread-dot" aria-label="Unread"/>}
      </article>)}</div> : <div className="empty-state notification-center-empty"><Inbox size={32}/><h2>{filter === 'unread' ? 'You’re all caught up' : 'No notifications yet'}</h2><p>{filter === 'unread' ? 'There are no unread notifications right now.' : 'When you receive a connection request, match, or message, it will appear here.'}</p>{filter === 'unread' && <button className="button button-small" onClick={() => setFilter('all')}>View all notifications</button>}</div>}
    </section>
    {notice && <div className="notice" role="status">{notice}</div>}
    <p className="notification-footnote">Notifications are private to your account. You can control which types appear in-app from <Link to="/notifications" className="text-link">notification preferences</Link>.</p>
  </main></div>;
}



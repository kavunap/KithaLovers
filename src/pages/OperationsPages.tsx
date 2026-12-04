import React, { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Heart, MessageCircle, ShieldCheck, Users, LoaderCircle, Trash2, Bell, CheckCheck, RefreshCw, Inbox, BadgeCheck, FileCheck2, ExternalLink } from 'lucide-react';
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


type VerificationRequest = {
  id: string;
  user_id: string;
  status: 'pending' | 'approved' | 'rejected';
  evidence_path: string;
  evidence_type: string;
  member_note: string | null;
  admin_review_reason: string | null;
  created_at: string;
  reviewed_at: string | null;
};

export function VerificationPage({ HeaderComponent }: { HeaderComponent: React.ComponentType }) {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [userId, setUserId] = useState('');
  const [verifiedAt, setVerifiedAt] = useState<string | null>(null);
  const [latest, setLatest] = useState<VerificationRequest | null>(null);
  const [evidenceType, setEvidenceType] = useState('government_id');
  const [memberNote, setMemberNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  async function load() {
    if (!supabase) { setNotice('Supabase is not configured.'); setChecking(false); return; }
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) { navigate('/login'); return; }
    setUserId(user.id);
    const [profile, request] = await Promise.all([
      supabase.from('profiles').select('display_name,verified_at').eq('id', user.id).maybeSingle(),
      supabase.from('profile_verification_requests').select('id,user_id,status,evidence_path,evidence_type,member_note,admin_review_reason,created_at,reviewed_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle()
    ]);
    if (profile.error) setNotice(`Could not load your profile: ${profile.error.message}`);
    else { setVerifiedAt(profile.data?.verified_at ?? null); }
    if (request.error && !request.error.message.includes('profile_verification_requests')) setNotice(`Could not load verification status: ${request.error.message}`);
    setLatest((request.data ?? null) as VerificationRequest | null);
    setChecking(false);
  }
  useEffect(() => { void load(); }, [navigate]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !userId) return;
    if (!file) { setNotice('Choose a supporting image or PDF before submitting.'); return; }
    if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type)) { setNotice('Use a JPG, PNG, WebP image, or PDF.'); return; }
    if (file.size > 8 * 1024 * 1024) { setNotice('The file must be 8 MB or smaller.'); return; }
    setBusy(true); setNotice('');
    const id = crypto.randomUUID();
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'evidence';
    const path = `${userId}/${id}/${safeName}`;
    try {
      const { error: uploadError } = await supabase.storage.from('verification-evidence').upload(path, file, { upsert: false, contentType: file.type });
      if (uploadError) throw uploadError;
      const { error: insertError } = await supabase.from('profile_verification_requests').insert({
        id, user_id: userId, status: 'pending', evidence_path: path, evidence_type: evidenceType,
        member_note: memberNote.trim() || null
      });
      if (insertError) {
        await supabase.storage.from('verification-evidence').remove([path]);
        throw insertError;
      }
      setNotice('Your verification request has been submitted securely. An administrator will review it.');
      setFile(null); setMemberNote('');
      const input = document.getElementById('verification-evidence-file') as HTMLInputElement | null;
      if (input) input.value = '';
      await load();
    } catch (error) {
      setNotice(`Could not submit verification request: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally { setBusy(false); }
  }

  if (checking) return <div className="app-page"><HeaderComponent /><main className="wrap verification-page"><p>Loading verification status…</p></main></div>;
  const pending = latest?.status === 'pending';
  return <div className="app-page"><HeaderComponent /><main className="wrap verification-page">
    <div className="app-title"><div><div className="eyebrow">Trust & safety</div><h1>Profile verification</h1><p>Help other members feel more confident that your profile has been reviewed.</p></div>{verifiedAt && <span className="verification-approved"><BadgeCheck size={17}/> Verified</span>}</div>
    <section className="connection-section verification-intro"><div className="verification-icon"><ShieldCheck size={26}/></div><div><h2>{verifiedAt ? 'Your profile is verified' : 'A little more confidence, clearly earned'}</h2><p>{verifiedAt ? 'An administrator approved your verification request. Your profile may show a Verified badge.' : 'Submit a supporting document for a manual review. Your evidence is stored in a private bucket and is not shown on your public profile.'}</p><small>The badge confirms that a verification review was approved; it is not a guarantee of a person’s character, intentions, or safety.</small></div></section>
    {latest && <section className="connection-section verification-status-card"><div className="verification-status-head"><h2>Latest request</h2><span className={`report-status ${latest.status === 'approved' ? 'status-resolved' : latest.status === 'rejected' ? 'status-dismissed' : 'status-reviewing'}`}>{latest.status === 'pending' ? 'Under review' : latest.status}</span></div><p className="moderation-date">Submitted {new Date(latest.created_at).toLocaleString()}</p>{latest.admin_review_reason && <p className="moderation-details"><strong>Review note:</strong> {latest.admin_review_reason}</p>}{pending && <p className="verification-muted">Your request is waiting for an administrator. You cannot submit another request until this one is reviewed.</p>}</section>}
    {!verifiedAt && !pending && <form className="connection-section verification-form" onSubmit={submit}><h2>Submit verification evidence</h2><p>Only submit a document you are comfortable sharing with authorized KithaLovers administrators. Avoid uploading unrelated personal or financial information.</p><label>Evidence type<select value={evidenceType} onChange={e => setEvidenceType(e.target.value)}><option value="government_id">Government-issued identity document</option><option value="selfie_with_id">Selfie holding an identity document</option><option value="other">Other supporting evidence</option></select></label><label>Supporting file<input id="verification-evidence-file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e => setFile(e.target.files?.[0] ?? null)} required/><small>JPG, PNG, WebP, or PDF. Maximum 8 MB. The file stays private.</small></label><label>Optional note<textarea value={memberNote} onChange={e => setMemberNote(e.target.value)} maxLength={500} rows={3} placeholder="Anything the reviewer should know (optional)"/></label><button className="button" disabled={busy}>{busy ? 'Submitting securely…' : 'Submit for review'} <ArrowRight size={16}/></button></form>}
    {notice && <div className="notice" role="status">{notice}</div>}
    <p className="verification-privacy"><ShieldCheck size={16}/> Verification evidence is private and is not included in your profile, discovery card, or notifications. You may contact support if you need help with a review decision.</p>
  </main></div>;
}

export function AdminVerificationsPage({ HeaderComponent }: { HeaderComponent: React.ComponentType }) {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [rows, setRows] = useState<VerificationRequest[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');
  const [reasonById, setReasonById] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let alive = true;
    async function verify() {
      if (!supabase) { setNotice('Supabase is not configured.'); setChecking(false); return; }
      const { data: { user } } = await supabase.auth.getUser();
      if (!alive) return;
      if (!user) { navigate('/login'); return; }
      const admin = user.app_metadata?.role === 'admin';
      setAllowed(admin); setChecking(false);
      if (!admin) setNotice('This area is restricted to authorized administrators.');
    }
    void verify(); return () => { alive = false; };
  }, [navigate]);

  async function loadRows() {
    if (!supabase || !allowed) return;
    setLoading(true); setNotice('');
    let query = supabase.from('profile_verification_requests').select('id,user_id,status,evidence_path,evidence_type,member_note,admin_review_reason,created_at,reviewed_at').order('created_at', { ascending: false }).limit(300);
    if (filter === 'pending') query = query.eq('status', 'pending');
    const { data, error } = await query;
    if (error) { setNotice(`Could not load verification requests: ${error.message}. Apply supabase/stage21_profile_verification.sql first.`); setRows([]); setLoading(false); return; }
    const items = (data ?? []) as VerificationRequest[];
    setRows(items);
    const ids = [...new Set(items.map(item => item.user_id))];
    if (ids.length) {
      const { data: profiles } = await supabase.from('profiles').select('id,display_name').in('id', ids);
      setNames(Object.fromEntries((profiles ?? []).map(profile => [profile.id, profile.display_name || 'Member'])));
    } else setNames({});
    setLoading(false);
  }
  useEffect(() => { if (allowed) void loadRows(); }, [allowed, filter]);

  async function review(row: VerificationRequest, status: 'approved' | 'rejected') {
    if (!supabase) return;
    const reason = (reasonById[row.id] ?? '').trim();
    if (status === 'rejected' && reason.length < 5) { setNotice('Add a review reason of at least 5 characters before rejecting.'); return; }
    if (status === 'approved' && reason.length < 3) { setNotice('Add a short review note describing what was checked before approving.'); return; }
    setBusyId(row.id); setNotice('');
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setBusyId(''); navigate('/login'); return; }
    const { error } = await supabase.from('profile_verification_requests').update({ status, admin_review_reason: reason, reviewed_by: user.id, reviewed_at: new Date().toISOString() }).eq('id', row.id).eq('status', 'pending');
    if (error) setNotice(`Could not ${status} request: ${error.message}`);
    else { setNotice(`Request ${status}. ${status === 'approved' ? 'The member’s Verified badge is now enabled.' : 'The member can review the decision and submit a new request.'}`); await loadRows(); }
    setBusyId('');
  }

  async function openEvidence(row: VerificationRequest) {
    if (!supabase) return;
    const { data, error } = await supabase.storage.from('verification-evidence').createSignedUrl(row.evidence_path, 60);
    if (error || !data?.signedUrl) { setNotice(`Could not open private evidence: ${error?.message ?? 'No signed link returned'}`); return; }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  }

  if (checking) return <div className="app-page"><HeaderComponent /><main className="wrap moderation-page"><p>Checking administrator access…</p></main></div>;
  if (!allowed) return <div className="app-page"><HeaderComponent /><main className="wrap moderation-page"><h1>Administrator access required</h1><p>{notice || 'This page is only available to administrators.'}</p><Link to="/" className="button button-small">Return home</Link></main></div>;
  return <div className="app-page"><HeaderComponent /><main className="wrap moderation-page verification-admin-page kl-admin-pro">
    <div className="app-title"><div><div className="eyebrow">Trust & safety</div><h1>Verification reviews</h1><p>Review evidence privately and record a clear reason for each decision.</p></div><button className="button button-small button-outline" onClick={() => void loadRows()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
    <div className="notification-filter-tabs verification-filter"><button className={filter === 'pending' ? 'active' : ''} onClick={() => setFilter('pending')}>Pending</button><button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>All requests</button></div>
    {loading ? <div className="notice">Loading requests…</div> : rows.length === 0 ? <div className="empty-state"><FileCheck2 size={30}/><h2>No requests to review</h2><p>New member submissions will appear here.</p></div> : <div className="moderation-list">{rows.map(row => <article className="moderation-report" key={row.id}><div className="moderation-report-top"><div><span className={`report-status ${row.status === 'approved' ? 'status-resolved' : row.status === 'rejected' ? 'status-dismissed' : 'status-reviewing'}`}>{row.status}</span><h2>{names[row.user_id] || 'Member'}</h2><p className="moderation-date">Submitted {new Date(row.created_at).toLocaleString()} · {row.evidence_type.replace(/_/g, ' ')}</p></div><span className="moderation-id">#{row.id.slice(0, 8)}</span></div>{row.member_note && <p className="moderation-details"><strong>Member note:</strong> {row.member_note}</p>}<div className="verification-admin-actions"><button className="button button-small button-outline" onClick={() => void openEvidence(row)}><ExternalLink size={15}/> Open private evidence</button>{row.status === 'pending' && <><label>Review reason / notes<textarea value={reasonById[row.id] ?? ''} onChange={e => setReasonById(prev => ({ ...prev, [row.id]: e.target.value }))} rows={2} maxLength={500} placeholder="Document what was checked or why the request is declined"/></label><div className="verification-decision-actions"><button className="button button-small" disabled={busyId === row.id} onClick={() => void review(row, 'approved')}>{busyId === row.id ? 'Saving…' : 'Approve & verify'}</button><button className="button button-small button-danger" disabled={busyId === row.id} onClick={() => void review(row, 'rejected')}>Reject request</button></div></>}</div>{row.admin_review_reason && <p className="moderation-details"><strong>Decision note:</strong> {row.admin_review_reason}</p>}</article>)}</div>}
    {notice && <div className="notice" role="status">{notice}</div>}
    <p className="moderation-footnote">Only an administrator can approve a request. Evidence is delivered using a short-lived signed link and remains in private storage. A verified badge means the review process was completed; it is not a promise of safety or identity beyond the evidence actually checked.</p>
  </main></div>;
}


// Stage 24: Visits are recorded only when a member opens a full profile.
// Discovery impressions are deliberately not counted as visits.

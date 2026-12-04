import { useEffect, useState, type ComponentType } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LoaderCircle, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';

type AdminPageProps = { HeaderComponent: ComponentType };

export function AdminAuditLogsPage({ HeaderComponent }: AdminPageProps) {
  type AuditRow = { id: string; actor_id: string | null; action: string; target_type: string; target_id: string | null; details: Record<string, unknown>; created_at: string };
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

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
    void verify();
    return () => { alive = false; };
  }, [navigate]);

  async function loadLogs() {
    if (!supabase || !allowed) return;
    setLoading(true); setNotice('');
    const { data, error } = await supabase.from('admin_audit_logs')
      .select('id,actor_id,action,target_type,target_id,details,created_at')
      .order('created_at', { ascending: false }).limit(1000);
    if (error) { setNotice(`Could not load audit logs: ${error.message}`); setLoading(false); return; }
    const auditRows = (data ?? []) as AuditRow[];
    setRows(auditRows);
    const ids = [...new Set(auditRows.flatMap(r => [r.actor_id, r.target_id]).filter((id): id is string => Boolean(id)))];
    if (ids.length) {
      const { data: profiles } = await supabase.from('profiles').select('id,display_name').in('id', ids);
      setNames(Object.fromEntries((profiles ?? []).map(p => [p.id, p.display_name || 'Member'])));
    } else setNames({});
    setLoading(false);
  }
  useEffect(() => { if (allowed) void loadLogs(); }, [allowed]);

  const filtered = rows.filter(row => {
    if (actionFilter !== 'all' && row.action !== actionFilter) return false;
    const date = row.created_at.slice(0, 10);
    if (fromDate && date < fromDate) return false;
    if (toDate && date > toDate) return false;
    const needle = search.trim().toLowerCase();
    if (!needle) return true;
    return [row.action, row.target_type, row.actor_id ?? '', row.target_id ?? '', names[row.actor_id ?? ''] ?? '', names[row.target_id ?? ''] ?? '', JSON.stringify(row.details ?? {})].join(' ').toLowerCase().includes(needle);
  });

  function exportCsv() {
    const fields = ['created_at', 'action', 'actor_id', 'actor_name', 'target_type', 'target_id', 'target_name', 'details'];
    const quote = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const lines = [fields.map(quote).join(','), ...filtered.map(row => [row.created_at, row.action, row.actor_id, names[row.actor_id ?? ''] ?? '', row.target_type, row.target_id, names[row.target_id ?? ''] ?? '', JSON.stringify(row.details ?? {})].map(quote).join(','))];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = `kithalovers-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`; link.click(); URL.revokeObjectURL(url);
  }

  if (checking) return <div className="app-page"><HeaderComponent/><main className="wrap moderation-page"><p>Checking administrator access…</p></main></div>;
  if (!allowed) return <div className="app-page"><HeaderComponent/><main className="wrap moderation-page"><div className="app-title"><div><div className="eyebrow">Trust & safety</div><h1>Administrator access required</h1><p>{notice || 'This page is only available to administrators.'}</p></div></div><Link to="/" className="button button-small">Return home</Link></main></div>;
  return <div className="app-page"><HeaderComponent/><main className="discover-app wrap moderation-page kl-admin-pro">
    <div className="app-title"><div><div className="eyebrow">Trust & accountability</div><h1>Admin audit logs</h1><p>Review recorded report-status changes and account suspension or reactivation events.</p></div><div className="audit-actions"><button className="button button-small button-outline" onClick={() => void loadLogs()} disabled={loading}><LoaderCircle size={15} className={loading ? 'spin' : ''}/> Refresh</button><button className="button button-small" onClick={exportCsv} disabled={!filtered.length}>Export CSV</button></div></div>
    <section className="connection-section moderation-panel">
      <div className="audit-filters">
        <label>Search<input value={search} onChange={e => setSearch(e.target.value)} placeholder="Admin, member, action or ID" /></label>
        <label>Action<select value={actionFilter} onChange={e => setActionFilter(e.target.value)}><option value="all">All actions</option><option value="report_status_changed">Report status changed</option><option value="account_suspended">Account suspended</option><option value="account_reactivated">Account reactivated</option></select></label>
        <label>From<input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} /></label>
        <label>To<input type="date" value={toDate} min={fromDate || undefined} onChange={e => setToDate(e.target.value)} /></label>
        <span className="moderation-count">{filtered.length} record{filtered.length === 1 ? '' : 's'}</span>
      </div>
      {loading ? <div className="notice">Loading audit records…</div> : filtered.length === 0 ? <div className="moderation-empty"><ShieldCheck size={28}/><h2>No audit records found</h2><p>Try changing your filters. New report and account moderation actions will appear here after the Stage 10 SQL migration is installed.</p></div> : <div className="moderation-list">{filtered.map(row => <article className="moderation-report" key={row.id}>
        <div className="moderation-report-top"><div><span className="report-status status-reviewing">{row.action.replace(/_/g, ' ')}</span><p className="moderation-date">{new Date(row.created_at).toLocaleString()}</p></div><span className="moderation-id">#{row.id.slice(0, 8)}</span></div>
        <div className="audit-record-grid"><div><small>Administrator</small><strong>{names[row.actor_id ?? ''] || 'Administrator'}</strong><code>{row.actor_id ? `${row.actor_id.slice(0, 8)}…` : 'System / unavailable'}</code></div><div><small>Affected {row.target_type}</small><strong>{names[row.target_id ?? ''] || (row.target_id ? 'Member / record' : 'Not specified')}</strong><code>{row.target_id ? `${row.target_id.slice(0, 8)}…` : '—'}</code></div></div>
        <p className="moderation-details">{Object.entries(row.details ?? {}).map(([key, value]) => `${key.replace(/_/g, ' ')}: ${String(value ?? '—')}`).join(' · ') || 'No additional details recorded'}</p>
      </article>)}</div>}
    </section>
    {notice && <div className="notice" role="status">{notice}</div>}
    <p className="moderation-footnote">Audit records are read-only to client accounts. CSV exports include administrator and affected-member identifiers; store exported files securely because they contain moderation history.</p>
  </main></div>;
}


export function AdminDeletionRequestsPage({ HeaderComponent }: AdminPageProps) {
  type RequestRow = { id: string; user_id: string; reason: string | null; status: 'pending' | 'reviewing' | 'completed' | 'rejected'; admin_notes: string | null; created_at: string; updated_at: string; processed_at: string | null };
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<'all' | RequestRow['status']>('pending');
  const [notes, setNotes] = useState<Record<string, string>>({});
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
      if (!admin) setNotice('This page is restricted to administrators.');
    }
    void verify(); return () => { alive = false; };
  }, [navigate]);
  async function loadRequests() {
    if (!supabase || !allowed) return;
    setLoading(true); setNotice('');
    let query = supabase.from('account_deletion_requests').select('id,user_id,reason,status,admin_notes,created_at,updated_at,processed_at').order('created_at', { ascending: false }).limit(300);
    if (filter !== 'all') query = query.eq('status', filter);
    const { data, error } = await query;
    if (error) { setNotice(`Could not load requests: ${error.message}. Confirm the Stage 12 SQL migration is installed.`); setLoading(false); return; }
    const rows = (data ?? []) as RequestRow[]; setRequests(rows); setNotes(Object.fromEntries(rows.map(row => [row.id, row.admin_notes ?? ''])));
    const ids = [...new Set(rows.map(row => row.user_id))];
    if (ids.length) { const { data: profiles } = await supabase.from('profiles').select('id,display_name').in('id', ids); setNames(Object.fromEntries((profiles ?? []).map(profile => [profile.id, profile.display_name || 'Member']))); } else setNames({});
    setLoading(false);
  }
  useEffect(() => { if (allowed) void loadRequests(); }, [allowed, filter]);
  async function saveRequest(row: RequestRow, status: RequestRow['status']) {
    if (!supabase) return;
    const { error } = await supabase.from('account_deletion_requests').update({ status, admin_notes: notes[row.id]?.trim() || null }).eq('id', row.id);
    if (error) { setNotice(`Could not update request: ${error.message}`); return; }
    setNotice(`Request updated to ${status}. This records the decision only; it does not delete the account.`); await loadRequests();
  }
  if (checking) return <div className="app-page"><HeaderComponent/><main className="wrap moderation-page"><p>Checking administrator access…</p></main></div>;
  if (!allowed) return <div className="app-page"><HeaderComponent/><main className="wrap moderation-page"><h1>Administrator access required</h1><p>{notice}</p><Link to="/" className="button button-small">Return home</Link></main></div>;
  return <div className="app-page"><HeaderComponent/><main className="discover-app wrap moderation-page kl-admin-pro">
    <div className="app-title"><div><div className="eyebrow">Privacy administration</div><h1>Account deletion requests</h1><p>Review member requests and record decisions. Completing a request here does not automatically delete authentication or related data.</p></div><button className="button button-small button-outline" onClick={() => void loadRequests()} disabled={loading}>Refresh</button></div>
    <section className="connection-section moderation-panel"><div className="moderation-toolbar"><label>Request status<select value={filter} onChange={event => setFilter(event.target.value as typeof filter)}><option value="pending">Pending</option><option value="reviewing">Under review</option><option value="completed">Completed</option><option value="rejected">Rejected</option><option value="all">All statuses</option></select></label><span className="moderation-count">{requests.length} request{requests.length === 1 ? '' : 's'}</span></div>
    {loading ? <div className="notice">Loading requests…</div> : requests.length === 0 ? <div className="moderation-empty"><ShieldCheck size={28}/><h2>No requests in this view</h2><p>There are no account deletion requests matching this status.</p></div> : <div className="moderation-list">{requests.map(row => <article className="moderation-report" key={row.id}><div className="moderation-report-top"><div><span className="report-status status-reviewing">{row.status.replace('_', ' ')}</span><h2>{names[row.user_id] || 'Member'}</h2><p className="moderation-date">Submitted {new Date(row.created_at).toLocaleString()}</p></div><span className="moderation-id">#{row.id.slice(0, 8)}</span></div><div className="moderation-members"><div><small>Member ID</small><code>{row.user_id}</code></div><div><small>Last updated</small><strong>{new Date(row.updated_at).toLocaleString()}</strong></div></div>{row.reason && <p className="moderation-details"><strong>Member's reason:</strong> {row.reason}</p>}<label className="settings-form">Administrator notes<textarea value={notes[row.id] ?? ''} onChange={event => setNotes(current => ({ ...current, [row.id]: event.target.value }))} maxLength={2000} rows={2} placeholder="Internal processing notes (optional)"/></label><div className="moderation-actions"><label>Update status<select value={row.status} onChange={event => void saveRequest(row, event.target.value as RequestRow['status'])}><option value="pending">Pending</option><option value="reviewing">Under review</option><option value="completed">Completed</option><option value="rejected">Rejected</option></select></label><button className="button button-small" type="button" onClick={() => void saveRequest(row, row.status)}>Save notes</button></div>{row.processed_at && <p className="moderation-date">Decision recorded {new Date(row.processed_at).toLocaleString()}</p>}</article>)}</div>}</section>
    {notice && <div className="notice" role="status">{notice}</div>}<p className="moderation-footnote">Verify each request and follow your retention policy before using trusted server-side tools to delete the account. Never expose a Supabase service-role key in this browser app.</p>
  </main></div>;
}

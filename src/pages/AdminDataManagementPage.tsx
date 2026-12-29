import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Archive, ArrowLeft, Database, FileText, LoaderCircle, RefreshCw, ShieldCheck, Trash2, Users, Wallet, MessageCircle, LockKeyhole } from 'lucide-react';
import { supabase } from '../lib/supabase';

type Props = { HeaderComponent: ComponentType };
type Report = {
  id: string; reporter_id: string; reported_id: string; reason: string;
  details: string; status: 'open' | 'reviewing' | 'resolved' | 'dismissed'; created_at: string;
};

export function AdminDataManagementPage({ HeaderComponent }: Props) {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [reports, setReports] = useState<Report[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<'all' | Report['status']>('all');
  const [search, setSearch] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    async function verify() {
      if (!supabase) { setError('Supabase is not configured.'); setChecking(false); return; }
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (!alive) return;
      if (authError || !user) { navigate('/login', { replace: true }); return; }
      const admin = user.app_metadata?.role === 'admin';
      setAllowed(admin);
      setChecking(false);
      if (!admin) setError('This workspace is restricted to administrators.');
    }
    void verify();
    return () => { alive = false; };
  }, [navigate]);

  async function loadReports() {
    if (!supabase || !allowed) return;
    setLoading(true); setError('');
    let query = supabase.from('reports')
      .select('id,reporter_id,reported_id,reason,details,status,created_at')
      .order('created_at', { ascending: false }).limit(300);
    if (filter !== 'all') query = query.eq('status', filter);
    const { data, error: loadError } = await query;
    if (loadError) {
      setError(`Could not load safety reports: ${loadError.message}`);
      setReports([]);
      setLoading(false);
      return;
    }
    const rows = (data ?? []) as Report[];
    setReports(rows);
    const ids = [...new Set(rows.flatMap(row => [row.reporter_id, row.reported_id]))];
    if (ids.length) {
      const { data: profiles, error: profileError } = await supabase.from('profiles')
        .select('id,display_name').in('id', ids);
      if (!profileError) setNames(Object.fromEntries((profiles ?? []).map(profile => [profile.id, profile.display_name || 'Member'])));
    } else setNames({});
    setLoading(false);
  }

  useEffect(() => { if (allowed) void loadReports(); }, [allowed, filter]);

  const visible = useMemo(() => reports.filter(row => [
    row.reason, row.details, row.id, names[row.reporter_id] ?? '', names[row.reported_id] ?? '',
  ].join(' ').toLowerCase().includes(search.trim().toLowerCase())), [reports, names, search]);

  async function deleteReport() {
    if (!supabase || !deleteId) return;
    if (reason.trim().length < 10) { setError('Enter a deletion reason of at least 10 characters.'); return; }
    if (!window.confirm('Permanently delete this safety report? The decision and reason will remain in the immutable audit log.')) return;
    setBusy(true); setError(''); setNotice('');
    const { error: deleteError } = await supabase.rpc('admin_delete_safety_report', {
      p_report_id: deleteId, p_reason: reason.trim(),
    });
    if (deleteError) setError(`Could not delete report: ${deleteError.message}`);
    else {
      setNotice('Safety report permanently deleted. The administrator, report reference, timestamp and reason were preserved in the audit log.');
      setDeleteId(null); setReason('');
      await loadReports();
    }
    setBusy(false);
  }

  if (checking) return <div className="app-page"><HeaderComponent/><main className="wrap kl71-page"><p>Checking administrator access…</p></main></div>;
  if (!allowed) return <div className="app-page"><HeaderComponent/><main className="wrap kl71-page"><h1>Administrator access required</h1><p>{error}</p><Link className="button button-small" to="/">Return home</Link></main></div>;

  return <div className="app-page"><HeaderComponent/><main className="wrap kl71-page">
    <div className="kl71-topline"><Link to="/admin/dashboard"><ArrowLeft size={16}/> Back to command center</Link><span><Database size={15}/> ADMIN DATA GOVERNANCE</span></div>
    <section className="kl71-hero">
      <div><span className="kl71-kicker"><ShieldCheck size={15}/> CONTROLLED DATA OPERATIONS</span><h1>Platform data management</h1><p>Manage member, safety and operational records through their dedicated audited workspaces. Destructive actions require a reason and are recorded.</p></div>
      <button type="button" onClick={() => void loadReports()} disabled={loading}><RefreshCw size={16}/>{loading ? 'Refreshing…' : 'Refresh records'}</button>
    </section>

    <section className="kl71-shortcuts" aria-label="Data management workspaces">
      <Link to="/admin/users"><Users/><span><strong>Member accounts</strong><small>Inspect members, suspend and reactivate accounts; bulk actions are audited.</small></span></Link>
      <Link to="/admin/deletion-requests"><Archive/><span><strong>Account deletion requests</strong><small>Review member requests and record decisions. Account erasure is not performed here.</small></span></Link>
      <Link to="/admin/message-access"><LockKeyhole/><span><strong>Message investigations</strong><small>Restricted to the existing master-admin grant process and investigator audit trail.</small></span></Link>
      <Link to="/admin/audit-logs"><FileText/><span><strong>Administrator audit history</strong><small>Review and export recorded administrator actions.</small></span></Link>
      <Link to="/admin/membership-payments"><Wallet/><span><strong>Membership and payments</strong><small>Review payment records; financial evidence is retained and cannot be deleted here.</small></span></Link>
      <Link to="/admin/monitoring"><ActivityIcon/><span><strong>Operational incidents</strong><small>Track incidents and perform reasoned, audited deletion.</small></span></Link>
    </section>

    <section className="kl71-panel">
      <header><div><span>SAFETY & MODERATION DATA</span><h2>Safety reports</h2><p>Review existing reports and permanently remove a report only when retention policy permits.</p></div><span className="kl71-count">{visible.length} records</span></header>
      <div className="kl71-filters">
        <label>Search reports<input value={search} onChange={event => setSearch(event.target.value)} placeholder="Reason, details, member or report ID"/></label>
        <label>Status<select value={filter} onChange={event => setFilter(event.target.value as typeof filter)}><option value="all">All statuses</option><option value="open">Open</option><option value="reviewing">Under review</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option></select></label>
      </div>
      {loading ? <div className="kl71-empty"><LoaderCircle className="kl71-spin"/> Loading safety reports…</div> : visible.length === 0 ? <div className="kl71-empty"><ShieldCheck size={26}/><strong>No reports found</strong><span>Try another status or search term.</span></div> : <div className="kl71-list">{visible.map(row => <article key={row.id}>
        <div className="kl71-report-head"><div><span className={`kl71-status ${row.status}`}>{row.status}</span><h3>{row.reason}</h3><small>Submitted {new Date(row.created_at).toLocaleString()} · #{row.id.slice(0,8)}</small></div><button type="button" className="kl71-delete" onClick={() => { setDeleteId(row.id); setReason(''); setError(''); }}> <Trash2 size={14}/> Delete report</button></div>
        <div className="kl71-parties"><div><small>Reported by</small><strong>{names[row.reporter_id] || 'Member'}</strong></div><div><small>Reported member</small><strong>{names[row.reported_id] || 'Member'}</strong></div></div>
        {row.details && <p className="kl71-details">{row.details}</p>}
        {deleteId === row.id && <div className="kl71-confirm"><strong>Permanent deletion confirmation</strong><p>This cannot be undone. A minimal audit record will retain the report reference, involved account IDs, original category, timestamp and your reason. The report narrative will not be copied into the audit log.</p><label>Required reason<textarea rows={2} maxLength={1000} value={reason} onChange={event => setReason(event.target.value)} placeholder="Explain why this report must be deleted (minimum 10 characters)."/></label><div><button type="button" disabled={busy || reason.trim().length < 10} onClick={() => void deleteReport()}>{busy ? 'Deleting…' : 'Confirm permanent deletion'}</button><button type="button" className="kl71-cancel" disabled={busy} onClick={() => setDeleteId(null)}>Cancel</button></div></div>}
      </article>)}</div>}
    </section>
    {error && <div className="notice" role="alert">{error}</div>}
    {notice && <div className="notice" role="status">{notice}</div>}
    <p className="kl71-guardrail"><ShieldCheck size={15}/> Scope safeguards: this workspace does not permanently delete authentication accounts, payment transactions, receipts, message bodies, attachments, voice notes, call records or access-investigation logs. Member suspension, report status changes and incident actions remain available in their existing dedicated pages and audit paths.</p>
  </main></div>;
}

function ActivityIcon() {
  return <span aria-hidden="true">◷</span>;
}

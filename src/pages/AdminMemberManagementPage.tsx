import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity, BadgeCheck, Ban, CheckCircle2, ChevronLeft, ChevronRight,
  CreditCard, Download, Eye, LoaderCircle, MapPin,
  RefreshCw, Search, ShieldCheck, UserRound, Users, Wallet, X
} from 'lucide-react';
import { supabase } from '../lib/supabase';

type Props = { HeaderComponent: ComponentType };
type Member = {
  id: string; display_name: string; city: string; country: string; is_visible: boolean;
  is_suspended: boolean; suspension_reason: string | null; suspended_at: string | null;
  created_at: string; birth_date: string | null; bio: string | null; intent: string | null;
  gender: string | null; interested_in: string[] | null; photo_url: string | null; verified_at: string | null;
};
type Payment = { plan_id: string; amount_rwf: number; status: string; created_at: string; paid_at: string | null; payment_method: string | null };
type MemberSnapshot = {
  user_id: string; plan_id: string | null; subscription_status: string | null;
  billing_period: string | null; subscription_ends_at: string | null; last_active_at: string | null;
  matches_count: number; messages_sent_count: number; requests_sent_count: number;
  requests_received_count: number; reports_received_count: number; payment_count: number;
  successful_payment_count: number; pending_payment_count: number; paid_total_rwf: number;
  latest_verification: { status: string; evidence_type: string; created_at: string; reviewed_at: string | null; admin_review_reason: string | null } | null;
  recent_payments: Payment[];
};
type VerificationFilter = 'all' | 'verified' | 'unverified' | 'pending';
type PlanFilter = 'all' | 'free' | 'premium' | 'vip';

function csvCell(value: unknown) {
  const raw = String(value ?? '');
  const safe = /^[\s]*[=+@-]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}
function dateLabel(value: string | null | undefined) { return value ? new Date(value).toLocaleString() : 'Not recorded'; }
function ageFromBirthDate(value: string | null) {
  if (!value) return 'Not provided';
  const birth = new Date(`${value}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return 'Not provided';
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  if (now.getMonth() < birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate())) age--;
  return `${age} years`;
}

export function AdminMemberManagementPage({ HeaderComponent }: Props) {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [snapshots, setSnapshots] = useState<Record<string, MemberSnapshot>>({});
  const [notice, setNotice] = useState('');
  const [snapshotWarning, setSnapshotWarning] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [verificationFilter, setVerificationFilter] = useState<VerificationFilter>('all');
  const [planFilter, setPlanFilter] = useState<PlanFilter>('all');
  const [sort, setSort] = useState<'newest' | 'oldest' | 'name'>('newest');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [suspensionReason, setSuspensionReason] = useState('');
  const [detailMember, setDetailMember] = useState<Member | null>(null);
  const pageSize = 15;

  useEffect(() => {
    let alive = true;
    async function verify() {
      if (!supabase) { setNotice('Supabase is not configured.'); setChecking(false); return; }
      const { data: { user }, error } = await supabase.auth.getUser();
      if (!alive) return;
      if (error || !user) { navigate('/login', { replace: true }); return; }
      const admin = user.app_metadata?.role === 'admin';
      setAllowed(admin); setChecking(false);
      if (!admin) setNotice('This workspace is restricted to administrators.');
    }
    void verify();
    return () => { alive = false; };
  }, [navigate]);

  async function loadMembers() {
    if (!supabase || !allowed) return;
    setLoading(true); setNotice(''); setSnapshotWarning('');
    const { data, error } = await supabase.from('profiles')
      .select('id,display_name,city,country,is_visible,is_suspended,suspension_reason,suspended_at,created_at,birth_date,bio,intent,gender,interested_in,photo_url,verified_at')
      .order('created_at', { ascending: false }).limit(500);
    if (error) {
      setNotice(`Could not load members: ${error.message}`);
      setLoading(false);
      return;
    }
    const rows = (data ?? []) as Member[];
    setMembers(rows);
    setSelectedIds([]);
    if (rows.length) {
      const { data: snapshotData, error: snapshotError } = await supabase.rpc('admin_member_management_snapshot', { p_user_ids: rows.map(row => row.id) });
      if (snapshotError) {
        setSnapshots({});
        setSnapshotWarning(`Member activity and membership summaries are unavailable: ${snapshotError.message}. Apply the Stage 64 SQL migration.`);
      } else {
        const payload = snapshotData as { members?: MemberSnapshot[] } | null;
        setSnapshots(Object.fromEntries((payload?.members ?? []).map(item => [item.user_id, item])));
      }
    } else setSnapshots({});
    setLoading(false);
  }

  useEffect(() => { if (allowed) void loadMembers(); }, [allowed]);

  const filtered = useMemo(() => members.filter(member => {
    const snapshot = snapshots[member.id];
    const text = `${member.display_name} ${member.city} ${member.country} ${member.id}`.toLowerCase();
    const searchMatch = text.includes(search.trim().toLowerCase());
    const statusMatch = statusFilter === 'all' || (statusFilter === 'suspended' ? member.is_suspended : !member.is_suspended);
    const verified = Boolean(member.verified_at);
    const verificationMatch = verificationFilter === 'all'
      || (verificationFilter === 'verified' && verified)
      || (verificationFilter === 'unverified' && !verified && snapshot?.latest_verification?.status !== 'pending')
      || (verificationFilter === 'pending' && !verified && snapshot?.latest_verification?.status === 'pending');
    const plan = snapshot?.plan_id ?? 'unknown';
    const planMatch = planFilter === 'all' || plan === planFilter;
    return searchMatch && statusMatch && verificationMatch && planMatch;
  }).sort((a, b) => sort === 'name'
    ? (a.display_name || '').localeCompare(b.display_name || '')
    : sort === 'oldest' ? a.created_at.localeCompare(b.created_at) : b.created_at.localeCompare(a.created_at)),
  [members, snapshots, search, statusFilter, verificationFilter, planFilter, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleMembers = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  const selectedMembers = members.filter(member => selectedIds.includes(member.id));
  const activeCount = members.filter(member => !member.is_suspended).length;
  const suspendedCount = members.length - activeCount;
  const verifiedCount = members.filter(member => Boolean(member.verified_at)).length;
  const paidCount = members.filter(member => ['premium', 'vip'].includes(snapshots[member.id]?.plan_id ?? '') && snapshots[member.id]?.subscription_status === 'active').length;
  const pageAllSelected = visibleMembers.length > 0 && visibleMembers.every(member => selectedIds.includes(member.id));

  function toggleMember(id: string) {
    setSelectedIds(current => current.includes(id) ? current.filter(item => item !== id) : current.length >= 50 ? current : [...current, id]);
  }
  function toggleVisiblePage() {
    const ids = visibleMembers.map(member => member.id);
    if (ids.every(id => selectedIds.includes(id))) setSelectedIds(current => current.filter(id => !ids.includes(id)));
    else setSelectedIds(current => [...new Set([...current, ...ids])].slice(0, 50));
  }

  async function updateSuspension(ids: string[], suspend: boolean) {
    if (!supabase || !ids.length || busy) return;
    const reason = suspensionReason.trim();
    if (suspend && reason.length < 5) { setNotice('Enter a suspension reason of at least 5 characters before suspending accounts.'); return; }
    const action = suspend ? 'suspend' : 'reactivate';
    if (!window.confirm(`${action === 'suspend' ? 'Suspend' : 'Reactivate'} ${ids.length} selected account${ids.length === 1 ? '' : 's'}?`)) return;
    setBusy(true); setNotice('');
    const { data, error } = await supabase.rpc('admin_bulk_update_member_suspension', {
      p_user_ids: ids, p_suspend: suspend, p_reason: suspend ? reason : null
    });
    if (error) setNotice(`Could not ${action} accounts: ${error.message}`);
    else {
      const changed = Number(data ?? 0);
      setNotice(`${changed} account${changed === 1 ? '' : 's'} ${suspend ? 'suspended' : 'reactivated'}. The action was recorded in the administrator audit log.`);
      setSuspensionReason('');
      setSelectedIds([]);
      await loadMembers();
    }
    setBusy(false);
  }

  function exportMembers() {
    const rows: unknown[][] = [['Member ID', 'Display name', 'City', 'Country', 'Joined', 'Account status', 'Profile visibility', 'Verification', 'Membership plan', 'Membership status', 'Last activity', 'Matches', 'Messages sent', 'Reports received']];
    filtered.forEach(member => {
      const snap = snapshots[member.id];
      rows.push([member.id, member.display_name, member.city, member.country, member.created_at,
        member.is_suspended ? 'Suspended' : 'Active', member.is_visible ? 'Visible' : 'Hidden', member.verified_at ? 'Verified' : (snap?.latest_verification?.status ?? 'Unverified'),
        snap?.plan_id ?? 'free', snap?.subscription_status ?? 'unknown', snap?.last_active_at ?? '', snap?.matches_count ?? 0,
        snap?.messages_sent_count ?? 0, snap?.reports_received_count ?? 0]);
    });
    const csv = '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `kithalovers-members-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
  }

  if (checking) return <div className="app-page"><HeaderComponent /><main className="wrap kl64-page"><p>Checking administrator access…</p></main></div>;
  if (!allowed) return <div className="app-page"><HeaderComponent /><main className="wrap kl64-page"><h1>Administrator access required</h1><p>{notice || 'This workspace is restricted to administrators.'}</p><Link to="/" className="button button-small">Return home</Link></main></div>;

  return <div className="app-page"><HeaderComponent /><main className="wrap kl64-page">
    <section className="kl64-hero">
      <div><span className="kl64-kicker"><ShieldCheck size={15} /> KITHALOVERS · ADMINISTRATION</span><h1>Member administration<span>.</span></h1><p>Manage accounts, review trust status and understand member activity from one secure workspace.</p><div className="kl64-hero-meta"><span>● Administrator workspace</span><span>Latest 500 member records</span><span>Bulk actions limited to 50 accounts</span></div></div>
      <div className="kl64-hero-actions"><button type="button" onClick={() => void loadMembers()} disabled={loading || busy}><RefreshCw size={15} className={loading ? 'kl64-spin' : ''} /> Refresh directory</button><Link to="/admin/dashboard">Admin overview →</Link></div>
    </section>

    <section className="kl64-stat-grid">
      <article><span className="kl64-stat-icon violet"><Users size={19} /></span><strong>{members.length.toLocaleString()}</strong><b>Members loaded</b><small>Most recent records</small></article>
      <article><span className="kl64-stat-icon green"><CheckCircle2 size={19} /></span><strong>{activeCount.toLocaleString()}</strong><b>Not suspended</b><small>Accounts currently active</small></article>
      <article><span className="kl64-stat-icon rose"><Ban size={19} /></span><strong>{suspendedCount.toLocaleString()}</strong><b>Suspended</b><small>Restricted accounts</small></article>
      <article><span className="kl64-stat-icon blue"><BadgeCheck size={19} /></span><strong>{verifiedCount.toLocaleString()}</strong><b>Verified profiles</b><small>Approved identity checks</small></article>
      <article><span className="kl64-stat-icon amber"><CreditCard size={19} /></span><strong>{paidCount.toLocaleString()}</strong><b>Active paid members</b><small>Premium and VIP subscriptions</small></article>
    </section>

    {notice && <div className="notice" role="status">{notice}</div>}
    {snapshotWarning && <div className="notice" role="status">{snapshotWarning}</div>}

    <section className="kl64-directory">
      <div className="kl64-section-head"><div><span>MEMBER DIRECTORY</span><h2>All member accounts</h2><p>Search, filter, inspect and manage member records.</p></div><div className="kl64-head-actions"><button type="button" onClick={exportMembers} disabled={!filtered.length}><Download size={15} /> Export CSV</button><span>{filtered.length.toLocaleString()} results</span></div></div>
      <div className="kl64-filter-grid">
        <label className="kl64-search"><span>Search members</span><div><Search size={16} /><input value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder="Name, location or member ID" /></div></label>
        <label><span>Account status</span><select value={statusFilter} onChange={event => { setStatusFilter(event.target.value as typeof statusFilter); setPage(1); }}><option value="all">All accounts</option><option value="active">Active</option><option value="suspended">Suspended</option></select></label>
        <label><span>Verification</span><select value={verificationFilter} onChange={event => { setVerificationFilter(event.target.value as VerificationFilter); setPage(1); }}><option value="all">All verification states</option><option value="verified">Verified</option><option value="pending">Pending review</option><option value="unverified">Not verified</option></select></label>
        <label><span>Membership</span><select value={planFilter} onChange={event => { setPlanFilter(event.target.value as PlanFilter); setPage(1); }}><option value="all">All plans</option><option value="free">Free</option><option value="premium">Premium</option><option value="vip">VIP</option></select></label>
        <label><span>Sort by</span><select value={sort} onChange={event => { setSort(event.target.value as typeof sort); setPage(1); }}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name A–Z</option></select></label>
      </div>

      {selectedIds.length > 0 && <div className="kl64-bulk-bar"><div><strong>{selectedIds.length} selected</strong><small>Select up to 50 accounts per operation.</small></div><input aria-label="Reason for bulk suspension" value={suspensionReason} onChange={event => setSuspensionReason(event.target.value)} maxLength={500} placeholder="Required reason when suspending" /><button type="button" className="danger" disabled={busy || !selectedMembers.some(member => !member.is_suspended)} onClick={() => void updateSuspension(selectedIds, true)}>{busy ? 'Working…' : 'Suspend selected'}</button><button type="button" className="secondary" disabled={busy || !selectedMembers.some(member => member.is_suspended)} onClick={() => void updateSuspension(selectedIds, false)}>Reactivate selected</button><button type="button" className="kl64-clear-selection" onClick={() => setSelectedIds([])}>Clear</button></div>}

      {loading ? <div className="kl64-empty"><LoaderCircle className="kl64-spin" size={24} /> Loading member records…</div> : !filtered.length ? <div className="kl64-empty"><Users size={28} /><h3>No members match these filters</h3><p>Try another search or clear one or more filters.</p><button type="button" onClick={() => { setSearch(''); setStatusFilter('all'); setVerificationFilter('all'); setPlanFilter('all'); setSort('newest'); setPage(1); }}>Clear filters</button></div> : <>
        <div className="kl64-table-wrap"><table className="kl64-table"><thead><tr><th><input type="checkbox" aria-label="Select visible members" checked={pageAllSelected} onChange={toggleVisiblePage} /></th><th>MEMBER</th><th>LOCATION</th><th>MEMBERSHIP</th><th>VERIFICATION</th><th>ACCOUNT</th><th>ACTIONS</th></tr></thead><tbody>{visibleMembers.map(member => {
          const snap = snapshots[member.id];
          const verification = member.verified_at ? 'Verified' : snap?.latest_verification?.status === 'pending' ? 'Pending' : 'Unverified';
          return <tr key={member.id}>
            <td><input type="checkbox" aria-label={`Select ${member.display_name || 'member'}`} checked={selectedIds.includes(member.id)} disabled={!selectedIds.includes(member.id) && selectedIds.length >= 50} onChange={() => toggleMember(member.id)} /></td>
            <td><div className="kl64-person"><span className="kl64-avatar">{member.photo_url ? <img src={member.photo_url} alt="" /> : (member.display_name || '?').trim().slice(0, 1).toUpperCase()}</span><div><strong>{member.display_name || 'Unnamed member'}</strong><small>{member.id.slice(0, 8)} · Joined {new Date(member.created_at).toLocaleDateString()}</small></div></div></td>
            <td><span className="kl64-location"><MapPin size={13} /> {[member.city, member.country].filter(Boolean).join(', ') || 'Not provided'}</span></td>
            <td><span className={`kl64-plan kl64-plan-${snap?.plan_id ?? 'unknown'}`}>{(snap?.plan_id ?? 'Unknown').toUpperCase()}</span><small className="kl64-sub-status">{snap?.subscription_status ?? 'Summary unavailable'}</small></td>
            <td><span className={`kl64-verification ${verification.toLowerCase()}`}>{verification}</span></td>
            <td><span className={`kl64-account ${member.is_suspended ? 'suspended' : 'active'}`}>{member.is_suspended ? 'Suspended' : 'Active'}</span><small className="kl64-sub-status">{member.is_visible ? 'Profile visible' : 'Profile hidden'}</small></td>
            <td><div className="kl64-row-actions"><button type="button" onClick={() => setDetailMember(member)}><Eye size={14} /> Details</button>{member.is_suspended ? <button type="button" className="reactivate" disabled={busy} onClick={() => void updateSuspension([member.id], false)}>Reactivate</button> : <button type="button" className="suspend" disabled={busy} onClick={() => { setSelectedIds([member.id]); setSuspensionReason(''); }}>Suspend</button>}</div></td>
          </tr>;
        })}</tbody></table></div>
        <div className="kl64-pagination"><span>Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of {filtered.length}</span><div><button type="button" disabled={safePage <= 1} onClick={() => setPage(value => Math.max(1, value - 1))}><ChevronLeft size={16} /> Previous</button><strong>Page {safePage} of {totalPages}</strong><button type="button" disabled={safePage >= totalPages} onClick={() => setPage(value => Math.min(totalPages, value + 1))}>Next <ChevronRight size={16} /></button></div></div>
      </>}
    </section>

    <p className="kl64-privacy-note"><ShieldCheck size={15} /> Member activity is shown as aggregate counts and an administrator-only activity timestamp. Private message content, call room details and verification evidence files are not displayed in this workspace. All suspension changes are recorded by the database audit trigger.</p>

    {detailMember && <div className="kl64-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setDetailMember(null); }}><section className="kl64-detail-modal" role="dialog" aria-modal="true" aria-labelledby="kl64-detail-title">
      <header><div><span>MEMBER RECORD</span><h2 id="kl64-detail-title">{detailMember.display_name || 'Unnamed member'}</h2><small>{detailMember.id}</small></div><button type="button" aria-label="Close member details" onClick={() => setDetailMember(null)}><X size={20} /></button></header>
      <div className="kl64-detail-content"><div className="kl64-detail-columns">
        <article><h3><UserRound size={16} /> Profile</h3><dl><dt>Age</dt><dd>{ageFromBirthDate(detailMember.birth_date)}</dd><dt>Location</dt><dd>{[detailMember.city, detailMember.country].filter(Boolean).join(', ') || 'Not provided'}</dd><dt>Connection goal</dt><dd>{detailMember.intent || 'Not provided'}</dd><dt>Gender</dt><dd>{detailMember.gender || 'Not provided'}</dd><dt>Interested in</dt><dd>{detailMember.interested_in?.join(', ') || 'Not provided'}</dd><dt>Joined</dt><dd>{dateLabel(detailMember.created_at)}</dd><dt>Profile visibility</dt><dd>{detailMember.is_visible ? 'Visible' : 'Hidden'}</dd></dl>{detailMember.bio && <p className="kl64-bio">{detailMember.bio}</p>}</article>
        <article><h3><Activity size={16} /> Account activity</h3><dl><dt>Last activity</dt><dd>{dateLabel(snapshots[detailMember.id]?.last_active_at)}</dd><dt>Matches</dt><dd>{(snapshots[detailMember.id]?.matches_count ?? 0).toLocaleString()}</dd><dt>Messages sent</dt><dd>{(snapshots[detailMember.id]?.messages_sent_count ?? 0).toLocaleString()}</dd><dt>Requests sent / received</dt><dd>{snapshots[detailMember.id]?.requests_sent_count ?? 0} / {snapshots[detailMember.id]?.requests_received_count ?? 0}</dd><dt>Reports received</dt><dd>{(snapshots[detailMember.id]?.reports_received_count ?? 0).toLocaleString()}</dd></dl></article>
        <article><h3><BadgeCheck size={16} /> Verification</h3><dl><dt>Profile status</dt><dd>{detailMember.verified_at ? 'Verified' : 'Not verified'}</dd><dt>Verified at</dt><dd>{dateLabel(detailMember.verified_at)}</dd><dt>Latest request</dt><dd>{snapshots[detailMember.id]?.latest_verification?.status ?? 'No request'}</dd><dt>Evidence type</dt><dd>{snapshots[detailMember.id]?.latest_verification?.evidence_type?.replace(/_/g, ' ') ?? '—'}</dd><dt>Submitted</dt><dd>{dateLabel(snapshots[detailMember.id]?.latest_verification?.created_at)}</dd><dt>Reviewed</dt><dd>{dateLabel(snapshots[detailMember.id]?.latest_verification?.reviewed_at)}</dd></dl>{snapshots[detailMember.id]?.latest_verification?.admin_review_reason && <p className="kl64-bio">Review note: {snapshots[detailMember.id]?.latest_verification?.admin_review_reason}</p>}</article>
        <article><h3><CreditCard size={16} /> Membership & payments</h3><dl><dt>Plan</dt><dd>{(snapshots[detailMember.id]?.plan_id ?? 'free').toUpperCase()}</dd><dt>Subscription status</dt><dd>{snapshots[detailMember.id]?.subscription_status ?? 'Unknown'}</dd><dt>Billing period</dt><dd>{snapshots[detailMember.id]?.billing_period ?? '—'}</dd><dt>Expires</dt><dd>{dateLabel(snapshots[detailMember.id]?.subscription_ends_at)}</dd><dt>Payments submitted</dt><dd>{snapshots[detailMember.id]?.payment_count ?? 0}</dd><dt>Successful / pending</dt><dd>{snapshots[detailMember.id]?.successful_payment_count ?? 0} / {snapshots[detailMember.id]?.pending_payment_count ?? 0}</dd><dt>Total paid</dt><dd>RWF {(snapshots[detailMember.id]?.paid_total_rwf ?? 0).toLocaleString()}</dd></dl></article>
      </div>
      <article className="kl64-payment-history"><h3><Wallet size={16} /> Recent payment activity</h3>{(snapshots[detailMember.id]?.recent_payments ?? []).length ? <div className="kl64-payment-list">{snapshots[detailMember.id].recent_payments.map((payment, index) => <div key={`${payment.created_at}-${index}`}><span><strong>{payment.plan_id.toUpperCase()} · RWF {Number(payment.amount_rwf).toLocaleString()}</strong><small>{dateLabel(payment.paid_at || payment.created_at)} · {payment.payment_method || 'Payment method not recorded'}</small></span><b className={`kl64-payment-status ${payment.status}`}>{payment.status}</b></div>)}</div> : <p>No payment records found.</p>}</article>
      {detailMember.is_suspended && <div className="kl64-suspension-note"><Ban size={15} /><span><strong>Account suspended</strong>{detailMember.suspension_reason || 'No reason recorded'}<small>{dateLabel(detailMember.suspended_at)}</small></span></div>}
      </div>
      <footer><span>Private administrative record · Do not share outside authorized operations.</span><button type="button" onClick={() => setDetailMember(null)}>Close</button></footer>
    </section></div>}
  </main></div>;
}

import { useEffect, useState, type ComponentType } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Heart, MessageCircle, ShieldCheck, Users, Flag, Ban, LoaderCircle, Trash2, BadgeCheck, BarChart3, Activity, PhoneCall, Wallet, UserPlus, Radio, CreditCard } from 'lucide-react';
import { supabase } from '../lib/supabase';

type AdminPageProps = { HeaderComponent: ComponentType };

type DailyMetric = { day: string; total: number };
type AdminOverview = {
  members: number; suspended: number; matches: number; messages: number;
  pending_reports: number; pending_verifications: number; pending_deletions: number;
  active_7d: number; registrations: DailyMetric[]; messages_daily: DailyMetric[];
  new_today: number; new_7d: number; new_30d: number; online_now: number;
  calls_30d: number; calls_failed_30d: number; calls_active_now: number;
  paid_members_active: number; pending_payments: number; revenue_30d_rwf: number;
  email_failed_24h: number; calls_daily: DailyMetric[]; revenue_daily: DailyMetric[];
};
export function AdminDashboardPage({ HeaderComponent }: AdminPageProps) {
  const navigate = useNavigate();
  const [checking,setChecking] = useState(true);
  const [allowed,setAllowed] = useState(false);
  const [loading,setLoading] = useState(false);
  const [overview,setOverview] = useState<AdminOverview|null>(null);
  const [error,setError] = useState('');
  useEffect(()=>{
    let alive=true;
    if (!supabase) {setError('Supabase is not configured.');setChecking(false);return;}
    void supabase.auth.getUser().then(({data})=>{
      if(!alive)return;
      if(!data.user){navigate('/login');return;}
      setAllowed(data.user.app_metadata?.role==='admin');setChecking(false);
    });
    return ()=>{alive=false;};
  },[navigate]);
  useEffect(()=>{
    if(!allowed||!supabase)return;
    let active=true;
    const load=async()=>{
      setLoading(true);setError('');
      const {data,error:rpcError}=await supabase!.rpc('admin_command_center_overview');
      if(!active)return;
      if(rpcError)setError(`Could not load command center analytics: ${rpcError.message}. Apply the Stage 62 SQL migration.`);
      else setOverview(data as AdminOverview);
      setLoading(false);
    };
    void load();
    return ()=>{active=false;};
  },[allowed]);
  const [range,setRange] = useState<'registrations'|'messages'|'calls'|'revenue'>('registrations');
  const [refreshing,setRefreshing] = useState(false);
  const refresh = async () => {
    if (!supabase || !allowed) return;
    setRefreshing(true);setError('');
    const {data,error:rpcError}=await supabase.rpc('admin_command_center_overview');
    if(rpcError)setError(`Could not refresh analytics: ${rpcError.message}`);
    else setOverview(data as AdminOverview);
    setRefreshing(false);
  };
  const stats = overview ? [
    {label:'Total members',value:overview.members,Icon:Users,tone:'violet',detail:'Registered profiles'},
    {label:'Active members',value:overview.active_7d,Icon:Heart,tone:'teal',detail:'Last 7 days'},
    {label:'Total matches',value:overview.matches,Icon:Heart,tone:'pink',detail:'Member connections'},
    {label:'Messages sent',value:overview.messages,Icon:MessageCircle,tone:'blue',detail:'Platform engagement'},
    {label:'Pending reports',value:overview.pending_reports,Icon:Flag,tone:'amber',detail:'Requires review'},
    {label:'Suspended members',value:overview.suspended,Icon:Ban,tone:'red',detail:'Safety enforcement'},
    {label:'Verifications',value:overview.pending_verifications,Icon:BadgeCheck,tone:'violet',detail:'Pending requests'},
    {label:'Deletion requests',value:overview.pending_deletions,Icon:Trash2,tone:'slate',detail:'Account requests'}
  ] : [];
  const chartRows = overview ? (range==='registrations'?overview.registrations:range==='messages'?overview.messages_daily:range==='calls'?overview.calls_daily:overview.revenue_daily) : [];
  const maxChart = Math.max(1,...chartRows.map(r=>r.total));
  const totalChart = chartRows.reduce((sum,r)=>sum+r.total,0);
  const chartHeading = range==='registrations'?'New registrations':range==='messages'?'Messages sent':range==='calls'?'Calls started':'Membership revenue';
  const chartTotal = range==='revenue'?`RWF ${totalChart.toLocaleString()}`:totalChart.toLocaleString();
  return <div className="app-page"><HeaderComponent/><main className="wrap stage40-redesign">
    <section className="s40-hero">
      <div className="s40-hero-glow"/>
      <div className="s40-hero-content">
        <span className="s40-kicker"><BarChart3 size={15}/> KITHALOVERS ADMINISTRATION</span>
        <h1>Platform intelligence<span className="s40-dot">.</span></h1>
        <p>Your community, engagement and safety operations — all in one place.</p>
        <div className="s40-hero-foot"><span className="s40-live"><span/> Overview dashboard</span><span>Last 14 days of activity</span></div>
      </div>
      <div className="s40-hero-actions"><button type="button" onClick={()=>void refresh()} disabled={!allowed||refreshing} className="s40-refresh">{refreshing?'Refreshing…':'↻ Refresh data'}</button><Link to="/admin/moderation" className="s40-review">Review reports →</Link></div>
    </section>
    {checking ? <div className="s40-state">Checking administrator access…</div> : !allowed ? <div className="s40-state">Administrator access required.</div> : <>
      {loading && !overview && <div className="s40-state">Loading platform analytics…</div>}
      {error && <div className="notice" role="alert">{error}</div>}
      {overview && <>
        <div className="s40-section-heading"><div><span className="s40-overline">AT A GLANCE</span><h2>Platform overview</h2><p>Key numbers across your community</p></div><span className="s40-section-pill">8 key indicators</span></div>
        <div className="s40-stat-grid">{stats.map(({label,value,Icon,tone,detail})=><article className={`s40-stat s40-${tone}`} key={label}><div className="s40-stat-head"><span className="s40-stat-icon"><Icon size={20}/></span><span className="s40-stat-spark">●</span></div><div className="s40-stat-value">{value.toLocaleString()}</div><div className="s40-stat-label">{label}</div><div className="s40-stat-detail">{detail}</div></article>)}</div>
        <div className="s40-section-heading s62-pulse-heading"><div><span className="s40-overline">LIVE OPERATIONS</span><h2>Operational pulse</h2><p>Recent growth, presence, calling and membership activity</p></div><span className="s62-updated"><Activity size={14}/> Latest database snapshot</span></div>
        <div className="s62-stat-grid">
          <article><span className="s62-stat-icon s62-violet"><UserPlus size={19}/></span><strong>{overview.new_today.toLocaleString()}</strong><b>New today</b><small>{overview.new_7d.toLocaleString()} in the last 7 days · {overview.new_30d.toLocaleString()} in 30 days</small></article>
          <article><span className="s62-stat-icon s62-green"><Radio size={19}/></span><strong>{overview.online_now.toLocaleString()}</strong><b>Recently online</b><small>Heartbeat recorded in the last 2 minutes · {overview.active_7d.toLocaleString()} active in 7 days</small></article>
          <article><span className="s62-stat-icon s62-blue"><PhoneCall size={19}/></span><strong>{overview.calls_30d.toLocaleString()}</strong><b>Calls in 30 days</b><small>{overview.calls_active_now.toLocaleString()} active now · {overview.calls_failed_30d.toLocaleString()} missed or rejected</small></article>
          <article><span className="s62-stat-icon s62-pink"><Heart size={19}/></span><strong>{overview.paid_members_active.toLocaleString()}</strong><b>Active paid members</b><small>Current active Premium and VIP subscriptions</small></article>
          <article><span className="s62-stat-icon s62-amber"><CreditCard size={19}/></span><strong>{overview.pending_payments.toLocaleString()}</strong><b>Pending payments</b><small>Membership transactions awaiting review or completion</small></article>
          <article><span className="s62-stat-icon s62-teal"><Wallet size={19}/></span><strong>RWF {overview.revenue_30d_rwf.toLocaleString()}</strong><b>Collected in 30 days</b><small>Successful membership payments by paid date</small></article>
          <article><span className="s62-stat-icon s62-red"><Activity size={19}/></span><strong>{overview.email_failed_24h.toLocaleString()}</strong><b>Email delivery failures</b><small>Failed notification attempts in the last 24 hours</small></article>
        </div>
        <div className="s40-section-heading s40-activity-heading"><div><span className="s40-overline">ACTIVITY & GROWTH</span><h2>Community trends</h2><p>Daily activity across the last two weeks</p></div></div>
        <section className="s40-analytics">
          <div className="s40-analytics-top"><div><span className="s40-overline">{range==='registrations'?'MEMBER GROWTH':range==='messages'?'ENGAGEMENT':range==='calls'?'CALL ACTIVITY':'MEMBERSHIP REVENUE'}</span><h3>{chartHeading}</h3><div className="s40-analytics-total">{chartTotal} <span>in 14 days</span></div></div><div className="s40-switch" role="group" aria-label="Chart metric"><button className={range==='registrations'?'active':''} onClick={()=>setRange('registrations')}>Registrations</button><button className={range==='messages'?'active':''} onClick={()=>setRange('messages')}>Messages</button><button className={range==='calls'?'active':''} onClick={()=>setRange('calls')}>Calls</button><button className={range==='revenue'?'active':''} onClick={()=>setRange('revenue')}>Revenue</button></div></div>
          <div className="s40-plot" role="img" aria-label={chartRows.map(r=>`${r.day}: ${r.total}`).join(', ')}><div className="s40-gridlines"><span/><span/><span/><span/></div>{chartRows.map(r=><div className="s40-column" key={r.day} title={`${r.day}: ${r.total}`}><div className="s40-column-count">{range==='revenue'?(r.total>=1000000?`${(r.total/1000000).toFixed(1)}m`:r.total>=1000?`${Math.round(r.total/1000)}k`:r.total):r.total}</div><div className="s40-column-track"><div className="s40-column-bar" style={{height:`${r.total===0?0:Math.max(5,r.total/maxChart*100)}%`}}/></div><span className="s40-column-date">{r.day.slice(5)}</span></div>)}</div>
          <div className="s40-chart-footer"><span>Daily totals · database dates{range==='revenue'?' · RWF':''}</span><span>Aggregate metrics only · no private message content</span></div>
        </section>
        <div className="s40-section-heading s40-actions-heading"><div><span className="s40-overline">WORKSPACE</span><h2>Management shortcuts</h2><p>Jump straight into daily operations</p></div></div>
        <div className="s40-shortcuts"><Link to="/admin/monitoring"><Activity size={20}/><span><strong>System monitoring</strong><small>Errors, service health and incidents</small></span><span className="s40-arrow">↗</span></Link><Link to="/admin/users"><Users size={20}/><span><strong>Member management</strong><small>Accounts and suspensions</small></span><span className="s40-arrow">↗</span></Link><Link to="/admin/moderation"><Flag size={20}/><span><strong>Moderation reports</strong><small>Review flagged activity</small></span><span className="s40-arrow">↗</span></Link><Link to="/admin/message-access"><ShieldCheck size={20}/><span><strong>Message access</strong><small>Controlled investigations and access audit</small></span><span className="s40-arrow">↗</span></Link><Link to="/admin/verifications"><BadgeCheck size={20}/><span><strong>Verification requests</strong><small>Trust and identity reviews</small></span><span className="s40-arrow">↗</span></Link><Link to="/admin/deletion-requests"><Trash2 size={20}/><span><strong>Deletion requests</strong><small>Account data requests</small></span><span className="s40-arrow">↗</span></Link><Link to="/admin/audit-logs"><BarChart3 size={20}/><span><strong>Audit logs</strong><small>Administrative activity</small></span><span className="s40-arrow">↗</span></Link><Link to="/admin/membership-payments"><CreditCard size={20}/><span><strong>Membership payments</strong><small>Review payment submissions</small></span><span className="s40-arrow">↗</span></Link><Link to="/admin/platform-configuration"><Activity size={20}/><span><strong>Platform configuration</strong><small>Central feature flags and availability settings</small></span><span className="s40-arrow">↗</span></Link></div>
        <p className="s40-disclaimer">Presence metrics count recent server-recorded activity and do not expose individual members’ private last-seen settings. Revenue includes successful membership transactions only. Analytics are aggregate-only and never include private message content.</p>
      </>}
    </>}
  </main></div>;
}

export function AdminModerationPage({ HeaderComponent }: AdminPageProps) {
  type ReportRow = { id: string; reporter_id: string; reported_id: string; reason: string; details: string; status: 'open' | 'reviewing' | 'resolved' | 'dismissed'; created_at: string };
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<'all' | ReportRow['status']>('open');
  const [notice, setNotice] = useState('');
  const [search,setSearch] = useState('');
  const [sort,setSort] = useState<'newest'|'oldest'>('newest');
  const [page,setPage] = useState(1);
  const [busyId,setBusyId] = useState<string|null>(null);

  useEffect(() => {
    let alive = true;
    async function verify() {
      if (!supabase) { setNotice('Supabase is not configured.'); setChecking(false); return; }
      const { data: { user } } = await supabase.auth.getUser();
      if (!alive) return;
      if (!user) { navigate('/login'); return; }
      const admin = user.app_metadata?.role === 'admin';
      setAllowed(admin); setChecking(false);
      if (!admin) setNotice('This area is restricted to authorized moderators.');
    }
    void verify();
    return () => { alive = false; };
  }, [navigate]);

  async function loadReports() {
    if (!supabase || !allowed) return;
    setLoading(true); setNotice('');
    const query = supabase.from('reports').select('id,reporter_id,reported_id,reason,details,status,created_at').order('created_at', { ascending: false }).limit(200);
    const { data, error } = filter === 'all' ? await query : await query.eq('status', filter);
    if (error) { setNotice(`Could not load reports: ${error.message}`); setLoading(false); return; }
    const rows = (data ?? []) as ReportRow[];
    setReports(rows);
    const ids = [...new Set(rows.flatMap(r => [r.reporter_id, r.reported_id]))];
    if (ids.length) {
      const { data: profiles } = await supabase.from('profiles').select('id,display_name').in('id', ids);
      setNames(Object.fromEntries((profiles ?? []).map(p => [p.id, p.display_name || 'Member'] )));
    } else setNames({});
    setLoading(false);
  }
  useEffect(() => { if (allowed) void loadReports(); }, [allowed, filter]);

  async function updateStatus(report: ReportRow, status: ReportRow['status']) {
    if (!supabase) return;
    if (!window.confirm(`Change report #${report.id.slice(0,8)} to ${status}?`)) return;
    setBusyId(report.id); setNotice('');
    const { error } = await supabase.from('reports').update({ status }).eq('id', report.id);
    if (error) { setNotice(`Could not update report: ${error.message}`); setBusyId(null); return; }
    setNotice(`Report marked ${status}.`);
    await loadReports(); setBusyId(null);
  }

  const visibleReports=reports.filter(r=>`${r.reason} ${r.details} ${r.id} ${names[r.reporter_id]||''} ${names[r.reported_id]||''}`.toLowerCase().includes(search.trim().toLowerCase())).sort((a,b)=>sort==='newest'?b.created_at.localeCompare(a.created_at):a.created_at.localeCompare(b.created_at));
  const totalPages=Math.max(1,Math.ceil(visibleReports.length/12));
  const pagedReports=visibleReports.slice((Math.min(page,totalPages)-1)*12,Math.min(page,totalPages)*12);
  if (checking) return <div className="app-page"><HeaderComponent/><main className="wrap moderation-page"><p>Checking moderator access…</p></main></div>;
  if (!allowed) return <div className="app-page"><HeaderComponent/><main className="wrap moderation-page"><div className="app-title"><div><div className="eyebrow">KithaLovers safety</div><h1>Moderator access required</h1><p>{notice || 'This page is only available to authorized moderators.'}</p></div></div><Link to="/" className="button button-small">Return home</Link></main></div>;
  return <div className="app-page"><HeaderComponent/><main className="discover-app wrap moderation-page kl-admin-pro">
    <div className="app-title"><div><div className="eyebrow">Trust & safety · Case management</div><h1>Moderation dashboard</h1><p>Search, triage and resolve member reports with a clear audit-friendly workflow.</p></div><Link to="/admin/message-access" className="button button-small button-outline"><ShieldCheck size={15}/> Message access</Link><button className="button button-small button-outline" onClick={() => void loadReports()} disabled={loading}><LoaderCircle size={15} className={loading ? 'spin' : ''}/> Refresh</button></div>
    <section className="connection-section moderation-panel">
      <div className="s41-summary"><div><strong>{reports.length}</strong><span>Loaded cases</span></div><div><strong>{reports.filter(r=>r.status==='open').length}</strong><span>Open</span></div><div><strong>{reports.filter(r=>r.status==='reviewing').length}</strong><span>Under review</span></div><div><strong>{reports.filter(r=>r.status==='resolved').length}</strong><span>Resolved</span></div></div>
      <div className="moderation-toolbar s41-toolbar"><label>Report status<select value={filter} onChange={e => setFilter(e.target.value as typeof filter)}><option value="open">Open</option><option value="reviewing">Under review</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option><option value="all">All statuses</option></select></label><label>Search cases<input value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}} placeholder="Reason, member, details or ID" /></label><label>Sort<select value={sort} onChange={e=>setSort(e.target.value as typeof sort)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label><span className="moderation-count">{visibleReports.length} matching</span></div>
      {loading ? <div className="notice">Loading reports…</div> : visibleReports.length === 0 ? <div className="moderation-empty"><ShieldCheck size={28}/><h2>No reports in this view</h2><p>There are no reports matching this status filter.</p></div> : <div className="moderation-list">{pagedReports.map(report => <article className="moderation-report" key={report.id}>
        <div className="moderation-report-top"><div><span className={`report-status status-${report.status}`}>{report.status.replace('_',' ')}</span><h2>{report.reason}</h2><p className="moderation-date">Submitted {new Date(report.created_at).toLocaleString()}</p></div><span className="moderation-id">#{report.id.slice(0,8)}</span></div>
        <div className="moderation-members"><div><small>Reported by</small><strong>{names[report.reporter_id] || 'Member'}</strong><code>{report.reporter_id.slice(0,8)}…</code></div><div><small>Reported member</small><strong>{names[report.reported_id] || 'Member'}</strong><code>{report.reported_id.slice(0,8)}…</code></div></div>
        {report.details && <p className="moderation-details">{report.details}</p>}
        <div className="moderation-actions"><label>Update status<select disabled={busyId===report.id} aria-label={`Status for report ${report.id}`} value={report.status} onChange={e => void updateStatus(report, e.target.value as ReportRow['status'])}><option value="open">Open</option><option value="reviewing">Under review</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option></select></label></div>
      </article>)}</div>}
      {visibleReports.length>12 && <div className="s41-pagination"><button disabled={page<=1} onClick={()=>setPage(p=>Math.max(1,p-1))}>Previous</button><span>Page {Math.min(page,totalPages)} of {totalPages}</span><button disabled={page>=totalPages} onClick={()=>setPage(p=>Math.min(totalPages,p+1))}>Next</button></div>}
    </section>
    {notice && <div className="notice" role="status">{notice}</div>}
    <p className="moderation-footnote">This dashboard records report status only. It does not automatically suspend members or verify their identity. Investigate reports consistently and follow your published safety policy.</p>
  </main></div>;
}

export function AdminUsersPage({ HeaderComponent }: AdminPageProps) {
  type Member = { id: string; display_name: string; city: string; country: string; is_visible: boolean; is_suspended: boolean; suspension_reason: string | null; created_at: string };
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter,setStatusFilter] = useState<'all'|'active'|'suspended'>('all');
  const [sort,setSort] = useState<'newest'|'oldest'|'name'>('newest');
  const [page,setPage] = useState(1);
  const [busyId,setBusyId] = useState<string|null>(null);
  const [reasonById, setReasonById] = useState<Record<string, string>>({});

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

  async function loadMembers() {
    if (!supabase || !allowed) return;
    setLoading(true); setNotice('');
    const { data, error } = await supabase.from('profiles').select('id,display_name,city,country,is_visible,is_suspended,suspension_reason,created_at').order('created_at', { ascending: false }).limit(500);
    if (error) setNotice(`Could not load members: ${error.message}`);
    else setMembers((data ?? []) as Member[]);
    setLoading(false);
  }
  useEffect(() => { if (allowed) void loadMembers(); }, [allowed]);

  async function setSuspended(member: Member, suspend: boolean) {
    if (!supabase) return;
    const reason = (reasonById[member.id] ?? member.suspension_reason ?? '').trim();
    if (suspend && reason.length < 5) { setNotice('Enter a suspension reason of at least 5 characters before suspending this account.'); return; }
    if (!window.confirm(`${suspend?'Suspend':'Reactivate'} ${member.display_name||'this member'}?`)) return;
    setBusyId(member.id); setNotice('');
    const { error } = await supabase.from('profiles').update({ is_suspended: suspend, suspension_reason: suspend ? reason : null, suspended_at: suspend ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq('id', member.id);
    if (error) { setNotice(`Could not ${suspend ? 'suspend' : 'reactivate'} account: ${error.message}`); setBusyId(null); return; }
    setNotice(`${member.display_name || 'Member'} account ${suspend ? 'suspended' : 'reactivated'}.`);
    await loadMembers(); setBusyId(null);
  }

  if (checking) return <div className="app-page"><HeaderComponent/><main className="wrap moderation-page"><p>Checking administrator access…</p></main></div>;
  if (!allowed) return <div className="app-page"><HeaderComponent/><main className="wrap moderation-page"><div className="app-title"><div><div className="eyebrow">KithaLovers safety</div><h1>Administrator access required</h1><p>{notice || 'This page is only available to administrators.'}</p></div></div><Link to="/" className="button button-small">Return home</Link></main></div>;
  const filtered = members.filter(m => `${m.display_name} ${m.city} ${m.country} ${m.id}`.toLowerCase().includes(search.toLowerCase()) && (statusFilter==='all'||(statusFilter==='suspended'?m.is_suspended:!m.is_suspended))).sort((a,b)=>sort==='name'?(a.display_name||'').localeCompare(b.display_name||''):sort==='oldest'?a.created_at.localeCompare(b.created_at):b.created_at.localeCompare(a.created_at));
  const totalPages=Math.max(1,Math.ceil(filtered.length/15));
  const visibleMembers=filtered.slice((Math.min(page,totalPages)-1)*15,Math.min(page,totalPages)*15);
  const activeCount=members.filter(m=>!m.is_suspended).length;
  const suspendedCount=members.length-activeCount;
  const visibleCount=members.filter(m=>m.is_visible).length;
  return <div className="app-page"><HeaderComponent/><main className="wrap s41-users">
    <section className="s41-users-hero">
      <div><span className="s41-users-eyebrow"><Users size={15}/> KITHALOVERS · ADMINISTRATION</span>
      <h1>Member management<span>.</span></h1>
      <p>Monitor your community, review member accounts and take informed moderation actions.</p>
      <div className="s41-users-hero-meta"><span>● Administrator workspace</span><span>Up to 500 recent members loaded</span></div></div>
      <div className="s41-users-hero-buttons"><button className="s41-users-refresh" type="button" onClick={()=>void loadMembers()} disabled={loading}><LoaderCircle size={16} className={loading?'spin':''}/>{loading?'Refreshing…':'Refresh members'}</button><Link className="s41-users-back" to="/admin/dashboard">← Admin overview</Link></div>
    </section>
    <div className="s41-users-heading"><div><span>COMMUNITY OVERVIEW</span><h2>Member statistics</h2><p>Snapshot of recently loaded accounts</p></div><span className="s41-users-label">Live database records</span></div>
    <section className="s41-users-stats">
      <article><div className="s41-users-stat-icon violet"><Users size={21}/></div><strong>{members.length.toLocaleString()}</strong><span>Total loaded members</span><small>Recent account records</small></article>
      <article><div className="s41-users-stat-icon green"><Heart size={21}/></div><strong>{activeCount.toLocaleString()}</strong><span>Not suspended</span><small>Eligible accounts</small></article>
      <article><div className="s41-users-stat-icon rose"><Ban size={21}/></div><strong>{suspendedCount.toLocaleString()}</strong><span>Suspended</span><small>Restricted accounts</small></article>
      <article><div className="s41-users-stat-icon blue"><BadgeCheck size={21}/></div><strong>{visibleCount.toLocaleString()}</strong><span>Visible profiles</span><small>Profile visibility enabled</small></article>
    </section>
    <section className="s41-users-workspace">
      <div className="s41-users-workspace-top"><div><span>MEMBER DIRECTORY</span><h2>All members</h2><p>Search, filter and manage member accounts</p></div><div className="s41-users-result">{filtered.length.toLocaleString()} result{filtered.length===1?'':'s'}</div></div>
      <div className="s41-users-filters">
        <label className="s41-users-search"><span>Search members</span><input aria-label="Search members" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}} placeholder="Search name, location or member ID…"/></label>
        <label><span>Account status</span><select value={statusFilter} onChange={e=>{setStatusFilter(e.target.value as typeof statusFilter);setPage(1);}}><option value="all">All members</option><option value="active">Not suspended</option><option value="suspended">Suspended</option></select></label>
        <label><span>Sort by</span><select value={sort} onChange={e=>{setSort(e.target.value as typeof sort);setPage(1);}}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name A–Z</option></select></label>
        {(search||statusFilter!=='all'||sort!=='newest')&&<button className="s41-users-clear" onClick={()=>{setSearch('');setStatusFilter('all');setSort('newest');setPage(1);}}>Clear filters</button>}
      </div>
      {notice&&<div className="notice" role="status">{notice}</div>}
      {loading?<div className="s41-users-empty">Loading members…</div>:filtered.length===0?<div className="s41-users-empty"><Users size={32}/><h3>No members found</h3><p>Try adjusting the search or status filter.</p></div>:
      <div className="s41-users-table-wrap"><table className="s41-users-table"><thead><tr><th>MEMBER</th><th>LOCATION</th><th>JOINED</th><th>STATUS</th><th>MANAGEMENT</th></tr></thead><tbody>{visibleMembers.map(member=><tr key={member.id}>
        <td><div className="s41-users-person"><span className="s41-users-avatar">{(member.display_name||'?').trim().slice(0,1).toUpperCase()}</span><div><strong>{member.display_name||'Unnamed member'}</strong><small>ID {member.id.slice(0,8)} · {member.is_visible?'Visible':'Hidden'} profile</small></div></div></td>
        <td><span className="s41-users-location">{[member.city,member.country].filter(Boolean).join(', ')||'Not provided'}</span></td>
        <td><span className="s41-users-date">{new Date(member.created_at).toLocaleDateString()}</span></td>
        <td><span className={`s41-users-status ${member.is_suspended?'suspended':'active'}`}>● {member.is_suspended?'Suspended':'Active'}</span></td>
        <td><div className="s41-users-manage">{member.is_suspended?<><small className="s41-users-reason" title={member.suspension_reason||''}>{member.suspension_reason||'No reason recorded'}</small><button disabled={busyId===member.id} className="s41-users-reactivate" onClick={()=>void setSuspended(member,false)}>{busyId===member.id?'Updating…':'Reactivate'}</button></>:<><input aria-label={`Suspension reason for ${member.display_name||member.id}`} value={reasonById[member.id]??''} onChange={e=>setReasonById(prev=>({...prev,[member.id]:e.target.value}))} maxLength={500} placeholder="Suspension reason"/><button disabled={busyId===member.id} className="s41-users-suspend" onClick={()=>void setSuspended(member,true)}>{busyId===member.id?'Updating…':'Suspend'}</button></>}</div></td>
      </tr>)}</tbody></table></div>}
      {filtered.length>15&&<div className="s41-users-pagination"><span>Showing {(Math.min(page,totalPages)-1)*15+1}–{Math.min(Math.min(page,totalPages)*15,filtered.length)} of {filtered.length}</span><div><button disabled={page<=1} onClick={()=>setPage(p=>Math.max(1,p-1))}>← Previous</button><span>Page {Math.min(page,totalPages)} of {totalPages}</span><button disabled={page>=totalPages} onClick={()=>setPage(p=>Math.min(totalPages,p+1))}>Next →</button></div></div>}
    </section>
    <p className="s41-users-footnote">Account suspension is enforced through existing database policies. Actions do not delete accounts or automatically sign members out. Document reasons consistently. Summary counts reflect the loaded records, not necessarily the entire database.</p>
  </main></div>;
}

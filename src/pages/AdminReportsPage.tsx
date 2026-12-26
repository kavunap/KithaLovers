import { useCallback, useEffect, useMemo, useState, type ComponentType } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, ArrowLeft, BarChart3, CalendarDays, Download, Heart, MessageCircle, PhoneCall, RefreshCw, ShieldCheck, Users, Wallet } from 'lucide-react';
import { supabase } from '../lib/supabase';

type Props = { HeaderComponent: ComponentType };
type Summary = {
  new_members: number; matches_created: number; messages_sent: number; calls_started: number;
  calls_completed: number; calls_missed_or_rejected: number; revenue_rwf: number;
  payments_submitted: number; payments_pending: number; payments_failed: number; payments_refunded: number;
  subscriptions_created: number; subscriptions_active_created: number; subscriptions_expired_created: number;
  reports_received: number; reports_opened: number; reports_resolved: number;
};
type Daily = { day: string; registrations: number; messages: number; calls: number; revenue_rwf: number };
type Country = { country: string; registrations: number };
type ReportData = { start_date: string; end_date: string; summary: Summary; daily: Daily[]; countries: Country[] };
type Preset = '7' | '30' | '90' | '365' | 'custom';

function isoDate(date: Date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
function dateDaysAgo(days: number) { const d = new Date(); d.setDate(d.getDate()-days); return isoDate(d); }
function csvCell(value: string | number) { const text = String(value ?? ''); return `"${text.replace(/"/g,'""')}"`; }

export function AdminReportsPage({ HeaderComponent }: Props) {
  const navigate = useNavigate();
  const [checking,setChecking] = useState(true);
  const [allowed,setAllowed] = useState(false);
  const [preset,setPreset] = useState<Preset>('30');
  const [startDate,setStartDate] = useState(dateDaysAgo(29));
  const [endDate,setEndDate] = useState(isoDate(new Date()));
  const [report,setReport] = useState<ReportData|null>(null);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState('');

  useEffect(() => {
    let alive = true;
    async function verify() {
      if (!supabase) { setError('Supabase is not configured.'); setChecking(false); return; }
      const { data: { user } } = await supabase.auth.getUser();
      if (!alive) return;
      if (!user) { navigate('/login'); return; }
      setAllowed(user.app_metadata?.role === 'admin');
      setChecking(false);
    }
    void verify();
    return () => { alive = false; };
  },[navigate]);

  const loadReport = useCallback(async () => {
    if (!supabase || !allowed) return;
    if (!startDate || !endDate || startDate > endDate) { setError('Choose a valid start and end date.'); return; }
    const span = (new Date(`${endDate}T00:00:00`).getTime()-new Date(`${startDate}T00:00:00`).getTime())/86400000;
    if (span > 365) { setError('The maximum reporting range is 366 days.'); return; }
    setLoading(true); setError('');
    const { data, error: rpcError } = await supabase.rpc('admin_advanced_reports', { p_start_date: startDate, p_end_date: endDate });
    if (rpcError) { setError(`Could not load reports: ${rpcError.message}. Confirm that the Stage 63 SQL migration has been applied.`); setReport(null); }
    else setReport(data as ReportData);
    setLoading(false);
  },[allowed,startDate,endDate]);

  useEffect(() => { if (allowed) void loadReport(); },[allowed,loadReport]);

  function changePreset(next: Preset) {
    setPreset(next);
    if (next !== 'custom') {
      const days = Number(next);
      setStartDate(dateDaysAgo(days-1));
      setEndDate(isoDate(new Date()));
    }
  }

  const cards = useMemo(() => {
    if (!report) return [];
    const s = report.summary;
    return [
      { label:'New members', value:s.new_members, Icon:Users, note:'Profiles created in this period' },
      { label:'Messages sent', value:s.messages_sent, Icon:MessageCircle, note:'Message volume, content not exposed' },
      { label:'Matches created', value:s.matches_created, Icon:Heart, note:'New member connections' },
      { label:'Calls started', value:s.calls_started, Icon:PhoneCall, note:`${s.calls_completed} completed · ${s.calls_missed_or_rejected} missed/rejected` },
      { label:'Membership revenue', value:`RWF ${s.revenue_rwf.toLocaleString()}`, Icon:Wallet, note:'Successful payments by paid date' },
      { label:'Reports received', value:s.reports_received, Icon:ShieldCheck, note:`${s.reports_opened} open · ${s.reports_resolved} resolved` },
    ];
  },[report]);

  function exportCsv() {
    if (!report) return;
    const rows: (string|number)[][] = [['Section','Metric','Date or category','Value']];
    Object.entries(report.summary).forEach(([key,value]) => rows.push(['Summary',key,'Selected period',value]));
    report.daily.forEach(day => {
      rows.push(['Daily','Registrations',day.day,day.registrations]);
      rows.push(['Daily','Messages',day.day,day.messages]);
      rows.push(['Daily','Calls',day.day,day.calls]);
      rows.push(['Daily','Revenue RWF',day.day,day.revenue_rwf]);
    });
    report.countries.forEach(country => rows.push(['Geography','Registrations',country.country,country.registrations]));
    const csv = '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `kithalovers-report-${startDate}-to-${endDate}.csv`;
    document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
  }

  const maxDaily = Math.max(1,...(report?.daily ?? []).map(d => Math.max(d.registrations,d.messages,d.calls)));
  return <div className="app-page"><HeaderComponent/><main className="wrap s63-reports-page">
    <div className="s63-topline"><Link to="/admin/dashboard"><ArrowLeft size={16}/> Back to command center</Link><span><Activity size={15}/> ADMIN REPORTING</span></div>
    <section className="s63-hero"><div><span className="s63-kicker"><BarChart3 size={15}/> PLATFORM INTELLIGENCE</span><h1>Advanced reports & analytics</h1><p>Explore real platform activity, membership performance, payments and community safety.</p></div><button type="button" onClick={()=>void loadReport()} disabled={!allowed||loading}><RefreshCw size={16} className={loading?'s63-spin':''}/> {loading?'Refreshing…':'Refresh reports'}</button></section>
    {checking ? <div className="s63-state">Checking administrator access…</div> : !allowed ? <div className="s63-state">Administrator access required.</div> : <>
      <section className="s63-filter"><div className="s63-filter-title"><CalendarDays size={18}/><div><strong>Reporting period</strong><small>Choose a preset or set a custom date range (maximum 366 days).</small></div></div>
        <div className="s63-presets">{(['7','30','90','365','custom'] as Preset[]).map(value=><button key={value} type="button" className={preset===value?'active':''} onClick={()=>changePreset(value)}>{value==='custom'?'Custom':`Last ${value} days`}</button>)}</div>
        <label>From<input type="date" value={startDate} max={endDate} onChange={e=>{setPreset('custom');setStartDate(e.target.value);}}/></label>
        <label>To<input type="date" value={endDate} min={startDate} max={isoDate(new Date())} onChange={e=>{setPreset('custom');setEndDate(e.target.value);}}/></label>
        <button type="button" className="s63-apply" onClick={()=>void loadReport()} disabled={loading}><BarChart3 size={15}/> Apply filters</button>
        <button type="button" className="s63-export" onClick={exportCsv} disabled={!report}><Download size={15}/> Export CSV</button>
      </section>
      {error && <div className="notice" role="alert">{error}</div>}
      {loading && !report && <div className="s63-state">Loading report data…</div>}
      {report && <>
        <div className="s63-period-note">Showing {report.start_date} through {report.end_date}. All figures are calculated from live database records.</div>
        <section className="s63-card-grid">{cards.map(({label,value,Icon,note})=><article className="s63-card" key={label}><span><Icon size={19}/></span><strong>{typeof value==='number'?value.toLocaleString():value}</strong><b>{label}</b><small>{note}</small></article>)}</section>
        <section className="s63-panel"><div className="s63-panel-heading"><div><span>DAILY PERFORMANCE</span><h2>Activity over time</h2><p>Daily registrations, messages and calls. Revenue is included in the CSV export.</p></div></div>
          <div className="s63-daily-table"><div className="s63-daily-head"><span>Date</span><span>Registrations</span><span>Messages</span><span>Calls</span></div>{report.daily.map(day=><div className="s63-daily-row" key={day.day}><strong>{day.day}</strong><span><i style={{width:`${Math.max(day.registrations===0?0:3,day.registrations/maxDaily*100)}%`}}/>{day.registrations.toLocaleString()}</span><span><i style={{width:`${Math.max(day.messages===0?0:3,day.messages/maxDaily*100)}%`}}/>{day.messages.toLocaleString()}</span><span><i style={{width:`${Math.max(day.calls===0?0:3,day.calls/maxDaily*100)}%`}}/>{day.calls.toLocaleString()}</span></div>)}</div>
        </section>
        <div className="s63-lower-grid"><section className="s63-panel"><div className="s63-panel-heading"><div><span>MEMBERSHIP & PAYMENTS</span><h2>Financial performance</h2></div></div><div className="s63-breakdown"><div><span>Payments submitted</span><strong>{report.summary.payments_submitted.toLocaleString()}</strong></div><div><span>Awaiting review</span><strong>{report.summary.payments_pending.toLocaleString()}</strong></div><div><span>Failed payments</span><strong>{report.summary.payments_failed.toLocaleString()}</strong></div><div><span>Refunded payments</span><strong>{report.summary.payments_refunded.toLocaleString()}</strong></div><div><span>Subscriptions created</span><strong>{report.summary.subscriptions_created.toLocaleString()}</strong></div><div><span>Active at creation</span><strong>{report.summary.subscriptions_active_created.toLocaleString()}</strong></div><div><span>Expired at creation</span><strong>{report.summary.subscriptions_expired_created.toLocaleString()}</strong></div><div className="s63-revenue"><span>Collected revenue</span><strong>RWF {report.summary.revenue_rwf.toLocaleString()}</strong></div></div></section>
          <section className="s63-panel"><div className="s63-panel-heading"><div><span>MEMBER DISTRIBUTION</span><h2>Registrations by country</h2><p>Top 15 countries in the selected period.</p></div></div>{report.countries.length===0?<p className="s63-empty">No registrations in this period.</p>:<div className="s63-country-list">{report.countries.map(country=><div key={country.country}><span>{country.country}</span><strong>{country.registrations.toLocaleString()}</strong></div>)}</div>}</section></div>
        <p className="s63-privacy"><ShieldCheck size={15}/> Reports contain aggregate statistics only. Private message content, member identities, call room details and payment references are never included.</p>
      </>}
    </>}
  </main></div>;
}

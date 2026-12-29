import { useCallback, useEffect, useState, type ComponentType, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, AlertCircle, AlertTriangle, ArrowLeft, CheckCircle2, CircleDot, Clock3, Database, Mail, PhoneCall, Plus, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

type Props = { HeaderComponent: ComponentType };
type EventRow = { id: string; event_type: string; severity: 'info' | 'warning' | 'error'; event_code: string; route: string; created_at: string };
type Incident = { id: string; title: string; service: string; severity: 'low' | 'medium' | 'high' | 'critical'; status: 'open' | 'investigating' | 'resolved'; description: string; created_at: string; updated_at: string; resolved_at: string | null };
type Overview = { generated_at: string; events_24h: number; events_7d: number; errors_24h: number; warnings_24h: number; open_incidents: number; critical_incidents: number; calls_24h: number; calls_missed_rejected_24h: number; email_failures_24h: number; recent_events: EventRow[]; incidents: Incident[] };
const services = ['application','database','messaging','audio_video','email_notifications','payments','other'] as const;
const serviceLabel: Record<string,string> = { application:'Application', database:'Database', messaging:'Messaging', audio_video:'Audio / video calls', email_notifications:'Email notifications', payments:'Payments', other:'Other' };
const dateTime = (value: string) => new Date(value).toLocaleString();

export function AdminMonitoringPage({ HeaderComponent }: Props) {
  const navigate = useNavigate();
  const [checking,setChecking] = useState(true);
  const [allowed,setAllowed] = useState(false);
  const [loading,setLoading] = useState(false);
  const [overview,setOverview] = useState<Overview|null>(null);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [showForm,setShowForm] = useState(false);
  const [saving,setSaving] = useState(false);
  const [title,setTitle] = useState('');
  const [service,setService] = useState<(typeof services)[number]>('application');
  const [severity,setSeverity] = useState<'low'|'medium'|'high'|'critical'>('medium');
  const [description,setDescription] = useState('');
  const [busyId,setBusyId] = useState<string|null>(null);\n  const [deleteIncidentId,setDeleteIncidentId] = useState<string|null>(null);\n  const [deletionReason,setDeletionReason] = useState('');\n  const [deleting,setDeleting] = useState(false);

  useEffect(() => {
    let alive = true;
    async function verify() {
      if (!supabase) { setError('Supabase is not configured.'); setChecking(false); return; }
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (!alive) return;
      if (authError || !user) { navigate('/login'); return; }
      setAllowed(user.app_metadata?.role === 'admin');
      setChecking(false);
    }
    void verify();
    return () => { alive = false; };
  },[navigate]);

  const load = useCallback(async () => {
    if (!supabase || !allowed) return;
    setLoading(true); setError('');
    const { data, error: rpcError } = await supabase.rpc('admin_platform_monitoring_overview');
    if (rpcError) { setError(`Could not load monitoring data: ${rpcError.message}. Apply the Stage 65 SQL migration and refresh.`); setOverview(null); }
    else setOverview(data as Overview);
    setLoading(false);
  },[allowed]);

  useEffect(() => { if (allowed) void load(); },[allowed,load]);

  async function createIncident(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setSaving(true); setError(''); setNotice('');
    const { error: insertError } = await supabase.from('platform_incidents').insert({ title: title.trim(), service, severity, description: description.trim() });
    if (insertError) setError(`Could not create incident: ${insertError.message}`);
    else { setNotice('Incident recorded successfully.'); setTitle(''); setDescription(''); setSeverity('medium'); setService('application'); setShowForm(false); await load(); }
    setSaving(false);
  }

  async function updateIncident(id: string, status: Incident['status']) {
    if (!supabase) return;
    setBusyId(id); setError(''); setNotice('');
    const { error: updateError } = await supabase.rpc('admin_update_platform_incident',{ p_incident_id:id, p_status:status });
    if (updateError) setError(`Could not update incident: ${updateError.message}`);
    else { setNotice(`Incident marked ${status}.`); await load(); }
    setBusyId(null);
  }

  async function deleteIncident() {
    if (!supabase || !deleteIncidentId) return;
    if (deletionReason.trim().length < 10) { setError('Enter a deletion reason of at least 10 characters.'); return; }
    setDeleting(true); setError(''); setNotice('');
    const { error: deleteError } = await supabase.rpc('admin_delete_platform_incident', {
      p_incident_id: deleteIncidentId,
      p_reason: deletionReason.trim(),
    });
    if (deleteError) setError(`Could not delete incident: ${deleteError.message}`);
    else {
      setNotice('Incident permanently deleted. The action and reason were preserved in the immutable audit log.');
      setDeleteIncidentId(null); setDeletionReason('');
      await load();
    }
    setDeleting(false);
  }

  const cards = overview ? [
    { label:'Application errors', value:overview.errors_24h, note:'Captured in the last 24 hours', Icon:AlertCircle, tone:'error' },
    { label:'Warnings', value:overview.warnings_24h, note:'Operational warnings in 24 hours', Icon:AlertTriangle, tone:'warning' },
    { label:'Open incidents', value:overview.open_incidents, note:`${overview.critical_incidents} critical`, Icon:CircleDot, tone:'incident' },
    { label:'Events this week', value:overview.events_7d, note:`${overview.events_24h} in the last 24 hours`, Icon:Activity, tone:'activity' },
  ] : [];

  return <div className="app-page"><HeaderComponent/><main className="wrap s65-monitor-page">
    <div className="s65-topline"><Link to="/admin/dashboard"><ArrowLeft size={16}/> Back to command center</Link><span><Activity size={15}/> PLATFORM OPERATIONS</span></div>
    <section className="s65-hero"><div><span className="s65-kicker"><ShieldCheck size={15}/> ADMINISTRATOR MONITORING</span><h1>System health & monitoring</h1><p>Operational errors, service indicators and incident response in one workspace.</p><small><span/> Monitoring privacy-safe operational metadata only</small></div><button type="button" onClick={()=>void load()} disabled={!allowed||loading}><RefreshCw size={16} className={loading?'s65-spin':''}/>{loading?'Refreshing…':'Refresh status'}</button></section>
    {checking ? <div className="s65-state">Checking administrator access…</div> : !allowed ? <div className="s65-state">Administrator access required.</div> : <>
      {error && <div className="notice" role="alert">{error}</div>}{notice && <div className="s65-notice" role="status"><CheckCircle2 size={16}/>{notice}<button type="button" onClick={()=>setNotice('')} aria-label="Dismiss"><X size={14}/></button></div>}
      {loading&&!overview&&<div className="s65-state">Loading platform health…</div>}
      {overview&&<>
        <div className="s65-snapshot"><span><CheckCircle2 size={15}/> Database monitoring endpoint responding</span><small>Snapshot generated {dateTime(overview.generated_at)}</small></div>
        <section className="s65-card-grid">{cards.map(({label,value,note,Icon,tone})=><article className={`s65-card s65-${tone}`} key={label}><span><Icon size={19}/></span><strong>{value.toLocaleString()}</strong><b>{label}</b><small>{note}</small></article>)}</section>
        <section className="s65-service-grid">
          <article><span className="s65-service-icon"><Database size={19}/></span><div><strong>Supabase database</strong><b className="s65-status-ok">Responding</b><small>Admin monitoring RPC completed successfully.</small></div></article>
          <article><span className="s65-service-icon"><PhoneCall size={19}/></span><div><strong>Audio / video calls</strong><b>{overview.calls_24h.toLocaleString()} call sessions</b><small>{overview.calls_missed_rejected_24h.toLocaleString()} missed or rejected in the last 24 hours. LiveKit endpoint is not directly probed.</small></div></article>
          <article><span className="s65-service-icon"><Mail size={19}/></span><div><strong>Email notifications</strong><b>{overview.email_failures_24h.toLocaleString()} failures</b><small>Failed email log entries in the last 24 hours. Provider availability is not directly probed.</small></div></article>
          <article><span className="s65-service-icon"><Activity size={19}/></span><div><strong>Frontend telemetry</strong><b>{overview.events_24h.toLocaleString()} events today</b><small>Runtime errors, rejected promises and slow initial page loads.</small></div></article>
        </section>
        <section className="s65-panel"><header><div><span>INCIDENT RESPONSE</span><h2>Operational incidents</h2><p>Record issues, assign severity and track resolution status.</p></div><button type="button" onClick={()=>setShowForm(v=>!v)}><Plus size={15}/>{showForm?'Close form':'Record incident'}</button></header>
          {showForm&&<form className="s65-incident-form" onSubmit={e=>void createIncident(e)}><label>Incident title<input value={title} onChange={e=>setTitle(e.target.value)} minLength={5} maxLength={140} required placeholder="e.g. Elevated messaging failures"/></label><div className="s65-form-row"><label>Service<select value={service} onChange={e=>setService(e.target.value as typeof service)}>{services.map(s=><option key={s} value={s}>{serviceLabel[s]}</option>)}</select></label><label>Severity<select value={severity} onChange={e=>setSeverity(e.target.value as typeof severity)}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></select></label></div><label>Description<textarea value={description} onChange={e=>setDescription(e.target.value)} maxLength={2000} rows={3} placeholder="Describe the operational impact and investigation notes. Do not include private member content."/></label><div className="s65-form-actions"><small>{description.length}/2000 characters</small><button type="submit" disabled={saving||title.trim().length<5}>{saving?'Saving…':'Save incident'}</button></div></form>}
          {overview.incidents.length===0?<div className="s65-empty"><CheckCircle2 size={25}/><strong>No incidents recorded</strong><span>Use “Record incident” when an operational issue needs tracking.</span></div>:<div className="s65-incident-list">{overview.incidents.map(item=><article key={item.id}><div className="s65-incident-main"><div className="s65-incident-tags"><span className={`s65-severity ${item.severity}`}>{item.severity}</span><span className={`s65-incident-status ${item.status}`}>{item.status}</span><small>{serviceLabel[item.service]||item.service}</small></div><h3>{item.title}</h3>{item.description&&<p>{item.description}</p>}<small><Clock3 size={12}/> Created {dateTime(item.created_at)}{item.resolved_at?` · Resolved ${dateTime(item.resolved_at)}`:''}</small></div><div className="s65-incident-actions">{item.status==='open'&&<button type="button" disabled={busyId===item.id} onClick={()=>void updateIncident(item.id,'investigating')}>Investigating</button>}{item.status!=='resolved'&&<button type="button" className="resolve" disabled={busyId===item.id} onClick={()=>void updateIncident(item.id,'resolved')}>{busyId===item.id?'Saving…':'Resolve'}</button>}{item.status==='resolved'&&<button type="button" disabled={busyId===item.id} onClick={()=>void updateIncident(item.id,'open')}>Reopen</button>}<button type="button" className="s65-delete-incident" onClick={()=>{setDeleteIncidentId(item.id);setDeletionReason('');setError('');}}>Delete</button></div>{deleteIncidentId===item.id&&<div className="s65-delete-confirm"><strong>Permanently delete this incident?</strong><p>This cannot be undone. The administrator, incident reference, timestamp and reason will remain in the audit log.</p><label>Required deletion reason<textarea value={deletionReason} onChange={e=>setDeletionReason(e.target.value)} minLength={10} maxLength={1000} rows={2} placeholder="Explain why this incident record must be deleted."/></label><div><button type="button" disabled={deleting||deletionReason.trim().length<10} onClick={()=>void deleteIncident()}>{deleting?'Deleting…':'Confirm permanent deletion'}</button><button type="button" className="button-outline" disabled={deleting} onClick={()=>setDeleteIncidentId(null)}>Cancel</button></div></div>}</article>)}</div>}
        </section>
        <section className="s65-panel"><header><div><span>APPLICATION HEALTH</span><h2>Recent telemetry events</h2><p>Generic event codes and route paths only; no error messages or stack traces.</p></div><span className="s65-count">{overview.recent_events.length} recent</span></header>
          {overview.recent_events.length===0?<div className="s65-empty"><CheckCircle2 size={25}/><strong>No frontend errors recorded</strong><span>New supported runtime events will appear here when captured.</span></div>:<div className="s65-event-table"><div className="s65-event-head"><span>Severity</span><span>Event</span><span>Route</span><span>Recorded</span></div>{overview.recent_events.map(event=><div className="s65-event-row" key={event.id}><span><i className={`s65-severity-dot ${event.severity}`}/>{event.severity}</span><strong>{event.event_code.replace(/_/g,' ')}</strong><code>{event.route}</code><small>{dateTime(event.created_at)}</small></div>)}</div>}
        </section>
      </>}
      <p className="s65-privacy"><ShieldCheck size={15}/> Privacy safeguards: telemetry stores allowlisted event codes and route paths only. It does not collect message bodies, attachments, call recordings, room names, exception text, stack traces or payment details. Email and LiveKit provider availability are reported as observed activity, not falsely marked as live-tested.</p>
    </>}
  </main></div>;
}

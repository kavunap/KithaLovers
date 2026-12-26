import { useEffect, useState, type ComponentType } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, KeyRound, LoaderCircle, ShieldCheck, UserPlus, XCircle, LockKeyhole, Clock3, FileSearch, Users, RefreshCw } from 'lucide-react';
import { supabase } from '../lib/supabase';

type Props = { HeaderComponent: ComponentType };
type Grant = { id: string; user_id: string; granted_at: string; expires_at: string | null; revoked_at: string | null; reason: string };
type Audit = { id: number; actor_id: string | null; target_user_id: string | null; report_id: string | null; match_id: string | null; action: string; reason: string; messages_returned: number; created_at: string };
type Match = { match_id: string; user_one: string; user_two: string; created_at: string };
type CaseRow = { report_id: string; reason: string; details: string; status: string; created_at: string; reported_id: string };
type Message = { message_id: string; sender_id: string; body: string; sent_at: string };

export function AdminMessageAccessPage({ HeaderComponent }: Props) {
  const navigate = useNavigate();
  const [checking,setChecking] = useState(true);
  const [signedIn,setSignedIn] = useState(false);
  const [master,setMaster] = useState(false);
  const [email,setEmail] = useState('');
  const [grantReason,setGrantReason] = useState('');
  const [expiry,setExpiry] = useState('');
  const [grants,setGrants] = useState<Grant[]>([]);
  const [audit,setAudit] = useState<Audit[]>([]);
  const [reportId,setReportId] = useState('');
  const [cases,setCases] = useState<CaseRow[]>([]);
  const [caseReason,setCaseReason] = useState('');
  const [matches,setMatches] = useState<Match[]>([]);
  const [matchId,setMatchId] = useState('');
  const [messages,setMessages] = useState<Message[]>([]);
  const [notice,setNotice] = useState('');
  const [busy,setBusy] = useState(false);

  async function loadMasterData() {
    if (!supabase) return;
    const [g,a] = await Promise.all([
      supabase.from('moderation_message_access_grants').select('id,user_id,granted_at,expires_at,revoked_at,reason').order('granted_at',{ascending:false}).limit(100),
      supabase.from('moderation_message_access_audit').select('id,actor_id,target_user_id,report_id,match_id,action,reason,messages_returned,created_at').order('created_at',{ascending:false}).limit(100),
    ]);
    if (g.error) setNotice(`Could not load access grants: ${g.error.message}`);
    else setGrants((g.data ?? []) as Grant[]);
    if (a.error) setNotice(`Could not load access audit: ${a.error.message}`);
    else setAudit((a.data ?? []) as Audit[]);
  }

  useEffect(() => {
    let alive = true;
    async function init() {
      if (!supabase) { setNotice('Supabase is not configured.'); setChecking(false); return; }
      const { data: { user } } = await supabase.auth.getUser();
      if (!alive) return;
      if (!user) { navigate('/login'); return; }
      const isMaster = (user.email ?? '').toLowerCase() === 'pkavuna@gmail.com';
      setSignedIn(true); setMaster(isMaster); setChecking(false);
      const { data: caseData } = await supabase.rpc('moderation_accessible_reports');
      if (alive && caseData) setCases(caseData as CaseRow[]);
      if (isMaster) await loadMasterData();
    }
    void init();
    return () => { alive = false; };
  },[navigate]);

  async function grantAccess() {
    if (!supabase) return;
    setBusy(true); setNotice('');
    const { error } = await supabase.rpc('moderation_grant_message_access', {
      p_email: email.trim(), p_reason: grantReason.trim(), p_expires_at: expiry ? new Date(expiry).toISOString() : null,
    });
    if (error) setNotice(`Could not grant access: ${error.message}`);
    else { setNotice('Message investigation access granted.'); setEmail(''); setGrantReason(''); setExpiry(''); await loadMasterData(); }
    setBusy(false);
  }

  async function revokeGrant(grant: Grant) {
    if (!supabase) return;
    const reason = window.prompt('Reason for revoking this access (at least 8 characters):');
    if (!reason) return;
    setBusy(true);
    const { error } = await supabase.rpc('moderation_revoke_message_access',{p_grant_id:grant.id,p_reason:reason});
    if (error) setNotice(`Could not revoke access: ${error.message}`);
    else { setNotice('Access revoked.'); await loadMasterData(); }
    setBusy(false);
  }

  async function loadMatches() {
    if (!supabase) return;
    setBusy(true); setNotice(''); setMessages([]); setMatchId('');
    const { data,error } = await supabase.rpc('moderation_case_matches',{p_report_id:reportId.trim()});
    if (error) setNotice(`Could not load case conversations: ${error.message}`);
    else { setMatches((data ?? []) as Match[]); if (!data?.length) setNotice('No conversations were found for this reported member.'); }
    setBusy(false);
  }

  async function viewMessages() {
    if (!supabase) return;
    setBusy(true); setNotice('');
    const { data,error } = await supabase.rpc('moderation_read_case_messages',{
      p_report_id:reportId.trim(),p_match_id:matchId,p_reason:caseReason.trim(),p_before:null,p_limit:100,
    });
    if (error) setNotice(`Message access denied or failed: ${error.message}`);
    else { setMessages((data ?? []) as Message[]); setNotice(`Investigation access recorded. ${(data ?? []).length} messages returned.`); }
    setBusy(false);
  }

  return <div className="app-page s66-access-page"><HeaderComponent/><main className="wrap s66-access-wrap">
    <div className="s66-access-breadcrumb"><Link to="/admin/dashboard"><ArrowLeft size={15}/> Admin command center</Link><span><ShieldCheck size={14}/> TRUST & SAFETY CONTROL</span></div>
    <section className="s66-access-hero">
      <div><div className="s66-access-kicker"><LockKeyhole size={14}/> RESTRICTED ADMINISTRATION</div><h1>Message access management</h1><p>Control who may review private conversations during documented safety investigations. Every investigation read is permission-checked and audited.</p>
        <div className="s66-access-hero-meta"><span><ShieldCheck size={14}/> Case-based access</span><span><Clock3 size={14}/> Audited retrievals</span><span><KeyRound size={14}/> Revocable permissions</span></div>
      </div><div className="s66-access-hero-mark"><ShieldCheck size={48}/><span>Protected<br/>investigation workspace</span></div>
    </section>
    {checking ? <section className="s66-access-panel s66-access-loading"><LoaderCircle className="spin"/><span>Verifying your account permissions…</span></section> : !signedIn ? <section className="s66-access-panel"><p>Sign in is required to continue.</p></section> : <>
      {notice && <div className="s66-access-notice" role="status"><ShieldCheck size={16}/><span>{notice}</span><button type="button" aria-label="Dismiss notice" onClick={()=>setNotice('')}>×</button></div>}
      {master && <>
        <div className="s66-access-section-heading"><div><span>MASTER ADMINISTRATOR</span><h2>Investigator permissions</h2><p>Grant access to registered accounts, set an expiry and revoke permissions when no longer required.</p></div><span className="s66-master-chip"><ShieldCheck size={14}/> Master access enabled</span></div>
        <section className="s66-access-panel s66-grant-panel">
          <div className="s66-access-panel-title"><span className="s66-access-icon"><UserPlus size={19}/></span><div><h3>Grant message-reading access</h3><p>Only grant this permission to trusted investigators with a legitimate safety responsibility.</p></div></div>
          <div className="s66-grant-grid">
            <label>Registered account email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="investigator@example.com" autoComplete="email"/></label>
            <label>Access expiry <small>Optional</small><input type="datetime-local" value={expiry} onChange={e=>setExpiry(e.target.value)}/></label>
            <label className="s66-field-wide">Authorization reason<textarea value={grantReason} onChange={e=>setGrantReason(e.target.value)} rows={3} placeholder="Describe the investigator's responsibilities and why access is required."/></label>
          </div>
          <div className="s66-grant-footer"><span>Reason must contain at least 8 characters.</span><button className="button" type="button" disabled={busy||!email.trim()||grantReason.trim().length<8} onClick={()=>void grantAccess()}><UserPlus size={15}/> Grant investigator access</button></div>
        </section>
        <section className="s66-access-panel">
          <div className="s66-access-panel-title"><span className="s66-access-icon"><Users size={19}/></span><div><h3>Access grants</h3><p>Current and historical permissions for investigators.</p></div><span className="s66-panel-count">{grants.length} records</span></div>
          {grants.length===0 ? <div className="s66-access-empty">No investigator permissions have been created.</div> : <div className="s66-access-table-wrap"><table className="s66-access-table"><thead><tr><th>Investigator account</th><th>Granted</th><th>Expiry</th><th>Status</th><th>Authorization reason</th><th/></tr></thead><tbody>{grants.map(g=>{const expired=!!g.expires_at&&new Date(g.expires_at)<new Date();return <tr key={g.id}><td><code>{g.user_id.slice(0,8)}…</code></td><td>{new Date(g.granted_at).toLocaleString()}</td><td>{g.expires_at?new Date(g.expires_at).toLocaleString():'No expiry'}</td><td><span className={`s66-status ${g.revoked_at?'revoked':expired?'expired':'active'}`}>{g.revoked_at?'Revoked':expired?'Expired':'Active'}</span></td><td>{g.reason}</td><td>{!g.revoked_at&&!expired&&<button type="button" className="s66-revoke-button" disabled={busy} onClick={()=>void revokeGrant(g)}><XCircle size={14}/> Revoke</button>}</td></tr>})}</tbody></table></div>}
        </section>
        <section className="s66-access-panel">
          <div className="s66-access-panel-title"><span className="s66-access-icon"><FileSearch size={19}/></span><div><h3>Message access audit trail</h3><p>Review who accessed conversations, under which case and for what reason.</p></div><span className="s66-panel-count">Latest {audit.length}</span></div>
          {audit.length===0 ? <div className="s66-access-empty">No message-access events have been recorded.</div> : <div className="s66-access-table-wrap"><table className="s66-access-table"><thead><tr><th>Date</th><th>Actor</th><th>Action</th><th>Report</th><th>Conversation</th><th>Messages</th><th>Reason</th></tr></thead><tbody>{audit.map(a=><tr key={a.id}><td>{new Date(a.created_at).toLocaleString()}</td><td><code>{a.actor_id?.slice(0,8)??'Deleted'}</code></td><td>{a.action}</td><td><code>{a.report_id?.slice(0,8)??'—'}</code></td><td><code>{a.match_id?.slice(0,8)??'—'}</code></td><td>{a.messages_returned}</td><td>{a.reason}</td></tr>)}</tbody></table></div>}
        </section>
      </>}
      {!master && <div className="s66-investigator-banner"><KeyRound size={17}/><div><strong>Investigation access</strong><span>You cannot manage permissions. If the master administrator has authorized your account, use the case workspace below.</span></div></div>}
    </>}
    {signedIn && <section className="s66-access-panel s66-investigation-panel">
      <div className="s66-access-section-heading"><div><span>AUTHORIZED INVESTIGATORS</span><h2>Case investigation workspace</h2><p>Retrieve messages only when they are necessary to investigate an open safety report.</p></div><span className="s66-case-count"><FileSearch size={15}/>{cases.length} available cases</span></div>
      <div className="s66-investigation-steps"><div><b>01</b><span>Select a case</span></div><div><b>02</b><span>Choose conversation</span></div><div><b>03</b><span>Record reason & review</span></div></div>
      <div className="s66-investigation-fields">
        <label>Open or investigating safety case<select value={reportId} onChange={e=>{setReportId(e.target.value);setMatches([]);setMessages([]);}}><option value="">Select a report</option>{cases.map(c=><option key={c.report_id} value={c.report_id}>#{c.report_id.slice(0,8)} · {c.reason} · {c.status}</option>)}</select></label>
        <label>Or enter report UUID<input value={reportId} onChange={e=>{setReportId(e.target.value);setMatches([]);setMessages([]);}} placeholder="Paste the report UUID"/></label>
      </div>
      <button className="button button-small" type="button" disabled={busy||!reportId.trim()} onClick={()=>void loadMatches()}><Eye size={15}/> Find case conversations</button>
      {matches.length>0 && <div className="s66-investigation-detail">
        <label>Conversation<select value={matchId} onChange={e=>setMatchId(e.target.value)}><option value="">Select a conversation</option>{matches.map(m=><option key={m.match_id} value={m.match_id}>{m.match_id} · {new Date(m.created_at).toLocaleDateString()}</option>)}</select></label>
        <label>Reason for accessing these messages<textarea rows={3} value={caseReason} onChange={e=>setCaseReason(e.target.value)} placeholder="Explain why these messages are necessary for this specific report."/></label>
        <div className="s66-grant-footer"><span>This reason is stored in the access audit.</span><button className="button" type="button" disabled={busy||!matchId||caseReason.trim().length<8} onClick={()=>void viewMessages()}><Eye size={15}/> View audited messages</button></div>
      </div>}
      {busy&&<div className="s66-access-loading"><LoaderCircle className="spin"/> Processing your request…</div>}
      {messages.length>0&&<div className="s66-message-results"><div className="s66-message-results-head"><div><h3>Retrieved conversation messages</h3><p>Newest messages first · access recorded in the audit trail</p></div><button type="button" onClick={()=>setMessages([])}><RefreshCw size={14}/> Clear results</button></div>{messages.map(m=><article key={m.message_id}><div><code>Sender {m.sender_id.slice(0,8)}</code><time>{new Date(m.sent_at).toLocaleString()}</time></div><p>{m.body}</p></article>)}</div>}
    </section>}
    <div className="s66-access-privacy"><LockKeyhole size={16}/><p><strong>Privacy boundary:</strong> This workspace returns text messages only. Attachments, voice notes, call media and deleted messages are not exposed. Audit records store access metadata and reasons, never message contents. Existing participant messaging access remains separate.</p></div>
  </main></div>;
}

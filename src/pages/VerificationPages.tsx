import React, { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ShieldCheck, RefreshCw, BadgeCheck, FileCheck2, ExternalLink } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { VerificationRequest } from '../lib/app-types';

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

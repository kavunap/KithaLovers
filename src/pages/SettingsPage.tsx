import { useEffect, useState, type ComponentType, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Ban, Bell, Download, Eye, EyeOff, LockKeyhole, Settings2, ShieldCheck, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';

export function SettingsPage({ HeaderComponent }: { HeaderComponent: ComponentType }) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [email, setEmail] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [visible, setVisible] = useState(true);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [exporting, setExporting] = useState(false);
  const [deletionReason, setDeletionReason] = useState('');
  const [deletionBusy, setDeletionBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    async function load() {
      if (!supabase) { setNotice('Supabase is not configured.'); setLoading(false); return; }
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error || !user) { navigate('/login'); return; }
      if (!alive) return;
      setEmail(user.email ?? '');
      setNewEmail(user.email ?? '');
      const { data, error: profileError } = await supabase.from('profiles').select('is_visible').eq('id', user.id).maybeSingle();
      if (!alive) return;
      if (profileError) setNotice(`Could not load privacy settings: ${profileError.message}`);
      else setVisible(data?.is_visible ?? true);
      setLoading(false);
    }
    void load();
    return () => { alive = false; };
  }, [navigate]);

  async function saveVisibility(next: boolean) {
    if (!supabase) return;
    setSaving(true); setNotice('');
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { navigate('/login'); return; }
    const { error } = await supabase.from('profiles').update({ is_visible: next, updated_at: new Date().toISOString() }).eq('id', user.id);
    setSaving(false);
    if (error) { setNotice(`Could not save visibility: ${error.message}`); return; }
    setVisible(next);
    setNotice(next ? 'Your profile is visible in discovery.' : 'Your profile is hidden from discovery. Existing matches and conversations are unchanged.');
  }

  async function updateEmail(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !newEmail.trim()) return;
    setSaving(true); setNotice('');
    const { error } = await supabase.auth.updateUser({ email: newEmail.trim() });
    setSaving(false);
    setNotice(error ? `Could not request email change: ${error.message}` : 'Check your email inbox to confirm the address change. Your email may remain unchanged until confirmation.');
  }

  async function updatePassword(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    if (password.length < 8) { setNotice('Choose a password with at least 8 characters.'); return; }
    if (password !== confirmPassword) { setNotice('The passwords do not match.'); return; }
    setSaving(true); setNotice('');
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (error) { setNotice(`Could not update password: ${error.message}`); return; }
    setPassword(''); setConfirmPassword('');
    setNotice('Password updated successfully.');
  }

  async function exportMyData() {
    if (!supabase) return;
    setExporting(true); setNotice('');
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) { navigate('/login'); return; }
      const profile = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
      const interests = await supabase.from('profile_interests').select('*, interest:interests(id,name)').eq('profile_id', user.id);
      const requests = await supabase.from('connection_requests').select('*').or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`);
      const matches = await supabase.from('matches').select('*').or(`user_one.eq.${user.id},user_two.eq.${user.id}`);
      if (profile.error || interests.error || requests.error || matches.error) {
        throw new Error(profile.error?.message || interests.error?.message || requests.error?.message || matches.error?.message || 'Could not collect all account data.');
      }
      const matchIds = (matches.data ?? []).map((item: { id: string }) => item.id);
      let messages: unknown[] = [];
      if (matchIds.length) {
        const result = await supabase.from('messages').select('id,match_id,sender_id,body,created_at,read_at').in('match_id', matchIds).order('created_at', { ascending: true });
        if (result.error) throw new Error(result.error.message);
        messages = result.data ?? [];
      }
      const [blocks, reports] = await Promise.all([
        supabase.from('blocks').select('*').eq('blocker_id', user.id),
        supabase.from('reports').select('id,reporter_id,reported_id,reason,details,status,created_at').eq('reporter_id', user.id),
      ]);
      if (blocks.error || reports.error) throw new Error(blocks.error?.message || reports.error?.message || 'Could not collect all account data.');
      const bundle = {
        exported_at: new Date().toISOString(),
        account: { id: user.id, email: user.email ?? null, created_at: user.created_at, user_metadata: user.user_metadata },
        profile: profile.data,
        profile_interests: interests.data ?? [],
        connection_requests: requests.data ?? [],
        matches: matches.data ?? [],
        messages,
        blocks_created_by_you: blocks.data ?? [],
        reports_submitted_by_you: reports.data ?? [],
        note: 'This export includes data available to your account through current permissions. It may not include records held by service providers or restricted administrative records.',
      };
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `kithalovers-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
      setNotice('Your data export has been downloaded. Keep the file private because it contains personal information and messages.');
    } catch (error) {
      setNotice(`Could not export your data: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally { setExporting(false); }
  }

  async function requestAccountDeletion() {
    if (!supabase) return;
    const confirmed = window.confirm('Submit an account deletion request? This does not immediately delete your account. You will remain signed in until the request is reviewed and processed.');
    if (!confirmed) return;
    setDeletionBusy(true); setNotice('');
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) { navigate('/login'); return; }
      const { error } = await supabase.from('account_deletion_requests').insert({
        user_id: user.id,
        reason: deletionReason.trim() || null,
      });
      if (error) throw new Error(error.message);
      setDeletionReason('');
      setNotice('Your account deletion request has been submitted. Your account has not been deleted yet; the request must be securely processed by an administrator.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      setNotice(message.toLowerCase().includes('duplicate') || message.toLowerCase().includes('unique')
        ? 'You already have an open account deletion request.'
        : `Could not submit deletion request: ${message}`);
    } finally { setDeletionBusy(false); }
  }

  return <div className="app-page"><HeaderComponent/><main className="discover-app wrap settings-page kl-member-pro">
    <div className="app-title"><div><div className="eyebrow">Your account, your choice</div><h1>Settings & privacy</h1><p>Everything you need to manage your account, safety, and personal data in one place.</p></div><Link to="/profile-setup" className="text-link">Edit my profile →</Link></div>
    <nav className="stage39-settings-grid" aria-label="Settings sections">
      <a className="stage39-settings-card" href="#discovery-privacy"><Eye size={23}/><strong>Discovery privacy</strong><span>Control who can find you</span></a>
      <Link className="stage39-settings-card" to="/presence-privacy"><EyeOff size={23}/><strong>Online status</strong><span>Manage last seen and presence</span></Link>
      <Link className="stage39-settings-card" to="/notifications"><Bell size={23}/><strong>Notifications</strong><span>In-app and email preferences</span></Link>
      <Link className="stage39-settings-card" to="/blocked-users"><Ban size={23}/><strong>Blocked members</strong><span>Manage blocks and boundaries</span></Link>
      <Link className="stage39-settings-card" to="/security"><LockKeyhole size={23}/><strong>Account security</strong><span>Sessions and sign-in protection</span></Link>
      <a className="stage39-settings-card" href="#account-credentials"><Settings2 size={23}/><strong>Email & password</strong><span>Update your login details</span></a>
      <a className="stage39-settings-card" href="#personal-data"><Download size={23}/><strong>My data</strong><span>Download account information</span></a>
      <a className="stage39-settings-card" href="#account-deletion"><Trash2 size={23}/><strong>Account deletion</strong><span>Request account removal</span></a>
    </nav>
    <div className="stage39-privacy-note"><ShieldCheck size={19}/><span>Changes to your privacy and account settings use your existing secure KithaLovers controls. You can return here at any time.</span></div>
    {loading ? <div className="notice">Loading account settings…</div> : <>
      <section id="discovery-privacy" className="connection-section settings-panel"><div className="settings-heading"><div><h2>Discovery privacy</h2><p>Choose whether your profile can appear to other members in discovery.</p></div><span className={visible ? 'settings-status status-on' : 'settings-status'}>{visible ? 'Visible' : 'Hidden'}</span></div>
        <label className="visibility-toggle"><input type="checkbox" checked={visible} disabled={saving} onChange={e => void saveVisibility(e.target.checked)}/><span><strong>Show my profile in discovery</strong><small>When turned off, your profile is hidden from new discovery. Existing matches and chats remain available.</small></span></label>
      </section>
      <section id="personal-data" className="connection-section settings-panel"><h2>Your personal data</h2><p className="settings-help">Download a copy of the account data currently available to you, including your profile, connections, matches, messages, blocks you created, and reports you submitted.</p><button type="button" className="button button-small" disabled={exporting} onClick={() => void exportMyData()}>{exporting ? 'Preparing export…' : 'Download my data (JSON)'}</button></section>
      <section id="account-deletion" className="connection-section settings-panel"><h2>Request account deletion</h2><p className="settings-help">This submits a request for secure processing. It does not instantly delete your login, profile, messages, or audit records. Do not include passwords or other sensitive information below.</p><label className="settings-form">Reason (optional)<textarea value={deletionReason} onChange={e => setDeletionReason(e.target.value)} maxLength={1000} rows={3} placeholder="Tell us why you want to delete your account (optional)."/></label><button type="button" className="button button-small" disabled={deletionBusy} onClick={() => void requestAccountDeletion()}>{deletionBusy ? 'Submitting…' : 'Submit deletion request'}</button></section>
      <section id="account-credentials" className="connection-section settings-panel"><h2>Change email address</h2><p className="settings-help">Current address: <strong>{email || 'Not available'}</strong></p><form className="settings-form" onSubmit={updateEmail}><label>New email address<input type="email" required value={newEmail} onChange={e => setNewEmail(e.target.value)} autoComplete="email" placeholder="you@example.com"/></label><button className="button button-small" disabled={saving || !newEmail.trim() || newEmail.trim().toLowerCase() === email.toLowerCase()}>{saving ? 'Saving…' : 'Request email change'}</button></form><small className="settings-help">Supabase may send confirmation links to verify the new address.</small></section>
      <section className="connection-section settings-panel"><h2>Change password</h2><p className="settings-help">Use at least 8 characters and avoid reusing a password from another service.</p><form className="settings-form" onSubmit={updatePassword}><label>New password<input type="password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" placeholder="At least 8 characters"/></label><label>Confirm new password<input type="password" required minLength={8} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} autoComplete="new-password" placeholder="Enter it again"/></label><button className="button button-small" disabled={saving || !password || !confirmPassword}>{saving ? 'Saving…' : 'Update password'}</button></form></section>
    </>}
    {notice && <div className="notice" role="status">{notice}</div>}
  </main></div>;
}


import { useEffect, useState, type ComponentType, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Ban, Bell, Download, Eye, EyeOff, LockKeyhole, Settings2, ShieldCheck, Trash2 } from 'lucide-react';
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


export function AccountSecurityPage({ HeaderComponent }: { HeaderComponent: ComponentType }) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [email, setEmail] = useState('');
  const [userId, setUserId] = useState('');
  const [sessionStarted, setSessionStarted] = useState<string | null>(null);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [factorId, setFactorId] = useState('');
  const [factorVerified, setFactorVerified] = useState(false);
  const [factorQr, setFactorQr] = useState('');
  const [factorSecret, setFactorSecret] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [otp, setOtp] = useState('');

  async function loadSecurity() {
    if (!supabase) { setNotice('Supabase is not configured. Add your VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'); setLoading(false); return; }
    const [{ data: sessionData }, { data: userData, error: userError }, { data: factorsData, error: factorsError }] = await Promise.all([
      supabase.auth.getSession(), supabase.auth.getUser(), supabase.auth.mfa.listFactors()
    ]);
    if (userError || !userData.user) { navigate('/login'); return; }
    setEmail(userData.user.email ?? ''); setRecoveryEmail(userData.user.email ?? ''); setUserId(userData.user.id);
    setSessionStarted(sessionData.session?.expires_at ? new Date(sessionData.session.expires_at * 1000).toLocaleString() : null);
    if (factorsError) setNotice(`Could not load MFA status: ${factorsError.message}`);
    const verified = factorsData?.totp?.find(f => f.status === 'verified');
    if (verified) { setFactorId(verified.id); setFactorVerified(true); }
    else { setFactorVerified(false); setFactorId(''); }
    setLoading(false);
  }
  useEffect(() => { void loadSecurity(); }, [navigate]);

  async function sendRecovery(e: FormEvent) {
    e.preventDefault(); if (!supabase || !recoveryEmail.trim()) return;
    setBusy(true); setNotice('');
    const { error } = await supabase.auth.resetPasswordForEmail(recoveryEmail.trim(), { redirectTo: `${window.location.origin}/settings` });
    setBusy(false);
    setNotice(error ? `Could not send recovery email: ${error.message}` : 'If that email belongs to an account, a password-reset link has been sent. Check your inbox and spam folder. The link must be opened before it expires.');
  }

  async function signOutEverywhere() {
    if (!supabase || !window.confirm('Sign out this account on all devices, including this one? You will need to sign in again.')) return;
    setBusy(true); setNotice('');
    const { error } = await supabase.auth.signOut({ scope: 'global' });
    setBusy(false);
    if (error) setNotice(`Could not sign out all sessions: ${error.message}`);
    else navigate('/login');
  }

  async function enrollMfa() {
    if (!supabase) return;
    setBusy(true); setNotice('');
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'KithaLovers authenticator' });
    setBusy(false);
    if (error || !data) { setNotice(`Could not start authenticator setup: ${error?.message ?? 'Unknown error'}`); return; }
    setFactorId(data.id); setFactorQr(data.totp.qr_code); setFactorSecret(data.totp.secret);
    const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: data.id });
    if (challengeError || !challenge) { setNotice(`Authenticator setup started, but verification could not start: ${challengeError?.message ?? 'Unknown error'}`); return; }
    setChallengeId(challenge.id); setNotice('Scan the QR code with an authenticator app, then enter the current 6-digit code to confirm setup.');
  }

  async function verifyMfa(e: FormEvent) {
    e.preventDefault(); if (!supabase || !factorId || !challengeId || !/^\d{6}$/.test(otp)) { setNotice('Enter the 6-digit code from your authenticator app.'); return; }
    setBusy(true); setNotice('');
    const { error } = await supabase.auth.mfa.verify({ factorId, challengeId, code: otp });
    setBusy(false);
    if (error) { setNotice(`Could not verify authenticator code: ${error.message}`); return; }
    setFactorVerified(true); setFactorQr(''); setFactorSecret(''); setChallengeId(''); setOtp('');
    setNotice('Multi-factor authentication is enabled for this account. Keep your authenticator app available when signing in.');
  }

  async function disableMfa() {
    if (!supabase || !factorId || !window.confirm('Disable multi-factor authentication for this account?')) return;
    setBusy(true); setNotice('');
    const { error } = await supabase.auth.mfa.unenroll({ factorId });
    setBusy(false);
    if (error) { setNotice(`Could not disable MFA: ${error.message}`); return; }
    setFactorId(''); setFactorVerified(false); setNotice('Multi-factor authentication has been disabled.');
  }

  return <div className="app-page"><HeaderComponent/><main className="discover-app wrap settings-page">
    <div className="app-title"><div><div className="eyebrow">Protect your account</div><h1>Account security</h1><p>Review your sign-in session, password recovery, and additional verification.</p></div><Link to="/settings" className="text-link">← Account settings</Link></div>
    {loading ? <div className="notice">Checking your account security…</div> : <>
      <section className="connection-section settings-panel"><h2>Current session</h2><p className="settings-help">Signed in as <strong>{email || 'Unknown account'}</strong></p><p className="settings-help">{sessionStarted ? `Current access token expires: ${sessionStarted}` : 'Session expiry information is not available.'}</p><p className="settings-help">Account ID: <code>{userId}</code></p><button type="button" className="button button-small button-outline danger-outline" disabled={busy} onClick={() => void signOutEverywhere()}>{busy ? 'Working…' : 'Sign out on all devices'}</button><small className="settings-help">This asks Supabase Auth to revoke refresh sessions globally. Existing access tokens may remain valid until they expire.</small></section>
      <section className="connection-section settings-panel"><h2>Password recovery</h2><p className="settings-help">Send a password-reset link to the email associated with your account. Recovery works only if the Supabase redirect URL and email delivery are configured.</p><form className="settings-form" onSubmit={sendRecovery}><label>Email address<input type="email" required autoComplete="email" value={recoveryEmail} onChange={e => setRecoveryEmail(e.target.value)} /></label><button className="button button-small" disabled={busy || !recoveryEmail.trim()}>{busy ? 'Sending…' : 'Send password-reset link'}</button></form></section>
      <section className="connection-section settings-panel"><div className="settings-heading"><div><h2>Multi-factor authentication</h2><p>Add a second verification step using an authenticator app that supports time-based one-time passwords (TOTP).</p></div><span className={factorVerified ? 'settings-status status-on' : 'settings-status'}>{factorVerified ? 'Enabled' : 'Not enabled'}</span></div>
        {factorVerified ? <button type="button" className="button button-small button-outline danger-outline" disabled={busy} onClick={() => void disableMfa()}>Disable authenticator MFA</button> : <><button type="button" className="button button-small" disabled={busy || Boolean(factorQr)} onClick={() => void enrollMfa()}>{busy ? 'Preparing…' : 'Set up authenticator'}</button>{factorQr && <div className="mfa-setup"><p>Scan this QR code in your authenticator app. If you cannot scan it, enter the setup key manually.</p><img loading="lazy" decoding="async" className="mfa-qr" src={factorQr.startsWith('data:') ? factorQr : `data:image/svg+xml;utf8,${encodeURIComponent(factorQr)}`} alt="Authenticator setup QR code"/><p><strong>Setup key:</strong> <code>{factorSecret}</code></p><form className="settings-form" onSubmit={verifyMfa}><label>6-digit authenticator code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}/></label><button className="button button-small" disabled={busy || otp.length !== 6}>{busy ? 'Verifying…' : 'Verify and enable MFA'}</button><button type="button" className="button button-small button-outline" disabled={busy} onClick={() => { setFactorQr(''); setFactorSecret(''); setFactorId(''); setChallengeId(''); setOtp(''); setNotice('Authenticator setup cancelled.'); }}>Cancel setup</button></form></div>}</>}
        <small className="settings-help">MFA availability and enforcement depend on your Supabase Auth configuration. Keep access to your authenticator; test recovery before requiring MFA for all users.</small>
      </section>
    </>}
    {notice && <div className="notice" role="status">{notice}</div>}
  </main></div>;
}

export function ProtectedAccountSecurity({ HeaderComponent }: { HeaderComponent: ComponentType }) {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    let alive = true;
    async function check() {
      if (!supabase) { if (alive) { setSignedIn(false); setChecking(false); } return; }
      const { data } = await supabase.auth.getSession();
      if (!alive) return;
      setSignedIn(Boolean(data.session)); setChecking(false);
    }
    void check();
    if (!supabase) return () => { alive = false; };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => { if (alive) { setSignedIn(Boolean(session)); setChecking(false); } });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);
  if (checking) return <div className="auth-page"><main className="wrap"><p>Checking your session…</p></main></div>;
  if (!signedIn) { navigate('/login'); return null; }
  return <AccountSecurityPage HeaderComponent={HeaderComponent}/>;
}

export function ProtectedSettings({ HeaderComponent }: { HeaderComponent: ComponentType }) {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    let alive = true;
    async function check() {
      if (!supabase) { if (alive) { setSignedIn(false); setChecking(false); } return; }
      const { data } = await supabase.auth.getSession();
      if (!alive) return;
      setSignedIn(Boolean(data.session)); setChecking(false);
    }
    void check();
    if (!supabase) return () => { alive = false; };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => { if (alive) { setSignedIn(Boolean(session)); setChecking(false); } });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);
  if (checking) return <div className="auth-page"><main className="wrap"><p>Checking your session…</p></main></div>;
  if (!signedIn) { navigate('/login'); return null; }
  return <SettingsPage HeaderComponent={HeaderComponent}/>;
}


export function SafetyCenterPage({ HeaderComponent }: { HeaderComponent: ComponentType }) {
  return <div className="app-page">
    <HeaderComponent />
    <main className="discover-app wrap moderation-page">
      <div className="app-title">
        <div>
          <div className="eyebrow">KithaLovers trust & safety</div>
          <h1>Your safety, your boundaries.</h1>
          <p>Practical guidance for making respectful connections and using the tools available on KithaLovers.</p>
        </div>
        <Link to="/settings" className="text-link">Privacy settings →</Link>
      </div>

      <section className="connection-section settings-panel">
        <div className="settings-heading">
          <div>
            <h2>Before you connect</h2>
            <p>Take your time. You never owe anyone a reply, personal details, money, or a meeting.</p>
          </div>
        </div>
        <ul className="safety-guide-list">
          <li><strong>Keep personal information private.</strong> Avoid sharing passwords, verification codes, financial information, your home address, or documents with people you have just met.</li>
          <li><strong>Watch for pressure and scams.</strong> Be cautious if someone asks for money, tries to move you quickly to another service, or pressures you to act urgently.</li>
          <li><strong>Meet thoughtfully.</strong> If you choose to meet in person, consider a public place, arrange your own transport, tell someone you trust, and leave if you feel uncomfortable.</li>
          <li><strong>Respect boundaries.</strong> Consent and respect matter online and offline. Stop contact when someone asks you to.</li>
        </ul>
      </section>

      <section className="connection-section settings-panel">
        <div className="settings-heading">
          <div>
            <h2>Block or report a member</h2>
            <p>If an interaction feels unsafe or violates community expectations, use the tools on the relevant profile or conversation when available.</p>
          </div>
        </div>
        <ul className="safety-guide-list">
          <li><strong>Block:</strong> Blocking is intended to prevent further interaction between the accounts in supported areas of the app.</li>
          <li><strong>Report:</strong> Include clear, factual details that help moderators review the concern. Do not include unnecessary sensitive information.</li>
          <li><strong>Follow up:</strong> Administrators can review submitted reports. Submitting a report does not guarantee a particular outcome or an immediate response.</li>
        </ul>
        <p className="moderation-footnote">For immediate danger or an emergency, contact your local emergency services or a trusted local support organisation. KithaLovers is not an emergency-response service.</p>
      </section>

      <section className="connection-section settings-panel">
        <div className="settings-heading">
          <div>
            <h2>Privacy and account control</h2>
            <p>You can manage several account choices from within KithaLovers.</p>
          </div>
        </div>
        <div className="safety-action-grid">
          <Link to="/settings" className="safety-action-card"><strong>Account settings</strong><span>Manage profile visibility and account details.</span><span className="text-link">Open settings →</span></Link>
          <Link to="/security" className="safety-action-card"><strong>Account security</strong><span>Review available sign-in and session security options.</span><span className="text-link">Open security →</span></Link>
          <Link to="/settings" className="safety-action-card"><strong>Data and deletion requests</strong><span>Export available account data or submit an account deletion request.</span><span className="text-link">Manage my data →</span></Link>
        </div>
      </section>

      <section className="connection-section settings-panel">
        <div className="settings-heading">
          <div>
            <h2>Community expectations</h2>
            <p>KithaLovers is for adults seeking respectful friendship, dating, or other mutually welcome connections.</p>
          </div>
        </div>
        <ul className="safety-guide-list">
          <li>No harassment, threats, hate, stalking, impersonation, or unwanted repeated contact.</li>
          <li>No fraud, coercion, sexual exploitation, or requests that pressure others to provide money or private information.</li>
          <li>No sharing another person's private information or images without permission.</li>
          <li>Use accurate information and do not create accounts to evade moderation or a block.</li>
        </ul>
      </section>

      <div className="notice" role="note">
        This Safety Center is guidance, not a guarantee of safety or legal advice. Review and adapt these guidelines, privacy disclosures, and support procedures to your organisation's actual practices and applicable law before public launch.
      </div>
      <p><Link to="/" className="text-link">← Back to KithaLovers home</Link></p>
    </main>
  </div>;
}



export function HelpCenterPage({ HeaderComponent }: { HeaderComponent: ComponentType }) {
  const [openItems, setOpenItems] = useState<number[]>([0]);
  const groups = [
    { title: 'Getting started', items: [
      ['How do I create an account?', 'Choose Create account, register with your email, and follow the prompts to complete your profile. Google sign-in may also be available depending on your project configuration.'],
      ['Why do I need to complete my profile?', 'A complete, accurate profile helps other members understand your interests and makes discovery more useful. Only provide information you are comfortable sharing.'],
      ['Who can use KithaLovers?', 'KithaLovers is intended for adults aged 18 and over. Use accurate details and do not create an account on behalf of someone else.']
    ]},
    { title: 'Discovery and connections', items: [
      ['How does discovery work?', 'The Discover area helps you browse profiles. Availability and profile visibility depend on your settings and the information members have added.'],
      ['What is a connection request?', 'A connection request lets you express interest in connecting. The other member can respond to it; a match is created when the app’s matching flow confirms mutual interest.'],
      ['Where can I see my connections?', 'Open Connections from the main navigation to review your available connections and continue a conversation where messaging is enabled.']
    ]},
    { title: 'Messaging and photos', items: [
      ['Who can I message?', 'Messaging is designed for matched connections. If you cannot open a conversation, check your connection status and whether either account has been blocked or suspended.'],
      ['How do I add or change a profile photo?', 'Use your profile or profile setup controls to upload a photo. Choose an image you have the right to use and avoid uploading private documents or someone else’s image without permission.'],
      ['Why can’t I send a message or request?', 'Check your connection status and internet connection. Some actions may be restricted by account status, privacy settings, blocks, or moderation safeguards.']
    ]},
    { title: 'Privacy and account security', items: [
      ['How do I control profile visibility?', 'Open Account Settings to review the visibility option and other account details available to you. Changes depend on the app’s current settings and policies.'],
      ['How can I secure my account?', 'Open Account Security to review session options and available multi-factor authentication controls. Never share your password or one-time verification codes.'],
      ['Can I export or request deletion of my data?', 'Use the data-management controls in Account Settings to export available account information or submit a deletion request. A request may require administrator review; submitting it does not mean the account has already been deleted.']
    ]},
    { title: 'Safety and support', items: [
      ['How do I block or report someone?', 'Use the block or report controls available on the relevant profile or conversation. Include clear, factual information in a report and avoid sharing unnecessary sensitive details.'],
      ['What happens after I submit a report?', 'Administrators can review reports and decide what action is appropriate. Submitting a report does not guarantee a particular outcome or an immediate response.'],
      ['What if I am in immediate danger?', 'Contact local emergency services or a trusted local support organisation. KithaLovers is not an emergency-response service.']
    ]}
  ];
  let index = -1;
  return <div className="app-page"><HeaderComponent/><main className="discover-app wrap help-page">
    <div className="app-title"><div><div className="eyebrow">KithaLovers support</div><h1>How can we help?</h1><p>Quick answers to common questions about your account, connections, privacy, and safety.</p></div><Link to="/" className="text-link">← Home</Link></div>
    <div className="help-shortcuts">
      <Link to="/settings" className="help-shortcut"><strong>Account settings</strong><span>Profile visibility and data controls →</span></Link>
      <Link to="/security" className="help-shortcut"><strong>Account security</strong><span>Sessions and sign-in protection →</span></Link>
      <Link to="/safety" className="help-shortcut"><strong>Trust &amp; Safety</strong><span>Safer connections and reporting →</span></Link>
    </div>
    {groups.map(group => <section className="connection-section settings-panel help-group" key={group.title}><h2>{group.title}</h2><div className="help-faq-list">{group.items.map(([question, answer]) => { index += 1; const itemIndex = index; const expanded = openItems.includes(itemIndex); return <article className="help-faq" key={question}><button type="button" className="help-question" aria-expanded={expanded} onClick={() => setOpenItems(old => expanded ? old.filter(item => item !== itemIndex) : [...old, itemIndex])}><span>{question}</span><span aria-hidden="true">{expanded ? '−' : '+'}</span></button>{expanded && <p className="help-answer">{answer}</p>}</article>; })}</div></section>)}
    <section className="connection-section settings-panel help-contact"><h2>Still need help?</h2><p>Review the relevant settings or safety guidance first. If you provide support outside the app, use your organisation’s verified support channel and never send passwords or authentication codes.</p><Link to="/safety" className="button button-primary">Visit Trust &amp; Safety <ArrowRight size={16}/></Link></section>
    <p className="moderation-footnote">This Help Center describes common app flows. Exact options may vary as KithaLovers evolves. For urgent danger, contact local emergency services.</p>
  </main></div>;
}

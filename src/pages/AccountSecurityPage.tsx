import { useEffect, useState, type ComponentType, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';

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

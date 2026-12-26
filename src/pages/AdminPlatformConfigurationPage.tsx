import { useCallback, useEffect, useState, type ComponentType } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity, AlertTriangle, ArrowLeft, CheckCircle2, Clock3, Compass,
  CreditCard, LockKeyhole, MessageCircle, RefreshCw, Save,
  Settings2, ShieldCheck, UserPlus, Video,
} from 'lucide-react';
import { supabase } from '../lib/supabase';

type Props = { HeaderComponent: ComponentType };
type SettingCategory = 'Access' | 'Community' | 'Communication' | 'Membership' | 'Operations';
type PlatformSetting = {
  setting_key: string;
  setting_value: boolean;
  label: string;
  description: string;
  category: SettingCategory;
  updated_at: string | null;
  updated_by_email: string | null;
};
type SettingDefinition = {
  key: string; label: string; description: string; category: SettingCategory;
  icon: typeof Settings2; safety?: boolean;
};
const definitions: SettingDefinition[] = [
  { key: 'registrations_enabled', label: 'New member registration', description: 'Allow visitors to create new KithaLovers accounts using email or Google sign-in.', category: 'Access', icon: UserPlus },
  { key: 'maintenance_mode', label: 'Maintenance mode', description: 'Display a maintenance notice and pause ordinary member access while administrators continue working.', category: 'Operations', icon: LockKeyhole },
  { key: 'discovery_enabled', label: 'Member discovery', description: 'Allow members to browse and discover other visible profiles.', category: 'Community', icon: Compass },
  { key: 'messaging_enabled', label: 'Private messaging', description: 'Allow members to open conversations and exchange messages.', category: 'Communication', icon: MessageCircle, safety: true },
  { key: 'voice_calls_enabled', label: 'Voice and video calls', description: 'Allow members to start voice and video calls from conversations.', category: 'Communication' , icon: Video },
  { key: 'paid_memberships_enabled', label: 'Paid membership upgrades', description: 'Allow members to view paid plans and submit membership upgrade requests.', category: 'Membership', icon: CreditCard },
  { key: 'profile_verification_enabled', label: 'Profile verification', description: 'Allow members to submit profile verification requests.', category: 'Community', icon: ShieldCheck },
];
const categories: SettingCategory[] = ['Access', 'Operations', 'Community', 'Communication', 'Membership'];

export function AdminPlatformConfigurationPage({ HeaderComponent }: Props) {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [settings, setSettings] = useState<PlatformSetting[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingKey, setSavingKey] = useState('');
  const [reason, setReason] = useState('');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let alive = true;
    async function verify() {
      if (!supabase) { setNotice({ type: 'error', text: 'Supabase is not configured.' }); setChecking(false); return; }
      const { data: { user } } = await supabase.auth.getUser();
      if (!alive) return;
      if (!user) { navigate('/login'); return; }
      const admin = user.app_metadata?.role === 'admin';
      setAllowed(admin); setChecking(false);
      if (!admin) setNotice({ type: 'error', text: 'This area is restricted to authorized administrators.' });
    }
    void verify();
    return () => { alive = false; };
  }, [navigate]);

  const loadSettings = useCallback(async () => {
    if (!supabase || !allowed) return;
    setLoading(true);
    const { data, error } = await supabase.rpc('admin_get_platform_configuration');
    if (error) setNotice({ type: 'error', text: `Could not load platform configuration: ${error.message}. Apply the Stage 67 SQL migration.` });
    else setSettings((Array.isArray(data) ? data : []) as PlatformSetting[]);
    setLoading(false);
  }, [allowed]);
  useEffect(() => { if (allowed) void loadSettings(); }, [allowed, loadSettings]);

  async function updateSetting(setting: PlatformSetting) {
    if (!supabase || savingKey) return;
    const explanation = reason.trim();
    if (explanation.length < 8) { setNotice({ type: 'error', text: 'Enter a reason of at least 8 characters before changing a platform setting.' }); return; }
    const nextValue = !setting.setting_value;
    const confirmation = nextValue
      ? `Enable “${setting.label}”? This change will affect the platform.`
      : `Disable “${setting.label}”? This may affect members currently using this feature.`;
    if (!window.confirm(confirmation)) return;
    setSavingKey(setting.setting_key); setNotice(null);
    const { error } = await supabase.rpc('admin_update_platform_configuration', {
      p_setting_key: setting.setting_key,
      p_setting_value: nextValue,
      p_reason: explanation,
    });
    if (error) setNotice({ type: 'error', text: `Could not update ${setting.label}: ${error.message}` });
    else { setReason(''); setNotice({ type: 'success', text: `${setting.label} ${nextValue ? 'enabled' : 'disabled'} successfully. The change was recorded in the administrator audit log.` }); await loadSettings(); }
    setSavingKey('');
  }

  const settingsByKey = new Map(settings.map(item => [item.setting_key, item]));
  const enabledCount = definitions.filter(item => settingsByKey.get(item.key)?.setting_value).length;
  const missingCount = definitions.filter(item => !settingsByKey.has(item.key)).length;

  if (checking) return <div className="app-page"><HeaderComponent/><main className="wrap s67-config-wrap"><p>Checking administrator access…</p></main></div>;
  if (!allowed) return <div className="app-page"><HeaderComponent/><main className="wrap s67-config-wrap"><h1>Administrator access required</h1><p>{notice?.text || 'This page is only available to administrators.'}</p><Link to="/" className="button button-small">Return home</Link></main></div>;

  return <div className="app-page s67-config-page"><HeaderComponent/><main className="wrap s67-config-wrap">
    <div className="s67-config-breadcrumb"><Link to="/admin/dashboard"><ArrowLeft size={14}/> Admin command center</Link><span>PLATFORM OPERATIONS</span></div>
    <section className="s67-config-hero">
      <div><span className="s67-config-kicker"><Settings2 size={15}/> KITHALOVERS · CONTROL ROOM</span><h1>Platform configuration<span>.</span></h1><p>Manage platform availability from one audited workspace. Feature switches are enforced at supported database operations, and maintenance mode also displays a platform-wide member notice.</p><div className="s67-config-meta"><span><ShieldCheck size={14}/> Administrator controlled</span><span><Activity size={14}/> Every change audited</span></div></div>
      <div className="s67-config-hero-stat"><strong>{enabledCount}/{definitions.length}</strong><span>features enabled</span><small>{missingCount ? `${missingCount} setting${missingCount === 1 ? '' : 's'} not initialized` : 'Configuration initialized'}</small></div>
    </section>
    {notice && <div className={`s67-config-notice ${notice.type}`} role={notice.type === "error" ? "alert" : "status"} aria-live="polite">{notice.type === 'success' ? <CheckCircle2 size={17}/> : <AlertTriangle size={17}/>}<span>{notice.text}</span><button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notice">×</button></div>}
    <section className="s67-config-summary"><article><span><Activity size={18}/></span><div><strong>{enabledCount}</strong><small>Enabled features</small></div></article><article><span><LockKeyhole size={18}/></span><div><strong>{definitions.length - enabledCount}</strong><small>Disabled features</small></div></article><article><span><Clock3 size={18}/></span><div><strong>Audited</strong><small>All configuration changes</small></div></article></section>
    <section className="s67-config-change-panel"><div><span className="s67-config-change-icon"><Save size={19}/></span><div><h3>Change authorization</h3><p>Every toggle requires a reason. The database records the administrator, setting, previous value, new value, reason and timestamp.</p></div></div><label htmlFor="s67-change-reason">Reason for your next configuration change</label><textarea id="s67-change-reason" rows={3} value={reason} onChange={event => setReason(event.target.value)} placeholder="Example: Temporarily pause new registrations while reviewing unusual signup activity." maxLength={500}/><small>{reason.trim().length}/500 characters · Minimum 8 characters</small></section>
    <div className="s67-config-heading"><div><span>FEATURE CONTROL</span><h2>Controls by platform area</h2><p>Review each category below. Set your change reason above before switching a control; each change is audited.</p></div><button type="button" className="s67-refresh" onClick={() => void loadSettings()} disabled={loading}><RefreshCw size={15} className={loading ? 's67-spin' : ''}/>{loading ? 'Refreshing…' : 'Refresh'}</button></div>
    {loading && settings.length === 0 ? <div className="s67-config-loading">Loading platform settings…</div> : categories.map(category => {
      const rows = definitions.filter(item => item.category === category);
      return <section className="s67-config-category" key={category}><div className="s67-config-category-title"><h3>{category}</h3><span>{rows.length} controls</span></div><div className="s67-config-grid">{rows.map(definition => {
        const setting = settingsByKey.get(definition.key);
        const Icon = definition.icon;
        const enabled = setting?.setting_value ?? false;
        return <article className={`s67-config-card ${enabled ? 'is-enabled' : 'is-disabled'}`} key={definition.key}>
          <div className="s67-config-card-top"><span className="s67-config-icon"><Icon size={19}/></span><span className={`s67-config-state ${enabled ? 'on' : 'off'}`}><i/>{setting ? (enabled ? 'Enabled' : 'Disabled') : 'Not configured'}</span></div>
          <h4>{definition.label}</h4><p>{definition.description}</p>
          {definition.safety && <div className="s67-safety-note"><ShieldCheck size={13}/> Essential safety and reporting tools remain available.</div>}
          <div className="s67-config-card-footer"><small>{setting?.updated_at ? `Updated ${new Date(setting.updated_at).toLocaleString()}` : 'Awaiting initial setup'}</small><button type="button" className={enabled ? 's67-toggle active' : 's67-toggle'} role="switch" aria-checked={enabled} aria-label={`${enabled ? 'Disable' : 'Enable'} ${definition.label}`} disabled={!setting || Boolean(savingKey)} onClick={() => setting && void updateSetting(setting)}><span/></button></div>
          {savingKey === definition.key && <div className="s67-saving-line">Saving change…</div>}
        </article>;
      })}</div></section>;
    })}
    <div className="s67-config-footnote"><ShieldCheck size={17}/><p><strong>Safety safeguard:</strong> changing a flag does not delete member data. Settings are enforced at supported server-side operations. Registration enforcement additionally requires enabling the Supabase Auth Before User Created hook. Reporting, blocking and essential safety functions are not controlled by these switches.</p></div>
  </main></div>;
}

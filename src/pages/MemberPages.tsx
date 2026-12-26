import { useEffect, useState, type ComponentType } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, BarChart3, Bookmark, Compass, Eye, EyeOff, Heart, MessageCircle, Phone, ShieldCheck, Sparkles, UserRound, Users } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { ActivitySummary } from '../lib/app-types';
import { compatibilityFor, type DiscoverProfile } from '../lib/profile-utils';

export function PresencePrivacyPage({ HeaderComponent }: { HeaderComponent: ComponentType }) {
  const navigate = useNavigate();
  const [showOnline, setShowOnline] = useState(false);
  const [showLastSeen, setShowLastSeen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [userId, setUserId] = useState('');
  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!supabase) { setNotice('Supabase is not configured.'); setLoading(false); return; }
      const { data: { user } } = await supabase.auth.getUser();
      if (!active) return;
      if (!user) { navigate('/login'); return; }
      setUserId(user.id);
      const { data, error } = await supabase.from('member_presence').select('show_online,show_last_seen').eq('user_id', user.id).maybeSingle();
      if (!active) return;
      if (error) setNotice(`Could not load privacy settings: ${error.message}. Apply Stage 26 SQL.`);
      else { setShowOnline(Boolean(data?.show_online)); setShowLastSeen(Boolean(data?.show_last_seen)); }
      setLoading(false);
    };
    void load();
    return () => { active = false; };
  }, [navigate]);
  const save = async (key: 'show_online' | 'show_last_seen', value: boolean) => {
    if (!supabase || !userId) return;
    setBusy(true); setNotice('');
    const { error } = await supabase.from('member_presence').update({ [key]: value }).eq('user_id', userId);
    setBusy(false);
    if (error) { setNotice(`Could not save privacy setting: ${error.message}`); return; }
    if (key === 'show_online') setShowOnline(value);
    else setShowLastSeen(value);
    setNotice('Presence privacy preference saved.');
  };
  return <div className="app-page"><HeaderComponent/><main className="wrap stage25-page"><div className="app-title"><div><div className="eyebrow"><Eye size={15}/> Privacy</div><h1>Online status & last seen</h1><p>Choose what other members can learn about your activity.</p></div><Link to="/settings" className="text-link">Settings →</Link></div>
    <section className="connection-section settings-panel"><h2>Presence visibility</h2><p className="settings-help">Both options are off by default. Your status is never shared with members you have blocked or who have blocked you.</p>
      {loading ? <p>Loading preferences…</p> : <><label className="stage26-setting"><span><strong>Show when I'm online</strong><small>Members may see a green online indicator while this app is active.</small></span><input type="checkbox" checked={showOnline} disabled={busy} onChange={e => void save('show_online', e.target.checked)}/></label><label className="stage26-setting"><span><strong>Show my last seen</strong><small>Members may see how recently you were active, even when you're offline.</small></span><input type="checkbox" checked={showLastSeen} disabled={busy} onChange={e => void save('show_last_seen', e.target.checked)}/></label></>}
    </section>{notice && <div className="notice" role="status">{notice}</div>}
  </main></div>;
}

type DashboardMatch = { id: string; otherId: string; name: string; photo: string | null; lastMessage: string | null; lastAt: string | null };
export function MemberDashboardPage({ HeaderComponent }: { HeaderComponent: ComponentType }) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activityRevision, setActivityRevision] = useState(0);
  const [profile, setProfile] = useState<DiscoverProfile | null>(null);
  const [stats, setStats] = useState({ matches: 0, unread: 0, visitors: 0, requests: 0 });
  const [recent, setRecent] = useState<DashboardMatch[]>([]);
  const [recommended, setRecommended] = useState<{ person: DiscoverProfile; score: number; shared: string[] }[]>([]);
  const [completion, setCompletion] = useState({ score: 0, missing: [] as string[] });
  useEffect(() => {
    const refresh = () => setActivityRevision(n=>n+1);
    window.addEventListener('kitha:activity-changed', refresh);
    const timer = window.setInterval(refresh, 45000);
    const onFocus = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange',onFocus);
    return () => { window.removeEventListener('kitha:activity-changed',refresh); window.clearInterval(timer); document.removeEventListener('visibilitychange',onFocus); };
  }, []);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      if (!supabase) { setError('Supabase is not configured.'); setLoading(false); return; }
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (!alive) return;
      if (authError || !user) { navigate('/login', { replace: true }); return; }
      const uid = user.id;
      const [self, requests, matches, activity, ownInterests, candidates, candidateInterests, blocks] = await Promise.all([
        supabase.from('profiles').select('id,display_name,birth_date,bio,city,country,intent,photo_url,verified_at,created_at').eq('id', uid).maybeSingle(),
        supabase.from('connection_requests').select('id', { count: 'exact', head: true }).eq('recipient_id', uid).eq('status','pending'),
        supabase.from('matches').select('id,user_one,user_two,created_at').or(`user_one.eq.${uid},user_two.eq.${uid}`).order('created_at', { ascending: false }),
        supabase.rpc('my_profile_activity'),
        supabase.from('profile_interests').select('interests(name)').eq('profile_id',uid),
        supabase.from('profiles').select('id,display_name,birth_date,bio,city,country,intent,photo_url,verified_at,created_at').eq('is_visible',true).eq('is_suspended',false).neq('id',uid).limit(70),
        supabase.from('profile_interests').select('profile_id,interests(name)'),
        supabase.from('blocks').select('blocker_id,blocked_id').or(`blocker_id.eq.${uid},blocked_id.eq.${uid}`)
      ]);
      if (!alive) return;
      if (self.error || matches.error) { setError(self.error?.message || matches.error?.message || 'Unable to load dashboard.'); setLoading(false); return; }
      const mine = self.data as DiscoverProfile | null;
      setProfile(mine);
      const checklist = [
        { label:'Add your display name', done: Boolean(mine?.display_name?.trim()) },
        { label:'Add your birth date', done: Boolean(mine?.birth_date) },
        { label:'Write your bio', done: Boolean(mine?.bio?.trim()) },
        { label:'Add a profile photo', done: Boolean(mine?.photo_url) },
        { label:'Add your city', done: Boolean(mine?.city?.trim()) },
        { label:'Add your country', done: Boolean(mine?.country?.trim()) },
        { label:'Choose your connection goal', done: Boolean(mine?.intent) },
        { label:'Add interests', done: Boolean(ownInterests.data?.length) }
      ];
      setCompletion({score:Math.round(checklist.filter(x=>x.done).length/checklist.length*100),missing:checklist.filter(x=>!x.done).map(x=>x.label)});
      const matchRows = matches.data ?? [];
      const ids = matchRows.map(m=>m.id);
      const peers = matchRows.map(m=>m.user_one === uid ? m.user_two : m.user_one);
      const [peerRes, messageRes, unreadRes] = await Promise.all([
        peers.length ? supabase.from('profiles').select('id,display_name,photo_url').in('id',peers) : Promise.resolve({data:[],error:null}),
        ids.length ? supabase.from('messages').select('match_id,body,created_at,sender_id').in('match_id',ids).order('created_at',{ascending:false}).limit(300) : Promise.resolve({data:[],error:null}),
        ids.length ? supabase.from('messages').select('id',{count:'exact',head:true}).in('match_id',ids).neq('sender_id',uid).is('read_at',null) : Promise.resolve({count:0,error:null})
      ]);
      if (!alive) return;
      const names = new Map((peerRes.data ?? []).map(x=>[x.id,x]));
      const latest = new Map<string,{body:string;created_at:string}>();
      for(const msg of messageRes.data ?? []) if(!latest.has(msg.match_id)) latest.set(msg.match_id,{body:msg.body ?? '',created_at:msg.created_at});
      const conversationRows = matchRows.map(m=>{
        const otherId=m.user_one===uid?m.user_two:m.user_one;
        const other=names.get(otherId);
        const last=latest.get(m.id);
        return {id:m.id,otherId,name:other?.display_name || 'Member',photo:other?.photo_url ?? null,lastMessage:last?.body ?? null,lastAt:last?.created_at ?? m.created_at};
      }).sort((a,b)=>Date.parse(b.lastAt ?? '')-Date.parse(a.lastAt ?? ''));
      setRecent(conversationRows.slice(0,4));
      setStats({matches:matchRows.length,unread:unreadRes.error?0:unreadRes.count??0,requests:requests.error?0:requests.count??0,visitors:activity.error?0:Number((activity.data as ActivitySummary)?.unique_visitors??0)});
      const excluded = new Set([uid,...peers,...(blocks.data??[]).map(b=>b.blocker_id===uid?b.blocked_id:b.blocker_id)]);
      const interestNames=(rows:unknown[]):string[]=>rows.flatMap(row=>{
        const r=row as {interests?:{name?:string}|{name?:string}[]|null};
        return Array.isArray(r.interests)?r.interests.map(i=>i.name??''):[r.interests?.name??''];
      }).filter(Boolean);
      const myInterests=interestNames((ownInterests.data??[]) as unknown[]);
      const interestsByProfile=new Map<string,string[]>();
      for(const r of candidateInterests.data??[]){
        const arr=interestsByProfile.get(r.profile_id)??[];
        arr.push(...interestNames([r]));interestsByProfile.set(r.profile_id,arr);
      }
      const suggestions=(candidates.data??[]).filter(p=>!excluded.has(p.id)).map(p=>{
        const person={...p,interests:interestsByProfile.get(p.id)??[]} as DiscoverProfile;
        const score=compatibilityFor(person,myInterests,mine?.intent??'',mine?.city??'',mine?.country??'');
        return {person,score:score.score,shared:score.shared};
      }).sort((a,b)=>b.score-a.score).slice(0,3);
      setRecommended(suggestions);
      setLoading(false);
    };
    void load();
    return ()=>{alive=false;};
  },[navigate,activityRevision]);
  return <div className="app-page"><HeaderComponent/><main className="wrap stage37-dashboard kl-member-pro">
    <div className="stage37-welcome"><div><div className="eyebrow"><Sparkles size={16}/> Your space</div><h1>Welcome back{profile?.display_name ? `, ${profile.display_name.split(' ')[0]}` : ''}!</h1><p>Your connections, conversations and discoveries in one place.</p></div><Link to="/discover" className="button"><Compass size={17}/> Explore members</Link></div>
    {loading ? <div className="notice" role="status">Loading your dashboard…</div> : error ? <div className="notice" role="alert">{error}</div> : <>
      <section className="stage37-stats" aria-label="Your activity">
        <Link to="/connections" className="stage37-stat"><Heart size={22}/><strong>{stats.matches}</strong><span>Matches</span></Link>
        <Link to="/connections" className="stage37-stat"><MessageCircle size={22}/><strong>{stats.unread}</strong><span>Unread messages</span></Link>
        <Link to="/profile-activity" className="stage37-stat"><Eye size={22}/><strong>{stats.visitors}</strong><span>Unique visitors</span></Link>
        <Link to="/connections" className="stage37-stat"><Users size={22}/><strong>{stats.requests}</strong><span>Pending requests</span></Link>
      </section>
      <div className="stage37-columns"><section className="stage37-panel"><div className="stage37-panel-heading"><h2>Recent conversations</h2><Link to="/connections">All chats →</Link></div>
        {recent.length ? recent.map(m=><Link key={m.id} to={`/messages/${m.id}`} className="stage37-conversation"><div className="stage37-avatar">{m.photo?<img loading="lazy" decoding="async" src={m.photo} alt=""/>:<UserRound size={23}/>}</div><div><strong>{m.name}</strong><small>{m.lastMessage ? m.lastMessage.slice(0,85) : 'Say hello to start a conversation'}</small></div><ArrowRight size={16}/></Link>) : <p className="stage37-empty">No conversations yet. Discover someone new and start connecting.</p>}
      </section><section className="stage37-panel"><div className="stage37-panel-heading"><h2>Your profile</h2><Link to="/profile-setup">Edit profile →</Link></div>
        <div className="stage37-profile-summary"><div className="stage37-avatar large">{profile?.photo_url?<img loading="lazy" decoding="async" src={profile.photo_url} alt="Your profile"/>:<UserRound size={28}/>}</div><div><strong>{profile?.display_name || 'Your profile'}</strong><small>{profile?.city || 'Add your city'}{profile?.country?`, ${profile.country}`:''}</small></div></div>
        <div className="stage37-progress-label"><strong>Profile completion</strong><span>{completion.score}%</span></div><div className="stage37-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={completion.score} aria-label="Profile completion"><span style={{width:`${completion.score}%`}}/></div>
        {completion.missing.length ? <><p className="stage37-hint">Next: {completion.missing[0]}</p><Link to="/profile-setup" className="button button-small">Complete profile <ArrowRight size={15}/></Link></> : <p className="stage37-hint">Your profile is complete. Keep it up to date!</p>}
      </section></div>
      <section className="stage37-panel"><div className="stage37-panel-heading"><h2>Recommended for you</h2><Link to="/discover">See more →</Link></div>
        {recommended.length ? <div className="stage37-recommendations">{recommended.map(({person,score,shared})=><Link to={`/members/${person.id}`} className="stage37-recommendation" key={person.id}><div className="stage37-recommendation-photo">{person.photo_url?<img loading="lazy" decoding="async" src={person.photo_url} alt=""/>:<UserRound size={32}/>}</div><div className="stage37-recommendation-info"><strong>{person.display_name}</strong><small>{person.city || person.country || 'KithaLovers member'}</small><span className="stage37-score">{score}% profile compatibility</span>{shared.length>0&&<small>{shared.slice(0,3).join(' · ')}</small>}</div></Link>)}</div> : <p className="stage37-empty">New recommendations will appear as members join and complete their profiles.</p>}
        <p className="stage37-disclaimer">Compatibility reflects shared profile information, not a prediction of relationship success.</p>
      </section>
      <section className="stage37-quick" aria-label="Quick actions"><Link to="/discover"><Compass size={18}/> Discover</Link><Link to="/connections"><MessageCircle size={18}/> Messages</Link><Link to="/call-history"><Phone size={18}/> Call history</Link><Link to="/favorites"><Bookmark size={18}/> Favorites</Link><Link to="/profile-setup"><UserRound size={18}/> My profile</Link></section>
    </>}
  </main></div>;
}

export function ProfileActivityPage({ HeaderComponent }: { HeaderComponent: ComponentType }) {
  const navigate = useNavigate();
  const [stats, setStats] = useState<ActivitySummary | null>(null);
  const [anonymous, setAnonymous] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [userId, setUserId] = useState('');
  useEffect(() => {
    let alive = true;
    async function load() {
      if (!supabase) { setNotice('Supabase is not configured.'); setLoading(false); return; }
      const { data: { user } } = await supabase.auth.getUser();
      if (!alive) return;
      if (!user) { navigate('/login'); return; }
      setUserId(user.id);
      const [activity, prefs] = await Promise.all([
        supabase.rpc('my_profile_activity'),
        supabase.from('profile_visit_preferences').select('anonymous_browsing').eq('user_id', user.id).maybeSingle()
      ]);
      if (!alive) return;
      if (activity.error || prefs.error) setNotice(`Unable to load activity: ${activity.error?.message || prefs.error?.message}. Run the Stage 24 SQL migration.`);
      else {
        setStats(activity.data as ActivitySummary);
        setAnonymous(Boolean(prefs.data?.anonymous_browsing));
      }
      setLoading(false);
    }
    void load();
    return () => { alive = false; };
  }, [navigate]);
  async function updateAnonymous(next: boolean) {
    if (!supabase || !userId) return;
    setSaving(true); setNotice('');
    const { error } = await supabase.from('profile_visit_preferences').upsert({ user_id: userId, anonymous_browsing: next, updated_at: new Date().toISOString() });
    setSaving(false);
    if (error) { setNotice(`Unable to save privacy setting: ${error.message}`); return; }
    setAnonymous(next);
    setNotice(next ? 'Anonymous browsing enabled. Your visits will not be recorded, and your previous visits will no longer appear in visitor lists.' : 'Anonymous browsing disabled. Future profile visits may be recorded.');
  }
  return <div className="app-page"><HeaderComponent/><main className="wrap stage24-page">
    <div className="app-title"><div><div className="eyebrow"><BarChart3 size={15}/> Member insights</div><h1>Profile activity</h1><p>See how your profile is being discovered and manage visit privacy.</p></div><Link to="/discover" className="text-link">Discover people →</Link></div>
    {loading ? <div className="notice">Loading profile activity…</div> : <>
      <div className="stage24-stats">
        <article><Eye size={23}/><strong>{stats?.total_views ?? 0}</strong><span>Total profile views</span></article>
        <article><Users size={23}/><strong>{stats?.unique_visitors ?? 0}</strong><span>Unique visitors</span></article>
        <article><Heart size={23}/><strong>{stats?.favorites_received ?? 0}</strong><span>Favorites received</span></article>
      </div>
      <section className="stage24-privacy"><div><h2>{anonymous ? <EyeOff size={20}/> : <Eye size={20}/>} Anonymous browsing</h2><p>When enabled, your future profile visits are not recorded. Your earlier visits are hidden from other members' visitor lists while this setting is on. Existing visit counts may still include previous visits.</p></div><label className="stage24-toggle"><input type="checkbox" checked={anonymous} disabled={saving} onChange={e => void updateAnonymous(e.target.checked)}/> Browse anonymously</label></section>
      <section className="stage24-visitors"><h2>Recent visitors</h2><p>Only identifiable visits are shown. Members browsing anonymously are not listed.</p>
        {!(stats?.recent_visitors?.length) ? <div className="empty-state"><Eye size={28}/><h3>No recent visitors</h3><p>When someone views your full profile, they may appear here.</p></div> : <div className="stage24-visitor-list">{stats.recent_visitors.map(visitor => <div className="stage24-visitor" key={visitor.id}><div className="stage24-avatar">{visitor.photo_url ? <img loading="lazy" decoding="async" src={visitor.photo_url} alt=""/> : <Users size={22}/>}</div><div><strong>{visitor.display_name || 'Member'}</strong><small>Last visited {new Date(visitor.visited_at).toLocaleString()}</small></div><Link to={`/members/${visitor.id}`} className="button button-small button-outline">View profile</Link></div>)}</div>}
      </section>
    </>}
    {notice && <div className="notice" role="status">{notice}</div>}
  </main></div>;
}

export function BlockedUsersPage({ HeaderComponent }: { HeaderComponent: ComponentType }) {
  const navigate = useNavigate();
  const [members, setMembers] = useState<{ id: string; name: string; created_at: string }[]>([]);
  const [policy, setPolicy] = useState('everyone');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [userId, setUserId] = useState('');

  async function load() {
    if (!supabase) { setNotice('Supabase is not configured.'); setLoading(false); return; }
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { navigate('/login'); return; }
    setUserId(user.id);
    const [blocksRes, profileRes] = await Promise.all([
      supabase.from('blocks').select('blocked_id,created_at').eq('blocker_id', user.id).order('created_at', { ascending: false }),
      supabase.from('profiles').select('connection_request_policy').eq('id', user.id).single()
    ]);
    if (blocksRes.error || profileRes.error) { setNotice(`Unable to load privacy settings: ${blocksRes.error?.message || profileRes.error?.message}`); setLoading(false); return; }
    setPolicy(profileRes.data?.connection_request_policy ?? 'everyone');
    const rows = blocksRes.data ?? [];
    // A blocked profile may be invisible by RLS; keep the entry so it can always be unblocked.
    const { data: names } = rows.length ? await supabase.from('profiles').select('id,display_name').in('id', rows.map(r => r.blocked_id)) : { data: [] as {id:string;display_name:string}[] };
    const nameMap = new Map((names ?? []).map(n => [n.id, n.display_name]));
    setMembers(rows.map(r => ({ id: r.blocked_id, name: nameMap.get(r.blocked_id) || 'Blocked member', created_at: r.created_at })));
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);
  async function unblock(id: string) {
    if (!supabase || !userId || !window.confirm('Unblock this member? They may become visible or contact you again depending on your settings.')) return;
    setBusy(id); setNotice('');
    const { error } = await supabase.from('blocks').delete().eq('blocker_id', userId).eq('blocked_id', id);
    setBusy('');
    if (error) { setNotice(`Could not unblock member: ${error.message}`); return; }
    setMembers(rows => rows.filter(r => r.id !== id)); setNotice('Member unblocked.');
  }
  async function updatePolicy(next: string) {
    if (!supabase || !userId) return;
    setBusy('policy'); setNotice('');
    const { error } = await supabase.from('profiles').update({ connection_request_policy: next }).eq('id', userId);
    setBusy('');
    if (error) { setNotice(`Could not update setting: ${error.message}`); return; }
    setPolicy(next); setNotice('Connection request preference saved.');
  }
  return <div className="app-page"><HeaderComponent/><main className="wrap stage25-page">
    <div className="app-title"><div><div className="eyebrow"><ShieldCheck size={15}/> Privacy management</div><h1>Blocked users</h1><p>Manage blocked accounts and choose who can request a connection.</p></div><Link to="/settings" className="text-link">Settings →</Link></div>
    <section className="connection-section settings-panel"><h2>Who can send me connection requests?</h2><p className="settings-help">Existing matches and messages are not deleted when you change this setting.</p><label className="stage25-policy">Connection requests<select aria-label="Who can send connection requests" value={policy} disabled={busy === 'policy'} onChange={e => void updatePolicy(e.target.value)}><option value="everyone">Everyone (visible members)</option><option value="none">Nobody</option></select></label></section>
    <section className="connection-section settings-panel"><h2>Accounts you've blocked ({members.length})</h2><p className="settings-help">Blocking prevents new connection requests and messages and hides profiles from discovery. Existing conversations are inaccessible while blocked.</p>
      {loading ? <p>Loading blocked users…</p> : members.length ? <div className="stage25-block-list">{members.map(member => <div className="stage25-block-row" key={member.id}><div><strong>{member.name}</strong><small>Blocked {new Date(member.created_at).toLocaleDateString()}</small></div><button className="button button-small button-outline" disabled={busy === member.id} onClick={() => void unblock(member.id)}>{busy === member.id ? 'Unblocking…' : 'Unblock'}</button></div>)}</div> : <p className="empty-copy">You haven't blocked anyone.</p>}
    </section>{notice && <div className="notice" role="status">{notice}</div>}
  </main></div>;
}

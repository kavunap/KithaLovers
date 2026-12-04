import { useEffect, useState, type ComponentType } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Heart, MessageCircle, Users, Pin, Archive, ArchiveRestore, VolumeX, Volume2, Search } from 'lucide-react';
import { supabase } from '../lib/supabase';

function ConnectionsPage({ HeaderComponent }: { HeaderComponent: ComponentType }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const focusedRequestId = searchParams.get('requestId');
  const [userId, setUserId] = useState('');
  const [incoming, setIncoming] = useState<{ id: string; sender_id: string; status: string; display_name: string; city: string | null; country: string | null }[]>([]);
  const [matches, setMatches] = useState<{ id: string; other_id: string; display_name: string; city: string | null; country: string | null; created_at: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState('');
  const [conversationSearch, setConversationSearch] = useState('');
  const [inboxTab, setInboxTab] = useState<'inbox' | 'archived'>('inbox');
  const [conversationPrefs, setConversationPrefs] = useState<Record<string,{pinned:boolean;archived:boolean;muted:boolean}>>({});
  const [conversationStats, setConversationStats] = useState<Record<string,{unread:number;last_message_at:string|null}>>({});


  async function refresh(uid?: string) {
    if (!supabase) { setNotice('Supabase is not configured.'); setLoading(false); return; }
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { navigate('/login'); return; }
    const id = uid ?? user.id;
    setUserId(id);
    const [requestRes, matchRes] = await Promise.all([
      supabase.from('connection_requests').select('id,sender_id,status,profiles!connection_requests_sender_id_fkey(display_name,city,country)').eq('recipient_id', id).eq('status', 'pending').order('created_at', { ascending: false }),
      supabase.from('matches').select('id,user_one,user_two,created_at').or(`user_one.eq.${id},user_two.eq.${id}`).order('created_at', { ascending: false })
    ]);
    if (requestRes.error || matchRes.error) {
      setNotice(`Could not load requests and matches: ${(requestRes.error || matchRes.error)?.message}`);
      setLoading(false); return;
    }
    const { data: blockRows, error: blocksError } = await supabase.from('blocks').select('blocker_id,blocked_id').or(`blocker_id.eq.${id},blocked_id.eq.${id}`);
    if (blocksError) { setNotice(`Could not check blocked users: ${blocksError.message}`); setLoading(false); return; }
    const excluded = new Set((blockRows ?? []).map(b => b.blocker_id === id ? b.blocked_id : b.blocker_id));
    const requests = (requestRes.data ?? []).filter(row => !excluded.has(row.sender_id)).map((row: any) => ({
      id: row.id, sender_id: row.sender_id, status: row.status,
      display_name: row.profiles?.display_name ?? 'KithaLovers member',
      city: row.profiles?.city ?? null, country: row.profiles?.country ?? null
    }));
    const matchRows = (matchRes.data ?? []).filter(row => !excluded.has(row.user_one === id ? row.user_two : row.user_one));
    const otherIds = matchRows.map((row: any) => row.user_one === id ? row.user_two : row.user_one);
    let otherProfiles: any[] = [];
    if (otherIds.length) {
      const { data, error } = await supabase.from('profiles').select('id,display_name,city,country').in('id', otherIds);
      if (error) setNotice(`Could not load matched profiles: ${error.message}`);
      otherProfiles = data ?? [];
    }
    const profileMap = new Map(otherProfiles.map(profile => [profile.id, profile]));
    setIncoming(requests);
    setMatches(matchRows.map((row: any) => {
      const otherId = row.user_one === id ? row.user_two : row.user_one;
      const profile = profileMap.get(otherId);
      return { id: row.id, other_id: otherId, display_name: profile?.display_name ?? 'KithaLovers member', city: profile?.city ?? null, country: profile?.country ?? null, created_at: row.created_at };
    }));
    const [prefsResult, statsResult] = await Promise.all([
      supabase.from('match_conversation_settings').select('match_id,pinned,archived,muted').eq('user_id',id),
      supabase.rpc('get_my_conversation_stats')
    ]);
    if (prefsResult.error) setNotice(`Could not load conversation settings: ${prefsResult.error.message}`);
    else setConversationPrefs(Object.fromEntries((prefsResult.data ?? []).map(row=>[row.match_id,{pinned:row.pinned,archived:row.archived,muted:row.muted}])));
    if (statsResult.error) setNotice(`Could not load unread counts: ${statsResult.error.message}`);
    else setConversationStats(Object.fromEntries((statsResult.data ?? []).map((row:any)=>[row.match_id,{unread:Number(row.unread_count ?? 0),last_message_at:row.last_message_at}])));
    setLoading(false);
  }

  useEffect(() => { void refresh(); }, []);
  useEffect(() => {
    if (!supabase || !userId) return;
    const timer=window.setInterval(()=>{void refresh(userId);},15000);
    return ()=>window.clearInterval(timer);
  },[userId]);

  async function updateConversation(matchId:string, field:'pinned'|'archived'|'muted', value:boolean) {
    if (!supabase || !userId || busyId) return;
    setBusyId(matchId); setNotice('');
    const current = conversationPrefs[matchId];
    const next = {
      pinned: current?.pinned ?? false,
      archived: current?.archived ?? false,
      muted: current?.muted ?? false,
      [field]: value,
    };
    const {error}=await supabase.from('match_conversation_settings').upsert({match_id:matchId,user_id:userId,...next},{onConflict:'user_id,match_id'});
    setBusyId('');
    if(error){setNotice(`Could not save conversation preference: ${error.message}`);return;}
    setConversationPrefs(old=>({...old,[matchId]:next}));
  }
  const visibleMatches=matches.filter(m=>Boolean(conversationPrefs[m.id]?.archived)===(inboxTab==='archived') && m.display_name.toLowerCase().includes(conversationSearch.trim().toLowerCase())).sort((a,b)=>{
    const pin=Number(Boolean(conversationPrefs[b.id]?.pinned))-Number(Boolean(conversationPrefs[a.id]?.pinned));
    if(pin) return pin;
    return new Date(conversationStats[b.id]?.last_message_at || b.created_at).getTime()-new Date(conversationStats[a.id]?.last_message_at || a.created_at).getTime();
  });


  async function respond(requestId: string, accept: boolean) {
    if (!supabase) return;
    setBusyId(requestId); setNotice('');
    const { data: matchId, error } = await supabase.rpc('respond_to_connection_request', { p_request_id: requestId, p_accept: accept });
    setBusyId('');
    if (error) { setNotice(`Could not update request: ${error.message}. Apply supabase/stage2_discovery_matching.sql first.`); return; }
    setNotice(accept ? 'Connection accepted. You are now matched!' : 'Connection request declined.');
    if (accept && matchId) {
      const { error: emailError } = await supabase.functions.invoke('send-notification-email', { body: { event_type: 'match', record_id: matchId } });
      if (emailError) console.warn('Match email could not be queued:', emailError.message);
    }
    await refresh(userId);
  }

  return <div className="app-page"><HeaderComponent/><main className="discover-app wrap kl-member-pro">
    <div className="app-title"><div><div className="eyebrow">Your connections</div><h1>Requests & matches</h1><p>Manage incoming requests and your mutual connections.</p></div><Link to="/discover" className="text-link">Discover people →</Link></div>
    {loading ? <div className="notice">Loading your connections…</div> : <>
      <section className="connection-section"><h2>Incoming requests <span className="count-pill">{incoming.length}</span></h2>
        {focusedRequestId && !incoming.some(request => request.id === focusedRequestId) && <div className="notice notification-focus-notice" role="status">That request is no longer pending or is unavailable. You can review your current matches below.</div>}
        {incoming.length ? incoming.map(request => <article className={`connection-row ${focusedRequestId === request.id ? 'connection-row-focused' : ''}`} key={request.id} id={`request-${request.id}`}><div className="connection-avatar"><Users/></div><div className="connection-person"><strong>{request.display_name}</strong>{focusedRequestId === request.id && <span className="notification-focus-label">Opened from notification</span>}<span>{[request.city, request.country].filter(Boolean).join(', ') || 'Location not provided'}</span></div><div className="connection-actions"><button className="button button-small" disabled={busyId === request.id} onClick={() => void respond(request.id, true)}>{busyId === request.id ? 'Saving…' : 'Accept'}</button><button className="button button-small button-outline" disabled={busyId === request.id} onClick={() => void respond(request.id, false)}>Decline</button></div></article>) : <p className="empty-copy">No incoming requests yet. When someone wants to connect, you'll see them here.</p>}
      </section>
      <section className="connection-section"><h2>Conversations <span className="count-pill">{matches.length}</span></h2>
        <div className="stage31-toolbar"><label className="stage31-search"><Search size={17}/><input type="search" placeholder="Search conversations by member name" aria-label="Search conversations" value={conversationSearch} onChange={e=>setConversationSearch(e.target.value)}/></label><div className="stage31-tabs"><button type="button" className={inboxTab==='inbox'?'active':''} onClick={()=>setInboxTab('inbox')}>Inbox ({matches.filter(m=>!conversationPrefs[m.id]?.archived).length})</button><button type="button" className={inboxTab==='archived'?'active':''} onClick={()=>setInboxTab('archived')}>Archived ({matches.filter(m=>conversationPrefs[m.id]?.archived).length})</button></div></div>
        {visibleMatches.length ? visibleMatches.map(match=>{
          const prefs=conversationPrefs[match.id] || {pinned:false,archived:false,muted:false};
          const stats=conversationStats[match.id];
          return <article className="connection-row stage31-conversation" key={match.id}>
            <div className="connection-avatar"><Heart fill="currentColor"/></div><div className="connection-person"><strong>{match.display_name} {prefs.pinned && <Pin size={14} aria-label="Pinned"/>} {prefs.muted && <VolumeX size={14} aria-label="Muted"/>}</strong><span>{[match.city,match.country].filter(Boolean).join(', ') || 'Location not provided'} · {stats?.last_message_at ? `Last message ${new Date(stats.last_message_at).toLocaleString()}` : `Matched ${new Date(match.created_at).toLocaleDateString()}`}</span></div>
            <div className="connection-actions stage31-actions">
              {Boolean(stats?.unread) && <span className="stage31-unread" aria-label={`${stats?.unread ?? 0} unread messages`}>{stats?.unread}</span>}
              <Link className="button button-small" to={`/messages/${match.id}`}><MessageCircle size={15}/> Message</Link>
              <button type="button" className="button button-small button-outline" disabled={busyId===match.id} onClick={()=>void updateConversation(match.id,'pinned',!prefs.pinned)}><Pin size={14}/>{prefs.pinned?'Unpin':'Pin'}</button>
              <button type="button" className="button button-small button-outline" disabled={busyId===match.id} onClick={()=>void updateConversation(match.id,'archived',!prefs.archived)}>{prefs.archived?<ArchiveRestore size={14}/>:<Archive size={14}/>} {prefs.archived?'Unarchive':'Archive'}</button>
              <button type="button" className="button button-small button-outline" disabled={busyId===match.id} onClick={()=>void updateConversation(match.id,'muted',!prefs.muted)}>{prefs.muted?<Volume2 size={14}/>:<VolumeX size={14}/>} {prefs.muted?'Unmute':'Mute'}</button>
            </div>
          </article>;
        }) : <p className="empty-copy">{conversationSearch?'No conversations match your search.':inboxTab==='archived'?'No archived conversations.':'No conversations here yet. Check your matches or archived conversations.'}</p>}
      </section>
    </>}
    {notice && <div className="notice" role="status">{notice}</div>}
  </main></div>;
}


export function ProtectedConnections({ HeaderComponent }: { HeaderComponent: ComponentType }) {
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
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (alive) { setSignedIn(Boolean(session)); setChecking(false); }
    });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);
  if (checking) return <div className="auth-page"><main className="wrap"><p>Checking your session…</p></main></div>;
  if (!signedIn) { navigate('/login'); return null; }
  return <ConnectionsPage HeaderComponent={HeaderComponent} />;
}

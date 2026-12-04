import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Heart, Sparkles, Users, X, BadgeCheck, Bookmark, Eye, Ban } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { ageFromBirthDate, compatibilityFor, isRecentMember, type DiscoverProfile } from '../lib/profile-utils';
import PublicPhotoGallery, { type PublicGalleryPhoto } from '../components/PublicPhotoGallery';
import { PresenceIndicator } from '../presence/Presence';

export function DiscoverPage({ HeaderComponent }: { HeaderComponent: React.ComponentType }) {
  const navigate = useNavigate();
  const [profiles, setProfiles] = useState<DiscoverProfile[]>([]);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [intentFilter, setIntentFilter] = useState<'all' | 'friendship' | 'dating'>('all');
  const [cityFilter, setCityFilter] = useState('');
  const [interestFilter, setInterestFilter] = useState('');
  const [minAge, setMinAge] = useState('');
  const [maxAge, setMaxAge] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [myInterests, setMyInterests] = useState<string[]>([]);
  const [myProfile, setMyProfile] = useState<{intent:string;city:string;country:string}>({intent:'',city:'',country:''});
  const [sortMode, setSortMode] = useState<'smart'|'shared'|'new'>('smart');
  const [newOnly, setNewOnly] = useState(false);
  const [userId, setUserId] = useState('');
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const [publicGalleries, setPublicGalleries] = useState<Record<string, PublicGalleryPhoto[]>>({});

  useEffect(() => {
    let alive = true;
    async function load() {
      if (!supabase) { setNotice('Supabase is not configured. Add your environment variables and restart Vite.'); setLoading(false); return; }
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) { navigate('/login'); return; }
      if (alive) setUserId(user.id);

      const [profileResult, requestResult, blockResult, interestsResult, favoritesResult, myProfileResult] = await Promise.all([
        supabase.from('profiles').select('id,display_name,birth_date,bio,city,country,intent,photo_url,verified_at,created_at').eq('is_visible', true).eq('is_suspended', false).neq('id', user.id).limit(100),
        supabase.from('connection_requests').select('sender_id,recipient_id,status').or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`),
        supabase.from('blocks').select('blocker_id,blocked_id').or(`blocker_id.eq.${user.id},blocked_id.eq.${user.id}`),
        supabase.from('profile_interests').select('profile_id, interests(name)'),
        supabase.from('profile_favorites').select('profile_id').eq('user_id', user.id),
        supabase.from('profiles').select('intent,city,country').eq('id',user.id).maybeSingle()
      ]);
      if (!alive) return;
      const firstError = profileResult.error || requestResult.error || blockResult.error || interestsResult.error || favoritesResult.error || myProfileResult.error;
      if (firstError) {
        setNotice(`Could not load discovery data: ${firstError.message}. If this mentions profile_interests, apply the included Stage 2 SQL migration.`);
        setLoading(false);
        return;
      }
      const processed = new Set<string>();
      for (const req of requestResult.data ?? []) {
        processed.add(req.sender_id === user.id ? req.recipient_id : req.sender_id);
      }
      const blocked = new Set<string>();
      for (const row of blockResult.data ?? []) blocked.add(row.blocker_id === user.id ? row.blocked_id : row.blocker_id);
      const interestMap = new Map<string, string[]>();
      for (const row of (interestsResult.data ?? []) as unknown as { profile_id: string; interests: { name: string } | { name: string }[] | null }[]) {
        const entries = Array.isArray(row.interests) ? row.interests : row.interests ? [row.interests] : [];
        interestMap.set(row.profile_id, [...(interestMap.get(row.profile_id) ?? []), ...entries.map(item => item.name)]);
      }
      const visible = (profileResult.data ?? [])
        .filter(profile => !processed.has(profile.id) && !blocked.has(profile.id))
        .map(profile => ({ ...profile, interests: interestMap.get(profile.id) ?? [] })) as DiscoverProfile[];
      setFavoriteIds((favoritesResult.data ?? []).map(row => row.profile_id));
      setMyInterests(interestMap.get(user.id) ?? []);
      setMyProfile({intent:myProfileResult.data?.intent ?? '',city:myProfileResult.data?.city ?? '',country:myProfileResult.data?.country ?? ''});
      setProfiles(visible);
      // Query only profiles already eligible for discovery; RLS rechecks visibility and blocks.
      if (visible.length) {
        const { data: galleryRows, error: galleryError } = await supabase.from('profile_gallery_photos')
          .select('id,user_id,photo_url,sort_order').in('user_id', visible.map(p => p.id))
          .order('sort_order', { ascending: true });
        if (!alive) return;
        if (galleryError) setNotice(`Photo galleries are unavailable: ${galleryError.message}. Run Stage 35 SQL.`);
        else {
          const galleries: Record<string, PublicGalleryPhoto[]> = {};
          for (const photo of galleryRows ?? []) (galleries[photo.user_id] ??= []).push({id:photo.id,photo_url:photo.photo_url,sort_order:photo.sort_order});
          setPublicGalleries(galleries);
        }
      }
      setIndex(0);
      setLoading(false);
    }
    void load();
    return () => { alive = false; };
  }, [navigate]);

  const filtered = profiles.filter(profile => {
    const intentOkay = intentFilter === 'all' || profile.intent === 'both' || profile.intent === intentFilter;
    const cityOkay = !cityFilter.trim() || `${profile.city ?? ''} ${profile.country ?? ''}`.toLowerCase().includes(cityFilter.trim().toLowerCase());
    const age = ageFromBirthDate(profile.birth_date);
    const minOkay = !minAge || (age !== null && age >= Number(minAge));
    const maxOkay = !maxAge || (age !== null && age <= Number(maxAge));
    const interestOkay = !interestFilter.trim() || profile.interests.some(item => item.toLowerCase().includes(interestFilter.trim().toLowerCase()));
    const verifiedOkay = !verifiedOnly || Boolean(profile.verified_at);
    return intentOkay && cityOkay && minOkay && maxOkay && interestOkay && verifiedOkay && (!newOnly || isRecentMember(profile.created_at));
  }).sort((a, b) => {
    if (sortMode === 'new') return (Date.parse(b.created_at ?? '') || 0) - (Date.parse(a.created_at ?? '') || 0);
    if (sortMode === 'shared') {
      const count = (p: DiscoverProfile) => compatibilityFor(p,myInterests,myProfile.intent,myProfile.city,myProfile.country).shared.length;
      return count(b) - count(a);
    }
    const score = (p: DiscoverProfile) => compatibilityFor(p,myInterests,myProfile.intent,myProfile.city,myProfile.country).score;
    return score(b) - score(a);
  });
  const person = filtered[index];
  const compatibility = person ? compatibilityFor(person,myInterests,myProfile.intent,myProfile.city,myProfile.country) : null;
  const sharedInterests = compatibility?.shared ?? [];
  function clearDiscoveryFilters() {
    setIntentFilter('all'); setCityFilter(''); setInterestFilter(''); setMinAge(''); setMaxAge(''); setVerifiedOnly(false); setNewOnly(false); setSortMode('smart'); setIndex(0);
  }

  async function expressInterest() {
    if (!supabase || !person || !userId) return;
    setBusy(true); setNotice('');
    const { data: request, error } = await supabase.from('connection_requests').insert({ sender_id: userId, recipient_id: person.id, status: 'pending' }).select('id').single();
    setBusy(false);
    if (error) {
      setNotice(error.code === '23505' ? 'You have already sent a request to this person.' : `Could not send request: ${error.message}`);
      return;
    }
    setNotice(`Connection request sent to ${person.display_name}. If they accept, you'll become a match.`);
    if (request?.id) {
      const { error: emailError } = await supabase.functions.invoke('send-notification-email', { body: { event_type: 'connection_request', record_id: request.id } });
      if (emailError) console.warn('Connection-request email could not be queued:', emailError.message);
    }
    setProfiles(current => current.filter(profile => profile.id !== person.id));
    setIndex(0);
  }

  async function toggleFavorite(profileId: string) {
    if (!supabase || !userId || favoriteBusy) return;
    setFavoriteBusy(true); setNotice('');
    const isSaved = favoriteIds.includes(profileId);
    const result = isSaved
      ? await supabase.from('profile_favorites').delete().eq('user_id', userId).eq('profile_id', profileId)
      : await supabase.from('profile_favorites').insert({ user_id: userId, profile_id: profileId });
    setFavoriteBusy(false);
    if (result.error) { setNotice(`Could not ${isSaved ? 'remove' : 'save'} favorite: ${result.error.message}`); return; }
    setFavoriteIds(current => isSaved ? current.filter(id => id !== profileId) : [...current, profileId]);
    setNotice(isSaved ? 'Removed from favorites.' : 'Saved to My Favorites.');
  }

  function skipProfile() { if (filtered.length) setIndex(current => (current + 1) % filtered.length); }

  return <div className="app-page"><HeaderComponent/><main className="discover-app wrap kl-member-pro">
    <div className="app-title"><div><div className="eyebrow">Your next connection</div><h1>Discover people</h1><p>Real profiles from the KithaLovers community.</p></div><div className="stage23-title-actions"><Link to="/favorites" className="text-link"><Bookmark size={16}/> My favorites</Link><Link to="/connections" className="text-link">Requests & matches →</Link></div></div>
    <section className="discovery-filter-panel" aria-label="Discovery filters">
      <div className="discovery-filter-heading"><div><strong>Find your kind of people</strong><small>{filtered.length} {filtered.length === 1 ? 'profile' : 'profiles'} match your filters · {sortMode === 'smart' ? 'smart recommendations' : sortMode === 'new' ? 'newest first' : 'most shared interests'}</small></div><button type="button" className="filter-reset" onClick={clearDiscoveryFilters}>Reset filters</button></div>
      <div className="discovery-filters">
        <label>Connection type<select value={intentFilter} onChange={e => { setIntentFilter(e.target.value as typeof intentFilter); setIndex(0); }}><option value="all">All connections</option><option value="friendship">Friendship</option><option value="dating">Dating</option></select></label>
        <label>City or country<input value={cityFilter} onChange={e => { setCityFilter(e.target.value); setIndex(0); }} placeholder="e.g. Kigali, Rwanda"/></label>
        <label>Interest<input value={interestFilter} onChange={e => { setInterestFilter(e.target.value); setIndex(0); }} placeholder="e.g. music, travel"/></label>
        <label>Minimum age<input type="number" inputMode="numeric" min="18" max="120" value={minAge} onChange={e => { setMinAge(e.target.value); setIndex(0); }} placeholder="18"/></label>
        <label>Maximum age<input type="number" inputMode="numeric" min="18" max="120" value={maxAge} onChange={e => { setMaxAge(e.target.value); setIndex(0); }} placeholder="Any"/></label>
      </div>
      <div className="stage36-controls"><label>Sort recommendations<select value={sortMode} onChange={e => {setSortMode(e.target.value as typeof sortMode);setIndex(0);}}><option value="smart">Best compatibility</option><option value="shared">Most shared interests</option><option value="new">Newest members</option></select></label><label className="stage36-new-filter"><input type="checkbox" checked={newOnly} onChange={e => {setNewOnly(e.target.checked);setIndex(0);}}/> Joined in the last 14 days</label></div>
      <label className="verified-filter"><input type="checkbox" checked={verifiedOnly} onChange={e => { setVerifiedOnly(e.target.checked); setIndex(0); }}/> <BadgeCheck size={16}/> Show verified profiles only</label>
      {minAge && maxAge && Number(minAge) > Number(maxAge) && <p className="filter-validation" role="alert">Minimum age must not be greater than maximum age.</p>}
    </section>
    {loading ? <div className="notice">Loading profiles…</div> : person ? <>
      <article className="discover-profile">
        {person.photo_url || publicGalleries[person.id]?.length ? <PublicPhotoGallery key={person.id} photos={publicGalleries[person.id] ?? []} mainPhoto={person.photo_url} name={person.display_name} compact /> : <div className="profile-placeholder"><Users size={54}/><span>KithaLovers member</span></div>}
        <div className="discover-gradient"/>
        <div className="discover-profile-info">
          <PresenceIndicator memberId={person.id}/>{isRecentMember(person.created_at) && <span className="stage36-new-badge">New member</span>}<span className="online-pill">{person.intent === 'friendship' ? 'Looking for friendship' : person.intent === 'dating' ? 'Open to dating' : 'Friendship & dating'}</span>
          <h2>{person.display_name}{ageFromBirthDate(person.birth_date) !== null ? `, ${ageFromBirthDate(person.birth_date)}` : ''}{person.verified_at && <span className="verified-badge" title="Profile verification approved by KithaLovers"><BadgeCheck size={17}/> Verified</span>}</h2>
          {(person.city || person.country) && <p>⌖ {[person.city, person.country].filter(Boolean).join(', ')}</p>}
          {person.bio && <p className="person-bio">{person.bio}</p>}
          {compatibility && <div className="stage36-compatibility"><div className="stage36-compatibility-top"><strong>{compatibility.score}% profile compatibility</strong><small>Based on shared interests, goals and location</small></div><div className="stage36-progress" role="progressbar" aria-valuenow={compatibility.score} aria-valuemin={0} aria-valuemax={100} aria-label="Profile compatibility"><span style={{width:`${compatibility.score}%`}}/></div><details><summary>Why this recommendation?</summary>{compatibility.factors.length ? <ul>{compatibility.factors.map(factor=><li key={factor}>{factor}</li>)}</ul> : <p>Not enough shared profile information to identify compatibility factors yet.</p>}<small>This is a profile similarity estimate, not a prediction of relationship success.</small></details></div>}
          {sharedInterests.length > 0 && <div className="shared-interest-note"><Sparkles size={14}/> {sharedInterests.length} shared {sharedInterests.length === 1 ? 'interest' : 'interests'}: {sharedInterests.slice(0, 3).join(', ')}</div>}
          {person.interests.length > 0 && <div className="interest-row">{person.interests.map(interest => <span key={interest}>{interest}</span>)}</div>}
        </div>
      </article>
      <div className="stage24-view-link"><Link className="button button-small button-outline" to={`/members/${person.id}`}><Eye size={16}/> View full profile</Link></div>
      <div className="discover-controls">
        <button className="round-control pass" onClick={skipProfile} aria-label="Skip profile"><X/></button>
        <button className={`round-control favorite ${favoriteIds.includes(person.id) ? 'is-favorite' : ''}`} disabled={favoriteBusy} onClick={() => void toggleFavorite(person.id)} aria-label={favoriteIds.includes(person.id) ? 'Remove from favorites' : 'Save to favorites'} title={favoriteIds.includes(person.id) ? 'Remove from favorites' : 'Save to favorites'}><Bookmark fill={favoriteIds.includes(person.id) ? 'currentColor' : 'none'}/></button><button className="round-control like" disabled={busy} onClick={() => void expressInterest()} aria-label="Express interest"><Heart fill="currentColor"/></button>
        <button className="round-control next" onClick={skipProfile} aria-label="Next profile"><ArrowRight/></button>
      </div>
      <p className="demo-note">Connection requests are saved to your account. People you've already requested or blocked are hidden from discovery.</p>
    </> : <div className="empty-state"><div className="step-icon lilac"><Users/></div><h2>No profiles to show right now</h2><p>Try another filter, or come back when more people join KithaLovers.</p><button className="button" onClick={clearDiscoveryFilters}>Clear filters</button></div>}
    {notice && <div className="notice" role="status">{notice}</div>}
  </main></div>;
}

export function FavoritesPage({ HeaderComponent }: { HeaderComponent: React.ComponentType }) {
  const navigate = useNavigate();
  const [profiles, setProfiles] = useState<DiscoverProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState('');
  const [userId, setUserId] = useState('');
  useEffect(() => {
    let active = true;
    async function load() {
      if (!supabase) { setNotice('Supabase is not configured.'); setLoading(false); return; }
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (!user || authError) { navigate('/login'); return; }
      if (active) setUserId(user.id);
      const { data: favorites, error } = await supabase.from('profile_favorites').select('profile_id,created_at').eq('user_id', user.id).order('created_at', { ascending: false });
      if (!active) return;
      if (error) { setNotice(`Could not load favorites: ${error.message}. Run the Stage 23 SQL migration.`); setLoading(false); return; }
      const ids = (favorites ?? []).map(row => row.profile_id);
      if (!ids.length) { setProfiles([]); setLoading(false); return; }
      const [profileRes, blocksRes, interestsRes] = await Promise.all([
        supabase.from('profiles').select('id,display_name,birth_date,bio,city,country,intent,photo_url,verified_at').in('id', ids).eq('is_visible', true).eq('is_suspended', false),
        supabase.from('blocks').select('blocker_id,blocked_id').or(`blocker_id.eq.${user.id},blocked_id.eq.${user.id}`),
        supabase.from('profile_interests').select('profile_id,interests(name)').in('profile_id', ids)
      ]);
      if (!active) return;
      const firstError = profileRes.error || blocksRes.error || interestsRes.error;
      if (firstError) { setNotice(`Could not load saved profiles: ${firstError.message}`); setLoading(false); return; }
      const blocked = new Set((blocksRes.data ?? []).map(row => row.blocker_id === user.id ? row.blocked_id : row.blocker_id));
      const interestMap = new Map<string, string[]>();
      for (const row of (interestsRes.data ?? []) as unknown as { profile_id: string; interests: { name: string } | { name: string }[] | null }[]) {
        const entries = Array.isArray(row.interests) ? row.interests : row.interests ? [row.interests] : [];
        interestMap.set(row.profile_id, [...(interestMap.get(row.profile_id) ?? []), ...entries.map(item => item.name)]);
      }
      const order = new Map(ids.map((id, i) => [id, i]));
      setProfiles((profileRes.data ?? []).filter(profile => !blocked.has(profile.id) && profile.id !== user.id).map(profile => ({ ...profile, interests: interestMap.get(profile.id) ?? [] }) as DiscoverProfile).sort((a,b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)));
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, [navigate]);

  async function removeFavorite(profileId: string) {
    if (!supabase || !userId) return;
    setBusyId(profileId); setNotice('');
    const { error } = await supabase.from('profile_favorites').delete().eq('user_id', userId).eq('profile_id', profileId);
    setBusyId('');
    if (error) { setNotice(`Could not remove favorite: ${error.message}`); return; }
    setProfiles(current => current.filter(profile => profile.id !== profileId));
    setNotice('Profile removed from favorites.');
  }

  async function connect(profileId: string, name: string) {
    if (!supabase || !userId) return;
    setBusyId(profileId); setNotice('');
    const { data, error } = await supabase.from('connection_requests').insert({ sender_id: userId, recipient_id: profileId, status: 'pending' }).select('id').single();
    setBusyId('');
    if (error) { setNotice(error.code === '23505' ? 'You have already sent a connection request.' : `Could not send request: ${error.message}`); return; }
    setNotice(`Connection request sent to ${name}.`);
    if (data?.id) {
      const { error: emailError } = await supabase.functions.invoke('send-notification-email', { body: { event_type: 'connection_request', record_id: data.id } });
      if (emailError) console.warn('Connection-request email could not be queued:', emailError.message);
    }
  }

  return <div className="app-page"><HeaderComponent/><main className="wrap favorites-page kl-member-pro">
    <div className="app-title"><div><div className="eyebrow"><Bookmark size={15}/> Saved connections</div><h1>My Favorites</h1><p>Profiles you've bookmarked for later. Only you can see your favorites.</p></div><Link to="/discover" className="text-link">Discover people →</Link></div>
    {loading ? <div className="notice">Loading saved profiles…</div> : profiles.length === 0 ? <div className="empty-state"><div className="step-icon lilac"><Bookmark/></div><h2>No saved profiles to show</h2><p>Save a profile while discovering people to find it here. Profiles that are hidden, suspended, or blocked won't appear.</p><Link to="/discover" className="button">Explore profiles <ArrowRight size={16}/></Link></div> : <div className="favorites-grid">{profiles.map(profile => <article className="favorite-card" key={profile.id}>
      <div className="favorite-photo">{profile.photo_url ? <img loading="lazy" decoding="async" src={profile.photo_url} alt={`${profile.display_name}'s profile`}/> : <div className="profile-placeholder"><Users size={35}/></div>}</div>
      <div className="favorite-body"><h2>{profile.display_name}{ageFromBirthDate(profile.birth_date) !== null ? `, ${ageFromBirthDate(profile.birth_date)}` : ''}</h2>{profile.verified_at && <span className="verified-badge"><BadgeCheck size={15}/> Verified</span>}
      <p>{[profile.city, profile.country].filter(Boolean).join(', ') || 'Location not provided'}</p>
      <p className="favorite-bio">{profile.bio || 'No bio added yet.'}</p><div className="interest-row">{profile.interests.slice(0,4).map(item => <span key={item}>{item}</span>)}</div>
      <div className="favorite-actions"><Link className="button button-small button-outline" to={`/members/${profile.id}`}><Eye size={15}/> View profile</Link><button className="button button-small" disabled={busyId === profile.id} onClick={() => void connect(profile.id, profile.display_name)}><Heart size={15}/> Connect</button><button className="button button-small button-outline" disabled={busyId === profile.id} onClick={() => void removeFavorite(profile.id)}><Bookmark size={15}/> Remove</button></div></div>
    </article>)}</div>}
    {notice && <div className="notice" role="status">{notice}</div>}
  </main></div>;
}

export function ProtectedDiscover({ HeaderComponent }: { HeaderComponent: React.ComponentType }) {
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
  return <DiscoverPage HeaderComponent={HeaderComponent}/>;
}

export function ProtectedFavorites({ HeaderComponent }: { HeaderComponent: React.ComponentType }) {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    if (!supabase) { setChecking(false); return; }
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => { if (alive) { setSignedIn(Boolean(data.session)); setChecking(false); } });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => { if (alive) { setSignedIn(Boolean(session)); setChecking(false); } });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);
  useEffect(() => { if (!checking && !signedIn) navigate('/login', { replace: true }); }, [checking, signedIn, navigate]);
  if (checking || !signedIn) return <div className="app-page"><HeaderComponent/><main className="wrap"><p>Checking your session…</p></main></div>;
  return <FavoritesPage HeaderComponent={HeaderComponent}/>;
}

export function MemberProfilePage({ HeaderComponent }: { HeaderComponent: React.ComponentType }) {
  const { memberId } = useParams();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<DiscoverProfile | null>(null);
  const [memberPhotos, setMemberPhotos] = useState<PublicGalleryPhoto[]>([]);
  const [memberInterests, setMemberInterests] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let alive = true;
    async function load() {
      if (!supabase || !memberId) { setNotice('Member not found.'); setLoading(false); return; }
      const { data: { user } } = await supabase.auth.getUser();
      if (!alive) return;
      if (!user) { navigate('/login'); return; }
      if (user.id === memberId) { navigate('/profile-setup'); return; }
      const [res, blocks] = await Promise.all([
        supabase.from('profiles').select('id,display_name,birth_date,bio,city,country,intent,photo_url,verified_at').eq('id', memberId).eq('is_visible', true).eq('is_suspended', false).maybeSingle(),
        supabase.from('blocks').select('blocker_id,blocked_id').or(`blocker_id.eq.${user.id},blocked_id.eq.${user.id}`)
      ]);
      if (!alive) return;
      if (res.error || blocks.error) { setNotice(res.error?.message || blocks.error?.message || 'Could not load profile.'); setLoading(false); return; }
      if (!res.data || (blocks.data ?? []).some(b => (b.blocker_id === user.id && b.blocked_id === memberId) || (b.blocker_id === memberId && b.blocked_id === user.id))) { setNotice('This profile is unavailable.'); setLoading(false); return; }
      setProfile({ ...res.data, interests: [] } as DiscoverProfile);
      const [galleryResult, interestResult] = await Promise.all([
        supabase.from('profile_gallery_photos').select('id,photo_url,sort_order').eq('user_id', memberId).order('sort_order', {ascending: true}),
        supabase.from('profile_interests').select('interests(name)').eq('profile_id', memberId)
      ]);
      if (!alive) return;
      if (galleryResult.error) setNotice(`Gallery unavailable: ${galleryResult.error.message}. Run Stage 35 SQL.`);
      else setMemberPhotos(galleryResult.data ?? []);
      if (!interestResult.error) {
        const names: string[] = [];
        for (const row of (interestResult.data ?? []) as unknown as {interests: {name:string} | {name:string}[] | null}[]) {
          const entries = Array.isArray(row.interests) ? row.interests : row.interests ? [row.interests] : [];
          names.push(...entries.map(item => item.name));
        }
        setMemberInterests(names);
      }
      setLoading(false);
      // The database function checks privacy, visibility, blocks, and rate limits.
      const visit = await supabase.rpc('record_profile_visit', { target_profile_id: memberId });
      if (visit.error && alive) setNotice(`Visit tracking is unavailable: ${visit.error.message}. Run the Stage 24 SQL migration.`);
    }
    void load();
    return () => { alive = false; };
  }, [memberId, navigate]);
  async function blockViewedMember() {
    if (!supabase || !memberId || !window.confirm('Block this member? They will no longer be able to interact with you.')) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || user.id === memberId) return;
    const { error } = await supabase.from('blocks').upsert({ blocker_id: user.id, blocked_id: memberId }, { onConflict: 'blocker_id,blocked_id' });
    if (error) { setNotice(`Unable to block: ${error.message}`); return; }
    setProfile(null); setNotice('Member blocked. You can manage blocked accounts under Blocked users.');
  }
  return <div className="app-page"><HeaderComponent/><main className="wrap stage24-page"><div className="app-title"><div><div className="eyebrow">Member profile</div><h1>Get to know each other</h1><p>Profiles are visible only when members choose to be discoverable.</p></div><Link to="/discover" className="text-link">Back to discovery →</Link></div>
    {loading ? <div className="notice">Loading profile…</div> : profile ? <article className="stage24-member"><div className="stage24-member-photo">{profile.photo_url || memberPhotos.length ? <PublicPhotoGallery photos={memberPhotos} mainPhoto={profile.photo_url} name={profile.display_name}/> : <Users size={55}/>}</div><div><h2>{profile.display_name}{ageFromBirthDate(profile.birth_date) !== null ? `, ${ageFromBirthDate(profile.birth_date)}` : ''}</h2>{profile.verified_at && <span className="verified-badge"><BadgeCheck size={15}/> Verified</span>}<PresenceIndicator memberId={profile.id}/><p>{[profile.city, profile.country].filter(Boolean).join(', ') || 'Location not provided'}</p><p>{profile.bio || 'No bio added yet.'}</p><p><strong>Looking for:</strong> {profile.intent === 'both' ? 'Friendship & dating' : profile.intent === 'friendship' ? 'Friendship' : 'Dating'}</p>{memberInterests.length > 0 && <div className="interest-row">{memberInterests.map(interest => <span key={interest}>{interest}</span>)}</div>}<Link to="/discover" className="button button-small">Discover more profiles</Link> <button className="button button-small button-outline danger-outline" onClick={() => void blockViewedMember()}><Ban size={15}/> Block member</button></div></article> : <div className="empty-state">Profile unavailable.</div>}
    {notice && <div className="notice" role="status">{notice}</div>}
  </main></div>;
}

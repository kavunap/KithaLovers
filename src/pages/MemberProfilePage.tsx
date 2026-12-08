import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Users, BadgeCheck, Ban } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { ageFromBirthDate, type DiscoverProfile } from '../lib/profile-utils';
import PublicPhotoGallery, { type PublicGalleryPhoto } from '../components/PublicPhotoGallery';
import { PresenceIndicator } from '../presence/Presence';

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

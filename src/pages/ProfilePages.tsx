import React, { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Users, ImagePlus, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { ageFromBirthDate } from '../lib/profile-utils';

export function ProfileSetupPage({ HeaderComponent }: { HeaderComponent: React.ComponentType }) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [userId, setUserId] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [bio, setBio] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('Rwanda');
  const [intent, setIntent] = useState<'friendship' | 'dating' | 'both'>('both');
  const [interests, setInterests] = useState<string[]>([]);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [gallery, setGallery] = useState<{id:string;url:string;storage_path:string|null;sort_order:number}[]>([]);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number|null>(null);
  const [draggedPhotoId, setDraggedPhotoId] = useState<string|null>(null);
  const [photoNotice, setPhotoNotice] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<'basics' | 'story' | 'interests'>('basics');
  const interestOptions = ['Music', 'Travel', 'Food', 'Books', 'Hiking', 'Movies', 'Photography', 'Fitness', 'Art', 'Technology', 'Gaming', 'Coffee', 'Volunteering', 'Nature', 'Dancing'];
  const today = new Date();
  const age = birthDate ? ageFromBirthDate(birthDate) : null;
  const completionItems = [
    { label: 'Display name', done: Boolean(displayName.trim()) },
    { label: 'Adult age eligibility (18+)', done: age !== null && age >= 18 },
    { label: 'Profile photo', done: Boolean(photoUrl) },
    { label: 'About me', done: Boolean(bio.trim()) },
    { label: 'Location', done: Boolean(city.trim() && country.trim()) },
    { label: 'At least one interest', done: interests.length > 0 },
    { label: 'Connection preference', done: Boolean(intent) },
  ];
  const completionPercent = Math.round(completionItems.filter(item => item.done).length / completionItems.length * 100);

  useEffect(() => {
    let alive = true;
    async function loadProfile() {
      if (!supabase) { setNotice('Supabase is not configured. Add your project URL and publishable key to .env.local, then restart Vite.'); setLoading(false); return; }
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (!alive) return;
      if (userError || !user) { navigate('/login'); return; }
      setUserId(user.id);
      const { data, error } = await supabase.from('profiles').select('display_name,birth_date,bio,city,country,intent,photo_url').eq('id', user.id).maybeSingle();
      if (!alive) return;
      if (error) setNotice(`Could not load your profile: ${error.message}`);
      if (data) {
        setDisplayName(data.display_name ?? ''); setBirthDate(data.birth_date ?? ''); setBio(data.bio ?? '');
        setCity(data.city ?? ''); setCountry(data.country ?? 'Rwanda'); setIntent(data.intent ?? 'both'); setPhotoUrl(data.photo_url ?? null);
        const { data: interestRows } = await supabase.from('profile_interests').select('interests(name)').eq('profile_id', user.id);
        if (interestRows) {
          const names = (interestRows as unknown as { interests: { name: string } | { name: string }[] | null }[]).flatMap(row => { const entry = row.interests; return Array.isArray(entry) ? entry.map(item => item.name) : entry ? [entry.name] : []; });
          setInterests(names);
        }
      }
      const {data: galleryRows, error: galleryError} = await supabase.from('profile_gallery_photos').select('id,photo_url,storage_path,sort_order').eq('user_id',user.id).order('sort_order',{ascending:true});
      if (!alive) return;
      if (galleryError) setPhotoNotice(`Gallery could not load: ${galleryError.message}. Run the Stage 34 SQL migration.`);
      else setGallery((galleryRows??[]).map((r:{id:string;photo_url:string;storage_path:string|null;sort_order:number})=>({id:r.id,url:r.photo_url,storage_path:r.storage_path,sort_order:r.sort_order})));
      setLoading(false);
    }
    void loadProfile();
    return () => { alive = false; };
  }, [navigate]);

  async function uploadPhoto(file?: File) {
    setPhotoNotice('');
    if (!file) return;
    if (!supabase || !userId) { setPhotoNotice('Please sign in again before uploading a photo.'); return; }
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) { setPhotoNotice('Choose a JPG, PNG, or WebP image.'); return; }
    if (file.size > 5 * 1024 * 1024) { setPhotoNotice('The photo must be 5 MB or smaller.'); return; }
    const extension = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/png' ? 'png' : 'webp';
    const path = `${userId}/${crypto.randomUUID()}.${extension}`;
    setPhotoBusy(true);
    try {
      const { error: uploadError } = await supabase.storage.from('profile-photos').upload(path, file, { contentType: file.type, cacheControl: '3600', upsert: false });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from('profile-photos').getPublicUrl(path);
      setPhotoUrl(data.publicUrl);
      setPhotoNotice('Photo uploaded. Save your profile to publish the change.');
    } catch (error) {
      setPhotoNotice(error instanceof Error ? error.message : 'Photo upload failed. Check that the Stage 4 SQL migration was applied.');
    } finally { setPhotoBusy(false); }
  }

  async function addGalleryPhoto(file?:File) {
    if (!file || !supabase || !userId) return;
    setPhotoNotice('');
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) {setPhotoNotice('Choose JPG, PNG, or WebP.');return;}
    if (file.size>5*1024*1024) {setPhotoNotice('Each photo must be 5 MB or smaller.');return;}
    if (gallery.length>=8) {setPhotoNotice('You can add up to 8 gallery photos.');return;}
    setGalleryLoading(true);
    const ext=file.type==='image/jpeg'?'jpg':file.type==='image/png'?'png':'webp';
    const path=`${userId}/gallery/${crypto.randomUUID()}.${ext}`;
    try {
      const {error:uploadError}=await supabase.storage.from('profile-photos').upload(path,file,{contentType:file.type,upsert:false});
      if(uploadError)throw uploadError;
      const url=supabase.storage.from('profile-photos').getPublicUrl(path).data.publicUrl;
      const {data,error}=await supabase.from('profile_gallery_photos').insert({user_id:userId,photo_url:url,storage_path:path,sort_order:gallery.length}).select('id,photo_url,storage_path,sort_order').single();
      if(error){await supabase.storage.from('profile-photos').remove([path]);throw error;}
      const next=[...gallery,{id:data.id,url:data.photo_url,storage_path:data.storage_path,sort_order:data.sort_order}];
      setGallery(next);
      if(!photoUrl){const {error:profileError}=await supabase.from('profiles').update({photo_url:url}).eq('id',userId);if(profileError)throw profileError;setPhotoUrl(url);}
      setPhotoNotice('Photo added to your gallery.');
    }catch(e){setPhotoNotice(`Could not add photo: ${e instanceof Error?e.message:String(e)}`);}finally{setGalleryLoading(false);}
  }
  async function setGalleryPrimary(item:{id:string;url:string}) {
    if(!supabase||!userId)return;
    setGalleryLoading(true);setPhotoNotice('');
    const {error}=await supabase.from('profiles').update({photo_url:item.url}).eq('id',userId);
    if(error)setPhotoNotice(`Could not set main photo: ${error.message}`);
    else {setPhotoUrl(item.url);setPhotoNotice('Main photo updated and published.');}
    setGalleryLoading(false);
  }
  async function reorderGallery(sourceId:string,targetId:string) {
    if(!supabase||sourceId===targetId)return;
    const previous=[...gallery];const next=[...gallery];const from=next.findIndex(p=>p.id===sourceId);const to=next.findIndex(p=>p.id===targetId);
    if(from<0||to<0)return;
    next.splice(to,0,...next.splice(from,1));setGallery(next);setGalleryLoading(true);setPhotoNotice('');
    try {
      for(let i=0;i<next.length;i++){
        const {error}=await supabase.from('profile_gallery_photos').update({sort_order:i}).eq('id',next[i].id).eq('user_id',userId);
        if(error)throw error;
      }
    }catch(e){setGallery(previous);setPhotoNotice(`Could not reorder photos: ${e instanceof Error?e.message:String(e)}`);}finally{setGalleryLoading(false);}
  }
  async function deleteGalleryPhoto(item:{id:string;url:string;storage_path:string|null}) {
    if(!supabase||!userId||!window.confirm('Remove this gallery photo?'))return;
    setGalleryLoading(true);setPhotoNotice('');
    try {
      const {error}=await supabase.from('profile_gallery_photos').delete().eq('id',item.id).eq('user_id',userId);
      if(error)throw error;
      const next=gallery.filter(p=>p.id!==item.id);setGallery(next);
      if(photoUrl===item.url){const replacement=next[0]?.url??null;const {error:profileError}=await supabase.from('profiles').update({photo_url:replacement}).eq('id',userId);if(profileError)throw profileError;setPhotoUrl(replacement);}
      if(item.storage_path){const {error:storageError}=await supabase.storage.from('profile-photos').remove([item.storage_path]);if(storageError)setPhotoNotice(`Photo removed from gallery, but storage cleanup failed: ${storageError.message}`);}
      setPhotoNotice(current=>current||'Photo removed from your gallery.');
    }catch(e){setPhotoNotice(`Could not remove photo: ${e instanceof Error?e.message:String(e)}`);}finally{setGalleryLoading(false);}
  }

  function removePhoto() {
    setPhotoUrl(null);
    setPhotoNotice('Photo removed from your profile draft. Save your profile to confirm.');
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault(); setNotice('');
    if (!supabase || !userId) { setNotice('Please sign in again before saving your profile.'); return; }
    if (!birthDate) { setNotice('Please enter your date of birth to confirm that you are eligible to use KithaLovers.'); return; }
    const parsedBirthDate = new Date(`${birthDate}T00:00:00`);
    if (Number.isNaN(parsedBirthDate.getTime()) || birthDate > today.toISOString().slice(0, 10)) { setNotice('Please enter a valid date of birth.'); return; }
    if (age === null || age < 18) { setNotice('KithaLovers is for adults aged 18 and over. You must be at least 18 to create a profile.'); return; }
    setSaving(true);
    try {
      const { error } = await supabase.from('profiles').upsert({
        id: userId, display_name: displayName.trim(), birth_date: birthDate || null,
        bio: bio.trim(), city: city.trim(), country: country.trim(), intent, photo_url: photoUrl,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' });
      if (error) throw error;
      const { error: clearInterestsError } = await supabase.from('profile_interests').delete().eq('profile_id', userId);
      if (clearInterestsError) throw clearInterestsError;
      if (interests.length) {
        const { data: interestRows, error: interestLookupError } = await supabase.from('interests').select('id,name').in('name', interests);
        if (interestLookupError) throw interestLookupError;
        const rows = (interestRows ?? []).map((item: { id: number; name: string }) => ({ profile_id: userId, interest_id: item.id }));
        if (rows.length) {
          const { error: interestSaveError } = await supabase.from('profile_interests').insert(rows);
          if (interestSaveError) throw interestSaveError;
        }
      }
      setNotice('✓ Profile saved successfully! Your changes are now published.');
    } catch (error: unknown) {
      console.error('Profile save failed:', error);
      const details = error && typeof error === 'object' ? error as { message?: string; code?: string; details?: string; hint?: string } : null;
      const message = details?.message || (error instanceof Error ? error.message : String(error));
      setNotice(`Could not save your profile: ${message}${details?.code ? ` (code: ${details.code})` : ''}${details?.details ? ` — ${details.details}` : ''}${details?.hint ? ` — ${details.hint}` : ''}`);
    }
    finally { setSaving(false); }
  }

  const previewAge = age !== null && age >= 18 ? `, ${age}` : '';
  const missingItems = completionItems.filter(item => !item.done);
  return <div className="app-page stage33-page"><HeaderComponent/><main className="wrap stage33-shell kl-member-pro">
    <div className="stage33-heading"><div><div className="eyebrow">Your space · Your story</div><h1>Make your profile <span>shine.</span></h1><p>Share what makes you unique. Preview your public-facing details before saving.</p></div><div className="stage33-heading-actions"><button type="button" className="button button-outline" onClick={() => setPreviewOpen(true)}>Preview profile</button><Link to="/discover" className="text-link">Explore members →</Link></div></div>
    <div className="stage33-grid"><aside className="stage33-side">
      <div className="stage33-mini-card"><div className="stage33-mini-photo">{photoUrl ? <img loading="lazy" decoding="async" src={photoUrl} alt="Your profile photo"/> : <Users size={46}/>}</div><h2>{displayName.trim() || 'Your name'}{previewAge}</h2><p>{[city,country].filter(Boolean).join(', ') || 'Your location'}</p><span className="stage33-intent">{intent === 'both' ? 'Friendship & dating' : intent === 'friendship' ? 'Friendship' : 'Dating'}</span></div>
      <section className="stage33-completion"><div className="profile-completion-top"><strong>Profile strength</strong><b>{completionPercent}%</b></div><div className="profile-progress-track"><span style={{width:`${completionPercent}%`}}/></div><p>{missingItems.length ? `${missingItems.length} more ${missingItems.length===1?'step':'steps'} to complete your profile` : 'All profile essentials are complete!'}</p>{missingItems.length>0 && <ul>{missingItems.map(item=><li key={item.label}>○ {item.label}</li>)}</ul>}</section>
      <div className="stage33-tip"><ShieldCheck size={19}/><span>Your date of birth is used for age eligibility. Only your calculated age appears in this preview.</span></div>
    </aside>
    <form className="stage33-editor" onSubmit={saveProfile}><div className="stage33-editor-top"><div><h2>Edit your profile</h2><p>Keep it genuine and welcoming.</p></div><button type="button" className="button button-small button-outline" onClick={()=>setPreviewOpen(true)}>View preview</button></div>
    <div className="stage33-tabs" role="tablist" aria-label="Profile sections">{([{id:'basics',label:'Basics'},{id:'story',label:'Your story'},{id:'interests',label:'Interests'}] as const).map(tab=><button type="button" role="tab" aria-selected={activeSection===tab.id} key={tab.id} className={activeSection===tab.id?'stage33-tab active':'stage33-tab'} onClick={()=>setActiveSection(tab.id)}>{tab.label}</button>)}</div>
    {loading ? <p>Loading your profile…</p> : <>
    <section className={activeSection==='basics'?'stage33-section':'stage33-section stage33-hidden'}><h3>Profile essentials</h3><p className="stage33-hint">These details help others recognize you and find a connection.</p>
    <div className="profile-photo-editor"><div className="profile-photo-preview">{photoUrl ? <img loading="lazy" decoding="async" src={photoUrl} alt="Your profile preview"/> : <div className="profile-photo-empty"><ImagePlus size={30}/><span>Add a photo</span></div>}</div><div className="profile-photo-controls"><strong>Your main photo</strong><p>Use a clear picture of yourself.</p><label className="button button-small photo-upload-button"><ImagePlus size={15}/>{photoBusy?'Uploading…':photoUrl?'Change photo':'Upload photo'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={photoBusy} onChange={e=>{void uploadPhoto(e.target.files?.[0]);e.currentTarget.value='';}}/></label>{photoUrl && <button type="button" className="button button-small button-outline photo-remove-button" onClick={removePhoto}><Trash2 size={14}/> Remove</button>}<small>JPG, PNG, WebP · maximum 5 MB</small>{photoNotice && <span className="photo-message" role="status">{photoNotice}</span>}</div></div>
    <section className="stage34-gallery"><div className="stage34-gallery-heading"><div><h3>My photo gallery</h3><p>Up to 8 photos. Drag to reorder, or use the arrow buttons. Select a main photo for Discover.</p></div><span>{gallery.length}/8</span></div>
    <div className="stage34-gallery-grid">{gallery.map((item,index)=><div className="stage34-gallery-tile" key={item.id} draggable={!galleryLoading} onDragStart={()=>setDraggedPhotoId(item.id)} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(draggedPhotoId)void reorderGallery(draggedPhotoId,item.id);setDraggedPhotoId(null);}} onDragEnd={()=>setDraggedPhotoId(null)}><button type="button" className="stage34-photo-open" onClick={()=>setLightboxIndex(index)} aria-label={`View gallery photo ${index+1}`}><img loading="lazy" decoding="async" src={item.url} alt={`Gallery photo ${index+1}`}/></button>{photoUrl===item.url&&<span className="stage34-primary-label">Main photo</span>}<div className="stage34-photo-actions"><button type="button" disabled={galleryLoading||index===0} onClick={()=>void reorderGallery(item.id,gallery[index-1].id)} aria-label="Move photo left">←</button><button type="button" disabled={galleryLoading||index===gallery.length-1} onClick={()=>void reorderGallery(item.id,gallery[index+1].id)} aria-label="Move photo right">→</button><button type="button" disabled={galleryLoading||photoUrl===item.url} onClick={()=>void setGalleryPrimary(item)} title="Set as main photo">★</button><button type="button" disabled={galleryLoading} onClick={()=>void deleteGalleryPhoto(item)} aria-label="Delete photo">×</button></div></div>)}{gallery.length<8&&<label className="stage34-gallery-add"><ImagePlus size={24}/><strong>{galleryLoading?'Working…':'Add photo'}</strong><small>JPG, PNG, WebP · max 5 MB</small><input type="file" accept="image/jpeg,image/png,image/webp" disabled={galleryLoading} onChange={e=>{void addGalleryPhoto(e.target.files?.[0]);e.currentTarget.value='';}}/></label>}</div><p className="stage34-gallery-tip">Your existing main photo remains available. Gallery changes save immediately; other profile details still use Save profile.</p></section>
    <div className="stage33-fields"><label>Display name<input required maxLength={80} value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="How should people call you?" autoComplete="nickname"/></label><label>Date of birth (18+)<input type="date" required value={birthDate} onChange={e=>setBirthDate(e.target.value)} max={new Date().toISOString().slice(0,10)}/></label><label>City<input maxLength={100} value={city} onChange={e=>setCity(e.target.value)} placeholder="e.g. Kigali"/></label><label>Country<input maxLength={100} value={country} onChange={e=>setCountry(e.target.value)} placeholder="Country"/></label></div></section>
    <section className={activeSection==='story'?'stage33-section':'stage33-section stage33-hidden'}><h3>Tell your story</h3><p className="stage33-hint">A few authentic words can make a great first impression.</p><label>I'm looking for<select value={intent} onChange={e=>setIntent(e.target.value as 'friendship'|'dating'|'both')}><option value="friendship">Friendship</option><option value="dating">Dating</option><option value="both">Friendship and dating</option></select></label><label>About me<textarea maxLength={600} value={bio} onChange={e=>setBio(e.target.value)} placeholder="What makes you, you?" rows={6}/><small>{bio.length}/600 characters</small></label></section>
    <section className={activeSection==='interests'?'stage33-section':'stage33-section stage33-hidden'}><h3>Things you love</h3><p className="stage33-hint">Pick your interests so others can find common ground. {interests.length} selected.</p><fieldset className="interest-picker"><legend>Choose any that fit you</legend><div className="interest-options">{interestOptions.map(item=><label className="interest-option" key={item}><input type="checkbox" checked={interests.includes(item)} onChange={e=>setInterests(current=>e.target.checked?[...current,item]:current.filter(value=>value!==item))}/>{item}</label>)}</div></fieldset></section>
    <div className="stage33-editor-footer"><span>Changes are published when you save.</span><button type="submit" className="button" disabled={saving||photoBusy}>{saving?'Saving…':'Save profile'} <ArrowRight size={17}/></button></div></>}
    {notice && <div className="notice" role="status">{notice}</div>}</form></div>
    {lightboxIndex!==null && gallery[lightboxIndex] && <div className="stage34-lightbox" role="dialog" aria-modal="true" aria-label="Photo gallery viewer" onClick={()=>setLightboxIndex(null)}><button type="button" className="stage34-close" onClick={()=>setLightboxIndex(null)}>Close ×</button><button type="button" disabled={lightboxIndex===0} onClick={e=>{e.stopPropagation();setLightboxIndex(Math.max(0,lightboxIndex-1));}}>‹</button><img loading="lazy" decoding="async" src={gallery[lightboxIndex].url} alt={`Gallery photo ${lightboxIndex+1}`} onClick={e=>e.stopPropagation()}/><button type="button" disabled={lightboxIndex===gallery.length-1} onClick={e=>{e.stopPropagation();setLightboxIndex(Math.min(gallery.length-1,lightboxIndex+1));}}>›</button><span>{lightboxIndex+1} / {gallery.length}</span></div>}
    {previewOpen && <div className="stage33-overlay" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setPreviewOpen(false);}}><section className="stage33-preview" role="dialog" aria-modal="true" aria-label="Your profile preview"><div className="stage33-preview-header"><strong>How others see you</strong><button type="button" onClick={()=>setPreviewOpen(false)} aria-label="Close preview">✕</button></div><div className="stage33-preview-photo">{photoUrl?<img loading="lazy" decoding="async" src={photoUrl} alt="Your profile"/>:<Users size={64}/>}</div><div className="stage33-preview-body"><h2>{displayName.trim()||'Your name'}{previewAge}</h2><p>⌖ {[city,country].filter(Boolean).join(', ')||'Location not provided'}</p><span className="stage33-intent">{intent==='both'?'Friendship & dating':intent==='friendship'?'Friendship':'Dating'}</span><h3>About me</h3><p>{bio.trim()||'Add a short introduction to help others get to know you.'}</p><h3>Photos</h3><div className="stage34-preview-thumbs">{gallery.map((item,index)=><button type="button" key={item.id} onClick={()=>{setPreviewOpen(false);setLightboxIndex(index);}}><img loading="lazy" decoding="async" src={item.url} alt={`Photo ${index+1}`}/></button>)}</div><h3>My interests</h3><div className="stage33-preview-tags">{interests.length?interests.map(item=><span key={item}>{item}</span>):<span>No interests added yet</span>}</div></div><div className="stage33-preview-footer"><small>Preview only · Not published until saved</small><button type="button" className="button button-small" onClick={()=>setPreviewOpen(false)}>Continue editing</button></div></section></div>}
  </main></div>;

}

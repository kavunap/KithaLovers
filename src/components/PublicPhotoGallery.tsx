import { useEffect, useState } from 'react';

export type PublicGalleryPhoto = { id: string; photo_url: string; sort_order: number };

export default function PublicPhotoGallery({ photos, mainPhoto, name, compact = false }: { photos: PublicGalleryPhoto[]; mainPhoto: string | null; name: string; compact?: boolean }) {
  const all = [mainPhoto, ...photos.map(photo => photo.photo_url)].filter((url): url is string => Boolean(url));
  const unique = [...new Set(all)];
  const [selected, setSelected] = useState(0);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => { setSelected(0); setExpanded(false); }, [name, mainPhoto]);
  if (!unique.length) return null;
  const current = Math.min(selected, unique.length - 1);
  return <div className={`stage35-gallery ${compact ? 'stage35-gallery-compact' : ''}`}>
    <div className="stage35-gallery-main"><button type="button" onClick={() => setExpanded(true)} aria-label={`Enlarge ${name}'s photo ${current + 1}`}><img loading="lazy" decoding="async" src={unique[current]} alt={`${name} photo ${current + 1}`}/></button>
      {unique.length > 1 && <><button type="button" className="stage35-gallery-prev" onClick={() => setSelected(i => (i + unique.length - 1) % unique.length)} aria-label="Previous photo">‹</button><button type="button" className="stage35-gallery-next" onClick={() => setSelected(i => (i + 1) % unique.length)} aria-label="Next photo">›</button><span className="stage35-photo-counter">{current + 1} / {unique.length}</span></>}
    </div>
    {unique.length > 1 && <div className="stage35-gallery-thumbs" aria-label="Profile photo thumbnails">{unique.map((url, i) => <button type="button" key={url} className={current === i ? 'active' : ''} onClick={() => setSelected(i)} aria-label={`View photo ${i + 1}`}><img loading="lazy" decoding="async" src={url} alt=""/></button>)}</div>}
    {expanded && <div className="stage35-gallery-lightbox" role="dialog" aria-modal="true" aria-label={`${name}'s photo gallery`} onClick={() => setExpanded(false)}><button type="button" className="stage35-lightbox-close" onClick={() => setExpanded(false)}>Close ×</button><button type="button" aria-label="Previous photo" onClick={e => {e.stopPropagation();setSelected(i => (i + unique.length - 1) % unique.length);}}>‹</button><img loading="lazy" decoding="async" src={unique[current]} alt={`${name} photo ${current + 1}`} onClick={e => e.stopPropagation()}/><button type="button" aria-label="Next photo" onClick={e => {e.stopPropagation();setSelected(i => (i + 1) % unique.length);}}>›</button><span>{current + 1} / {unique.length}</span></div>}
  </div>;
}

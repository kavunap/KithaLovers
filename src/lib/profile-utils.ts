export type DiscoverProfile = {
  id: string;
  display_name: string;
  birth_date: string | null;
  bio: string | null;
  city: string | null;
  country: string | null;
  intent: 'friendship' | 'dating' | 'both';
  photo_url: string | null;
  verified_at?: string | null;
  interests: string[];
  created_at?: string | null;
};

export function ageFromBirthDate(value: string | null) {
  if (!value) return null;
  const born = new Date(`${value}T00:00:00`);
  const today = new Date();
  let age = today.getFullYear() - born.getFullYear();
  if (today.getMonth() < born.getMonth() || (today.getMonth() === born.getMonth() && today.getDate() < born.getDate())) age--;
  return age;
}

export type CompatibilityBreakdown = { score: number; shared: string[]; intentAligned: boolean; sameCity: boolean; sameCountry: boolean; factors: string[] };
export function compatibilityFor(person: DiscoverProfile, myInterests: string[], myIntent: string, myCity: string, myCountry: string): CompatibilityBreakdown {
  const own = new Set(myInterests.map(i => i.trim().toLowerCase()).filter(Boolean));
  const shared = [...new Set(person.interests.filter(i => own.has(i.trim().toLowerCase())))];
  const theirIntent = person.intent;
  const intentAligned = Boolean(myIntent) && (myIntent === 'both' || theirIntent === 'both' || myIntent === theirIntent);
  const sameCity = Boolean(myCity && person.city && myCity.trim().toLowerCase() === person.city.trim().toLowerCase());
  const sameCountry = Boolean(myCountry && person.country && myCountry.trim().toLowerCase() === person.country.trim().toLowerCase());
  const interestPoints = own.size && person.interests.length ? Math.round(60 * shared.length / Math.max(own.size, person.interests.length)) : 0;
  const score = Math.min(100, interestPoints + (intentAligned ? 25 : 0) + (sameCity ? 15 : sameCountry ? 8 : 0));
  const factors = [shared.length ? `${shared.length} shared ${shared.length === 1 ? 'interest' : 'interests'}` : '', intentAligned ? 'Compatible connection goals' : '', sameCity ? 'Same city' : sameCountry ? 'Same country' : ''].filter(Boolean);
  return {score, shared, intentAligned, sameCity, sameCountry, factors};
}
export function isRecentMember(createdAt: string | null | undefined) {
  if (!createdAt) return false;
  const date = Date.parse(createdAt);
  return Number.isFinite(date) && date <= Date.now() && Date.now() - date <= 14 * 24 * 60 * 60 * 1000;
}

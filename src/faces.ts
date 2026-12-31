import type { Personality } from './ai';

/** How the rival feels about what just happened: before the war, after a win of theirs, after a loss. */
export type Mood = 'calm' | 'glad' | 'cross';

/** Everything that makes one face different from another. Drawn on a 100 x 100 card. */
const LOOKS: Record<Personality, { back: string; skin: string; behind?: string; front: string; brow: string; eye?: string; browLift?: number }> = {
  // Lady Morwen: grey hair pulled tight, a crown cut like a castle wall.
  turtle: {
    back: '#3f5568', skin: '#ecc9ad', brow: '#6d7480',
    behind: '<path d="M24 50Q20 18 50 18Q80 18 76 50L80 88H20Z" fill="#aab2bd"/>',
    front: '<path d="M27 42Q34 26 50 27Q66 26 73 42Q62 32 50 33Q38 32 27 42Z" fill="#c3cad3"/><path d="M27 29V13H35V19H42V11H49V19H51V11H58V19H65V13H73V29Q50 22 27 29Z" fill="#8c99a6" stroke="#5f6c79" stroke-width="2"/><circle cx="50" cy="23" r="3.4" fill="#7fd0ff"/>',
  },
  // Silas Quickfinger: a green hood, a thin moustache, one eyebrow always up.
  opportunist: {
    back: '#2f4a3a', skin: '#d9a878', brow: '#3b2a1c', browLift: 6,
    behind: '<path d="M16 96Q10 12 50 8Q90 12 84 96Z" fill="#3f7d55"/>',
    front: '<path d="M22 70Q18 20 50 16Q82 20 78 70Q76 34 50 30Q24 34 22 70Z" fill="#2f6343"/><path d="M50 65Q42 60 33 65Q42 68 50 67Q58 68 67 65Q58 60 50 65Z" fill="#3b2a1c"/><path d="M46 88L50 96L54 88Z" fill="#3b2a1c"/>',
  },
  // Captain Rook: a wide hat with a die on it, and an eyepatch.
  gambler: {
    back: '#5a3a63', skin: '#c98f63', brow: '#2a1c18', eye: 'patch',
    behind: '<path d="M24 46Q22 82 30 90H70Q78 82 76 46Z" fill="#2a1c18"/>',
    front: '<path d="M8 36Q50 8 92 36Q72 30 50 31Q28 30 8 36Z" fill="#33203d"/><path d="M24 31Q30 6 50 9Q70 6 76 31Q50 22 24 31Z" fill="#4a2e58"/><g transform="rotate(-10 50 20)"><rect x="43" y="12" width="14" height="14" rx="3" fill="#fff6df"/><circle cx="47" cy="16" r="1.6"/><circle cx="53" cy="22" r="1.6"/><circle cx="50" cy="19" r="1.6"/></g><path d="M26 44L74 50" stroke="#1d1418" stroke-width="3"/>',
  },
  // Varric the Relentless: a red crest of hair, a big beard, a stripe of war paint.
  aggressor: {
    back: '#6b3326', skin: '#e0a27c', brow: '#7a2412',
    behind: '<path d="M40 34Q36 4 54 4Q70 8 62 34Z" fill="#d8431f"/><path d="M22 58Q24 98 50 98Q76 98 78 58Z" fill="#c23a1b"/>',
    front: '<path d="M27 60Q30 92 50 94Q70 92 73 60Q66 68 50 67Q34 68 27 60Z" fill="#d8431f"/><path d="M29 57L44 60M56 60L71 57" stroke="#3a6ea8" stroke-width="4" stroke-linecap="round"/>',
  },
  // The Warden: a plain helmet and a short white beard.
  balanced: {
    back: '#4a4a55', skin: '#dcb394', brow: '#d8d8d8',
    front: '<path d="M22 50Q20 12 50 12Q80 12 78 50L70 44Q50 34 30 44Z" fill="#8d8f9b" stroke="#6a6c78" stroke-width="2"/><path d="M47 12H53V52H47Z" fill="#a9abb6"/><path d="M29 66Q34 92 50 92Q66 92 71 66Q60 74 50 72Q40 74 29 66Z" fill="#e8e8e8"/>',
  },
};

/** A rival's portrait. */
export function face(who: Personality, mood: Mood = 'calm'): string {
  const L = LOOKS[who];
  const tilt = mood === 'cross' ? 5 : mood === 'glad' ? -3 : 1;
  const y = mood === 'cross' ? 45 : 42;
  const brow = (x: number, dir: number, lift = 0) => `<path d="M${x - 8} ${y - lift - dir * tilt}L${x + 8} ${y - lift + dir * tilt}" stroke="${L.brow}" stroke-width="4" stroke-linecap="round"/>`;
  const eye = (x: number) => (mood === 'glad' ? `<path d="M${x - 5} 53Q${x} 47 ${x + 5} 53" fill="none" stroke="#231a1a" stroke-width="3" stroke-linecap="round"/>` : `<ellipse cx="${x}" cy="52" rx="3.6" ry="${mood === 'cross' ? 3.2 : 4.4}" fill="#231a1a"/><circle cx="${x + 1.2}" cy="50.6" r="1.2" fill="#fff"/>`);
  const mouth = mood === 'glad' ? '<path d="M40 72Q50 84 60 72Z" fill="#7a2230"/><path d="M42 73H58V75H42Z" fill="#fff"/>' : mood === 'cross' ? '<path d="M41 79Q50 71 59 79" fill="none" stroke="#6b2a2a" stroke-width="3.4" stroke-linecap="round"/>' : '<path d="M42 76Q50 79 58 75" fill="none" stroke="#6b2a2a" stroke-width="3.2" stroke-linecap="round"/>';
  return `<svg class="face" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="18" fill="${L.back}"/>${L.behind ?? ''}<path d="M18 100Q22 86 50 86Q78 86 82 100Z" fill="rgba(0,0,0,.35)"/><path d="M27 48Q27 28 50 28Q73 28 73 48V62Q70 86 50 88Q30 86 27 62Z" fill="${L.skin}"/>${L.front}${brow(39, 1)}${brow(61, -1, L.browLift ?? 0)}${eye(39)}${L.eye === 'patch' ? '<ellipse cx="61" cy="52" rx="8.5" ry="7.5" fill="#1d1418"/>' : eye(61)}<path d="M50 54L47 63H52" fill="none" stroke="rgba(90,40,30,.45)" stroke-width="2.4" stroke-linecap="round"/>${mouth}</svg>`;
}

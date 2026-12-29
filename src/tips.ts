import { activeBattles, columnPos, sideOf, type Game } from './sim';

/** What a tip can look at besides the war itself. */
export interface TipView {
  touch: boolean;
  /** How many strongholds are picked with the selection box. */
  selected: number;
  /** Things the player has done that leave no mark on the war ("reverse", "stance"). */
  did: ReadonlySet<string>;
}

export interface Tip {
  id: string;
  title: string;
  text: (g: Game, v: TipView) => string;
  /** The moment this is worth knowing. */
  when: (g: Game, v: TipView) => boolean;
  /** The player already does this, so there is nothing to teach. */
  known: (g: Game, v: TipView) => boolean;
}

const mine = (g: Game) => g.nodes.filter((n) => n.owner === 0);
const myColumns = (g: Game) => g.columns.filter((c) => c.owner === 0 && c.battleId === null);

/** A stronghold of yours whose neighbours are all yours too: its troops are better used at the front. */
export function idleBase(g: Game): { from: number; to: number } | null {
  for (const n of mine(g)) {
    if (n.battleId !== null || n.troops < 15) continue;
    const near = g.map.adj[n.id];
    if (!near.every((k) => g.nodes[k].owner === 0)) continue;
    const front = near.find((k) => g.map.adj[k].some((j) => g.nodes[j].owner !== 0));
    if (front !== undefined) return { from: n.id, to: front };
  }
  return null;
}

/** One idea at a time, each shown once, at the moment it helps. The most useful come first. */
export const TIPS: Tip[] = [
  {
    id: 'reverse',
    title: 'Under attack?',
    text: (_g, v) => `${v.touch ? 'Tap' : 'Click'} one of your marching columns to turn it round and bring it home.`,
    when: (g) => myColumns(g).length > 0 && activeBattles(g).some((b) => b.nodeId !== null && g.nodes[b.nodeId].owner === 0 && (sideOf(b, 1)?.troops ?? 0) > 0),
    known: (_g, v) => v.did.has('reverse'),
  },
  {
    id: 'route',
    title: 'Keep troops moving',
    text: (g, v) => {
      const r = idleBase(g);
      const [a, b] = r ? [g.map.nodes[r.from].name, g.map.nodes[r.to].name] : ['a safe stronghold', 'the front'];
      return `<b>${a}</b> is safe. ${v.touch ? 'Tap <b>Route</b>, then drag' : '<b>Right-drag</b>'} from it to <b>${b}</b>, and its new troops walk there by themselves.`;
    },
    when: (g) => idleBase(g) !== null,
    known: (g) => g.nodes.some((n) => n.owner === 0 && n.rallyTo !== null),
  },
  {
    id: 'multi',
    title: 'Attack together',
    text: () => 'Drag a box around several of your strongholds, then drag from one of them. They all send troops.',
    when: (g) => mine(g).filter((n) => n.troops >= 12 && n.battleId === null).length >= 3,
    known: (_g, v) => v.selected > 1,
  },
  {
    id: 'march',
    title: 'Long road',
    text: (_g, v) => `${v.touch ? 'Tap' : 'Click'} <b>March</b>, then your column: it walks twice as fast for 15 seconds.`,
    when: (g) =>
      g.abilityReady[0].march <= g.time &&
      myColumns(g).some((c) => {
        const p = columnPos(g, c);
        const end = g.map.nodes[c.path[c.path.length - 1]];
        return Math.hypot(end.x - p.x, end.y - p.y) > 420;
      }),
    known: (g) => g.abilityReady[0].march > g.time,
  },
  {
    id: 'inspire',
    title: 'Two battles at once',
    text: (_g, v) => `You can only fight in one. ${v.touch ? 'Tap' : 'Click'} <b>Inspire</b>, then the other battle, to give it a push.`,
    when: (g) => g.abilityReady[0].inspire <= g.time && activeBattles(g).filter((b) => (sideOf(b, 0)?.troops ?? 0) > 0.5).length >= 2,
    known: (g) => g.abilityReady[0].inspire > g.time,
  },
  {
    id: 'spy',
    title: 'Lost in the fog?',
    text: () => '<b>Spy</b> shows the whole map and where the enemy is marching for 20 seconds.',
    when: (g) => g.fog && g.time > 40 && g.abilityReady[0].spy <= g.time,
    known: (g) => g.abilityReady[0].spy > g.time,
  },
  {
    id: 'stance',
    title: 'Pick a stance',
    text: () => '<b>Assault</b> hits harder, <b>Hold</b> loses fewer troops and <b>Skirmish</b> walks faster. It counts for the next troops you send.',
    when: (g) => g.time > 60 && mine(g).length >= 2,
    known: (_g, v) => v.did.has('stance'),
  },
];

/** Seconds into a war before the first tip, between tips, and how long one stays up. */
export const FIRST_TIP = 10;
export const TIP_GAP = 25;
export const TIP_STAY = 16;

/** Decides which tip to show, if any. Keeps no timers of its own: it runs on the war's clock. */
export class TipPicker {
  current: Tip | null = null;
  private since = 0;
  private nextAt = FIRST_TIP;

  constructor(
    private seen: Record<string, boolean>,
    private remember: () => void,
    start = 0,
  ) {
    this.nextAt = start + FIRST_TIP;
  }

  /** `free` is false while a battle or a menu covers the map. */
  update(g: Game, v: TipView, free: boolean): Tip | null {
    let learned = false;
    for (const t of TIPS)
      if (!this.seen[t.id] && t.known(g, v)) {
        this.seen[t.id] = true;
        learned = true;
      }
    if (learned) this.remember();
    if (this.current) {
      if (this.current.known(g, v) || g.time - this.since > TIP_STAY) this.close(g);
      return free ? this.current : null;
    }
    if (!free || g.time < this.nextAt) return null;
    const tip = TIPS.find((t) => !this.seen[t.id] && t.when(g, v));
    if (!tip) return null;
    this.current = tip;
    this.since = g.time;
    this.seen[tip.id] = true;
    this.remember();
    return tip;
  }

  close(g: Game) {
    this.current = null;
    this.nextAt = g.time + TIP_GAP;
  }
}

import type { GraphMap, MapNode, Edge } from './map';
import { activeBattles, sendTroops, type Game } from './sim';

/** A small hand-made map for the tutorial: your capital in the west, the enemy in the east. */
export function tutorialMap(): GraphMap {
  const n = (id: number, x: number, y: number, kind: MapNode['kind'], name: string): MapNode => ({ id, x, y, kind, name, special: null });
  const nodes: MapNode[] = [
    n(0, 190, 450, 'capital', 'Westhold'),
    n(1, 520, 300, 'village', 'Eastbrook'),
    n(2, 520, 620, 'village', 'Millbrook'),
    n(3, 830, 450, 'fort', 'Stonegate'),
    n(4, 1130, 300, 'village', 'Rookfield'),
    n(5, 1430, 450, 'capital', 'Ironmere'),
    n(6, 1130, 620, 'village', 'Ashwater'),
  ];
  const pairs: [number, number][] = [
    [0, 1],
    [0, 2],
    [1, 2],
    [1, 3],
    [2, 3],
    [3, 4],
    [3, 6],
    [4, 5],
    [6, 5],
    [4, 6],
  ];
  const edges: Edge[] = pairs.map(([a, b]) => ({ a, b, len: Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y), road: 'road' }));
  const adj: number[][] = nodes.map(() => []);
  for (const e of edges) {
    adj[e.a].push(e.b);
    adj[e.b].push(e.a);
  }
  const mirror = nodes.map((x) => x.id);
  mirror[0] = 5;
  mirror[5] = 0;
  return { nodes, edges, adj, mirror, capitals: [0, 5], seed: 7 };
}

/** Starting garrisons for the tutorial. */
export function setupTutorialGame(g: Game) {
  const t: Record<number, [0 | 1 | 2, number]> = { 0: [0, 60], 1: [2, 24], 2: [2, 12], 3: [2, 18], 4: [1, 14], 5: [1, 34], 6: [2, 12] };
  for (const [id, [owner, troops]] of Object.entries(t)) {
    g.nodes[Number(id)].owner = owner;
    g.nodes[Number(id)].troops = troops;
  }
  for (const m of g.memory) for (const [id, [owner, troops]] of Object.entries(t)) m[Number(id)] = { owner, troops, t: 0 };
}

export interface TutorialView {
  bvOpen: boolean;
  bvBattleId: number | null;
}

interface Step {
  title: string;
  /** Text shown in the coach panel (can depend on the game). */
  text: (g: Game, t: Tutorial) => string;
  /** Show a "Next" button (with this label) instead of waiting for an action. */
  next?: string;
  /** Freeze the war while this step is up, so the player can read. */
  pause?: boolean;
  /** The step is complete when this returns true (checked every frame). */
  done?: (g: Game, v: TutorialView, t: Tutorial) => boolean;
  /** Strongholds to highlight on the map. */
  highlight?: (g: Game, t: Tutorial) => number[];
  /** A drag to show on the map: from one stronghold to another. */
  drag?: (g: Game, t: Tutorial) => [number, number] | null;
  /** Ask for a bigger send (the 75% button glows). */
  more?: boolean;
  /** Runs once when the step starts. */
  enter?: (g: Game, t: Tutorial) => void;
}

const playerColumnTo = (g: Game, node: number) => g.columns.some((c) => c.owner === 0 && c.path[c.path.length - 1] === node);
const battleAt = (g: Game, node: number) => activeBattles(g).find((b) => b.nodeId === node);

const TAP = () => (matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click');

/** A short first war: every step is something to do, and the war only stops for the Charge. Smaller ideas come later, as tips (tips.ts). */
export const STEPS: Step[] = [
  {
    title: 'Send your troops',
    text: () => 'Drag from <b>Westhold</b> to <b>Eastbrook</b>.',
    done: (g) => playerColumnTo(g, 1) || !!battleAt(g, 1) || g.nodes[1].owner === 0,
    highlight: () => [1],
    drag: () => [0, 1],
  },
  {
    title: 'Join the battle',
    text: (g) => (battleAt(g, 1) ? `${TAP()} the <b>crossed swords</b> to fight in it yourself.` : 'Half your troops are on the road. The fight starts when they arrive.'),
    done: (g, v) => v.bvOpen || g.nodes[1].owner === 0,
    highlight: () => [1],
  },
  {
    title: 'Fight!',
    // A head start, so the first battle reliably lasts long enough to fill it.
    enter: (g) => {
      g.meter[0] = Math.max(g.meter[0], 0.5);
    },
    text: () => 'Do each move as it appears. Hits fill your <b>Rally</b> bar.',
    // Only a finished Eastbrook battle ends this step: stepping out of the battle view does not.
    done: (g) => !battleAt(g, 1) || g.meter[0] >= 1 || g.stats[0].qteHit >= 6,
  },
  {
    title: 'Charge!',
    text: () => `Your Rally bar is full. ${TAP()} <b>CHARGE!</b> to cut down a quarter of the enemy.`,
    pause: true,
    done: (g) => g.stats[0].finishers > 0 || !battleAt(g, 1) || g.meter[0] < 1,
  },
  {
    title: 'Take the fort',
    text: (g) =>
      g.nodes[1].owner === 0
        ? battleAt(g, 3)
          ? `${TAP()} the <b>crossed swords</b> at Stonegate and win it.`
          : 'Eastbrook is yours and grows troops for you. <b>Stonegate</b> has strong walls, so set <b>Send</b> to 75% before you attack it.'
        : battleAt(g, 1)
          ? 'Win the battle for <b>Eastbrook</b>.'
          : 'Eastbrook held out. Send more troops from Westhold.',
    more: true,
    done: (g) => g.nodes[3].owner === 0,
    highlight: (g) => (g.nodes[1].owner === 0 ? [3] : [1]),
    drag: (g) => {
      if (g.nodes[1].owner !== 0) return battleAt(g, 1) || playerColumnTo(g, 1) ? null : [0, 1];
      if (battleAt(g, 3) || playerColumnTo(g, 3)) return null;
      // From whichever stronghold has the most to send.
      const best = g.nodes.filter((n) => n.owner === 0 && n.battleId === null).sort((a, b) => b.troops - a.troops)[0];
      return best ? [best.id, 3] : null;
    },
  },
  {
    title: 'They hit back',
    enter: (g, t) => {
      // A scripted enemy attack on whichever of your strongholds is nearest to them, sized so it can be held.
      const gap = (id: number) => Math.hypot(g.map.nodes[id].x - g.map.nodes[5].x, g.map.nodes[id].y - g.map.nodes[5].y);
      const mine = g.nodes.filter((n) => n.owner === 0).sort((a, b) => gap(a.id) - gap(b.id));
      const target = mine[0]?.id ?? 0;
      t.attackTarget = target;
      g.nodes[5].troops = Math.max(g.nodes[5].troops, 40);
      sendTroops(g, 1, 5, target, attackSize(g.nodes[target].troops), 'assault');
      t.aiActive = true;
      t.attackAt = g.time;
    },
    text: (g, t) =>
      battleAt(g, t.attackTarget)
        ? `<b>${g.map.nodes[t.attackTarget].name}</b> is under attack. Join the battle!`
        : `Enemy troops are marching on <b>${g.map.nodes[t.attackTarget].name}</b>. Send help before they arrive.`,
    // Done once the attack is over, however it ended (even if the columns met on a road).
    done: (g, _v, t) => g.time - t.attackAt > 4 && !battleAt(g, t.attackTarget) && !g.columns.some((c) => c.owner === 1 && c.path[c.path.length - 1] === t.attackTarget),
    highlight: (_g, t) => [t.attackTarget],
  },
  {
    title: 'Win the war',
    enter: (_g, t) => {
      // From here on the enemy plays properly (an easy, cautious opponent).
      t.enemyFree = true;
    },
    text: () => 'Take <b>Ironmere</b>, the enemy capital. Gather plenty of troops first: their commander will meet you there for a <b>duel</b>.',
    next: 'Got it',
    highlight: () => [5],
  },
];

/** The most troops each enemy stronghold gathers before it first attacks, so reading slowly costs nothing. */
export const WAITING: Record<number, number> = { 4: 20, 5: 50 };

/** How many troops the scripted attack brings: a real threat, never a hopeless one. */
export const attackSize = (garrison: number) => Math.round(Math.min(30, Math.max(12, garrison * 0.9)));

/** Drives the tutorial level: shows the coach panel and advances when each step is done. */
export class Tutorial {
  index = 0;
  /** The enemy AI stays passive until the scripted attack. */
  aiActive = false;
  attackTarget = 0;
  attackAt = 0;
  /** The enemy only defends until the last step. */
  enemyFree = false;
  /** The battle the enemy commander must stay in (the final assault on Ironmere), for a duel. */
  duelBattle: number | null = null;
  private dismissed = false;
  private panel: HTMLElement;
  private lastHtml = '';
  private ok = false;

  constructor(
    root: HTMLElement | null,
    private onSkip: () => void,
  ) {
    this.panel = document.createElement('div');
    this.panel.className = 'coach';
    root?.appendChild(this.panel);
    this.panel.addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
      if (act === 'next' && this.ok) this.advance();
      else if (act === 'skip') this.skip();
    });
  }

  /** Everything needed to carry on with the lessons after a reload. */
  snapshot() {
    return { index: this.index, aiActive: this.aiActive, attackTarget: this.attackTarget, attackAt: this.attackAt, enemyFree: this.enemyFree, dismissed: this.dismissed, entered: this.entered };
  }

  restore(s: ReturnType<Tutorial['snapshot']>) {
    this.index = Math.min(s.index, STEPS.length - 1);
    this.aiActive = s.aiActive;
    this.attackTarget = s.attackTarget;
    this.attackAt = s.attackAt;
    this.enemyFree = s.enemyFree;
    this.dismissed = s.dismissed;
    this.entered = s.entered;
    this.panel.classList.toggle('hidden', s.dismissed);
  }

  get step(): Step | undefined {
    return STEPS[this.index];
  }

  /** The war is frozen while a reading step is up. */
  get frozen(): boolean {
    // A Next step pauses once its condition is met; an action step (Charge!) pauses until it is done.
    const st = this.step;
    return !this.dismissed && !!st?.pause && (st.next ? this.ok : !this.ok);
  }

  highlight(g: Game): number[] {
    if (this.dismissed) return [];
    return this.step?.highlight?.(g, this) ?? [];
  }

  /** The drag to act out on the map, if this step wants one. */
  dragHint(g: Game): [number, number] | null {
    if (this.dismissed) return null;
    return this.step?.drag?.(g, this) ?? null;
  }

  /** This step asks for more than half the troops. */
  get wantsMore(): boolean {
    return !this.dismissed && !!this.step?.more;
  }

  private advance() {
    if (this.index >= STEPS.length - 1) {
      this.dismissed = true;
      this.panel.classList.add('hidden');
      return;
    }
    this.index++;
    this.entered = false;
  }

  private entered = false;

  skip() {
    this.aiActive = true;
    this.enemyFree = true;
    this.dismissed = true;
    this.panel.classList.add('hidden');
    this.onSkip();
  }

  destroy() {
    this.panel.remove();
  }

  update(g: Game, v: TutorialView) {
    const step = this.step;
    if (!step || this.dismissed) return;
    if (!this.entered) {
      this.entered = true;
      step.enter?.(g, this);
    }
    if (!this.aiActive) for (const [id, most] of Object.entries(WAITING)) if (g.nodes[Number(id)].owner === 1) g.nodes[Number(id)].troops = Math.min(g.nodes[Number(id)].troops, most);
    // Final assault: the enemy commander holds Ironmere in person once you join that battle.
    const last = battleAt(g, 5);
    this.duelBattle = this.enemyFree && last && g.presence[0] === last.id ? last.id : null;
    // Steps that need an action move on by themselves; "Next" steps wait for the button
    // (and for their condition, if they have one).
    const ok = step.done ? step.done(g, v, this) : true;
    this.ok = ok;
    if (!step.next && ok) return this.advance();
    const html = `
      <div class="coach-head"><span>First war · ${this.index + 1} of ${STEPS.length}</span><button data-act="skip">Skip tutorial</button></div>
      <h3>${step.title}</h3>
      <p>${step.text(g, this)}</p>
      ${this.frozen ? '<span class="coach-paused">Paused</span>' : ''}${step.next ? `<button class="primary" data-act="next" ${ok ? '' : 'disabled'}>${step.next}</button>` : ''}`;
    if (html !== this.lastHtml) {
      this.panel.innerHTML = html;
      this.lastHtml = html;
    }
    this.panel.classList.toggle('in-battle', v.bvOpen);
  }
}

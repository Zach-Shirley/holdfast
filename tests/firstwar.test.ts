import { beforeAll, describe, expect, it } from 'vitest';
import { STEPS, Tutorial, WAITING, attackSize, setupTutorialGame, tutorialMap } from '../src/tutorial';
import { TIPS, TIP_GAP, TIP_STAY, TipPicker, idleBase, type TipView } from '../src/tips';
import { aiStep, createAi } from '../src/ai';
import { activeBattles, applyQte, createGame, sendTroops, setRally, step, useFinisher, type Game } from '../src/sim';

const el = () => ({ className: '', innerHTML: '', appendChild() {}, addEventListener() {}, remove() {}, classList: { add() {}, toggle() {} } });
beforeAll(() => {
  Object.assign(globalThis, { document: { createElement: el }, matchMedia: () => ({ matches: false }) });
});

const war = () => {
  const g = createGame(tutorialMap(), { noClock: true });
  setupTutorialGame(g);
  return g;
};
const view = (over: Partial<TipView> = {}): TipView => ({ touch: false, selected: 0, did: new Set(), ...over });

describe('the first war', () => {
  it('starts with something to do, and never stops the war just to be read', () => {
    expect(STEPS.length).toBeLessThanOrEqual(7);
    expect(STEPS[0].drag?.(war(), null as never)).toEqual([0, 1]);
    // Only the Charge freezes the war, and only until it is used.
    expect(STEPS.filter((s) => s.pause).map((s) => s.title)).toEqual(['Charge!']);
  });

  it('does not let the enemy pile up troops while a new player reads', () => {
    const g = war();
    const coach = new Tutorial(el() as unknown as HTMLElement, () => {});
    for (let t = 0; t < 120; t += 0.05) {
      coach.update(g, { bvOpen: false, bvBattleId: null });
      step(g, 0.05);
    }
    expect(g.nodes[5].troops).toBeLessThan(WAITING[5] + 1);
    expect(g.nodes[4].troops).toBeLessThan(WAITING[4] + 1);
  });

  it('reaches the first battle within ten seconds of the first drag', () => {
    const g = war();
    sendTroops(g, 0, 0, 1, 30, 'assault');
    let t = 0;
    while (!activeBattles(g).length && t < 30) (step(g, 0.05), (t += 0.05));
    expect(t).toBeLessThan(10);
  });

  it('can be won by a modest player who only follows the steps', () => {
    for (const seed of [1, 2, 3]) {
      const g = war();
      const ai = createAi(1, 'easy', seed, true, 'turtle');
      const coach = new Tutorial(el() as unknown as HTMLElement, () => {});
      const reached = new Set<string>();
      let lastMove = 0;
      let moves = seed;
      for (let t = 0; t < 600 && g.winner === null; t += 0.05) {
        const b = activeBattles(g).find((x) => x.sides.some((side) => side.owner === 0));
        coach.update(g, { bvOpen: !!b, bvBattleId: b?.id ?? null });
        const title = coach.step!.title;
        reached.add(title);
        // Joins the battle, lands two moves in three, and charges when the bar is full.
        g.presence[0] = b?.id ?? null;
        if (b && g.meter[0] >= 1) useFinisher(g, b.id, 0);
        if (b && t - lastMove > 3) {
          lastMove = t;
          moves++;
          applyQte(g, b.id, 0, moves % 2 ? 'volley' : 'slash', moves % 3 !== 0);
        }
        if (coach.frozen) continue;
        const last = title === 'Win the war';
        const drag = coach.dragHint(g) ?? (last ? [g.nodes[3].owner === 0 ? 3 : 1, g.nodes[3].owner === 0 ? 5 : 3] : null);
        const from = drag && g.nodes[drag[0]];
        if (drag && from && from.owner === 0 && from.troops >= 40 && !g.columns.some((c) => c.owner === 0 && c.path[c.path.length - 1] === drag[1])) sendTroops(g, 0, drag[0], drag[1], Math.floor(from.troops * (title === 'Send your troops' ? 0.5 : 0.75)), 'assault');
        if (last) for (const [x, y] of [[0, 1], [1, 3]]) if (g.nodes[x].owner === 0 && g.nodes[y].owner === 0) setRally(g, 0, x, y);
        ai.passive = !coach.enemyFree;
        ai.pinned = coach.duelBattle;
        if (coach.aiActive) aiStep(g, ai, 0.05);
        step(g, 0.05);
      }
      expect([...reached]).toEqual(expect.arrayContaining(['Send your troops', 'Take the fort', 'They hit back', 'Win the war']));
      expect(g.winner).toBe(0);
    }
  });

  it('sizes the counter-attack to the garrison it hits', () => {
    expect(attackSize(5)).toBe(12);
    expect(attackSize(20)).toBe(18);
    expect(attackSize(200)).toBe(30);
  });
});

describe('tips', () => {
  const safeBase = (): Game => {
    const g = war();
    for (const id of [1, 2, 3]) g.nodes[id].owner = 0;
    return g;
  };

  it('knows which stronghold is safe behind the front', () => {
    expect(idleBase(war())).toBeNull();
    // Everything around Eastbrook is held; Stonegate is the front.
    expect(idleBase(safeBase())).toEqual({ from: 1, to: 3 });
  });

  it('shows one at a time, once ever, with a pause between', () => {
    const seen: Record<string, boolean> = {};
    const g = safeBase();
    const p = new TipPicker(seen, () => {});
    expect(p.update(g, view(), true)).toBeNull();
    g.time = 11;
    const first = p.update(g, view(), true);
    expect(first).not.toBeNull();
    g.time += TIP_STAY + 1;
    expect(p.update(g, view(), true)).toBeNull();
    expect(p.update(g, view(), true)).toBeNull();
    g.time += TIP_GAP + 1;
    expect(p.update(g, view(), true)?.id).not.toBe(first!.id);
    // A later war does not repeat them.
    const q = new TipPicker(seen, () => {});
    g.time = 11;
    expect(q.update(g, view(), true)?.id).not.toBe(first!.id);
  });

  it('never teaches what the player already does, and waits while a battle covers the map', () => {
    const seen: Record<string, boolean> = {};
    const g = safeBase();
    g.time = 11;
    setRally(g, 0, 0, 1);
    const p = new TipPicker(seen, () => {});
    expect(p.update(g, view({ selected: 3, did: new Set(['stance', 'reverse']) }), false)).toBeNull();
    expect(seen).toMatchObject({ route: true, multi: true, stance: true, reverse: true });
    expect(p.update(g, view(), true)).toBeNull();
    expect(new Set(TIPS.map((t) => t.id)).size).toBe(TIPS.length);
  });
});

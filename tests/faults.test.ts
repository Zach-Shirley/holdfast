import { afterEach, describe, expect, it, vi } from 'vitest';
import { aiStep, createAi } from '../src/ai';
import { BattleView, type BattleViewHooks } from '../src/battleview';
import { CampaignRun, MISSIONS, createMissionGame } from '../src/campaign';
import { generateMap } from '../src/map';
import { canSee, createGame, getBattle, sendTroops, step, type Game } from '../src/sim';

const reload = <T>(x: T): T => JSON.parse(JSON.stringify(x));

describe('fog of war and the rival', () => {
  it('the rival does not react to your commander in a battle it cannot see', () => {
    let hidden = 0;
    let changedInSight = 0;
    for (let seed = 1; seed <= 15; seed++) {
      const g = createGame(generateMap(seed, 12), { fog: true });
      const a = createAi(0, 'normal', seed);
      const b = createAi(1, 'normal', seed + 99);
      for (let t = 0; t < 90 && g.winner === null; t += 0.05) {
        aiStep(g, a, 0.05);
        aiStep(g, b, 0.05);
        step(g, 0.05);
        if (Math.round(t * 20) % 40) continue;
        const fight = getBattle(g, g.presence[0]);
        if (!fight || fight.nodeId === null || fight.endedAt !== null) continue;
        // The same moment twice: your commander in that battle, or nowhere.
        const [here, away] = [reload(g), reload(g)];
        away.presence[0] = null;
        for (const copy of [here, away]) aiStep(copy, createAi(1, 'normal', 7, true, 'opportunist'), 1.5);
        if (canSee(g, 1, fight.x, fight.y)) {
          if (JSON.stringify(here.columns) !== JSON.stringify(away.columns)) changedInSight++;
        } else {
          hidden++;
          expect(here.columns).toEqual(away.columns);
        }
      }
    }
    expect(hidden).toBeGreaterThan(0);
    // In plain sight it still plays around you.
    expect(changedInSight).toBeGreaterThan(0);
  }, 60000);
});

describe('scripted moments at a node under attack', () => {
  /** Mission 7 at its reinforcement (node 6, 1:00), with a battle under way there. */
  function underAttack(attackers: number) {
    const m = MISSIONS.find((x) => x.id === 'm7')!;
    const g = createMissionGame(m, 'archer');
    const said: string[] = [];
    const run = new CampaignRun(null, m, g, (t) => said.push(t));
    g.time = 50;
    run.update(g, true);
    g.columns = [];
    g.nodes[6].troops = 20;
    const from = g.map.adj[6][0];
    g.nodes[from].owner = 0;
    g.nodes[from].troops = 200;
    sendTroops(g, 0, from, 6, attackers);
    while (g.nodes[6].battleId === null) step(g, 0.05);
    g.time = 61;
    said.length = 0;
    return { m, g, run, said };
  }
  const finish = (g: Game) => {
    while (g.nodes[6].battleId !== null) step(g, 0.05);
  };

  it('reinforcements wait for the battle, then arrive, also after a reload', () => {
    const { m, g, run, said } = underAttack(8);
    run.update(g, true);
    expect(said).toEqual([]);
    const g2 = reload(g);
    const run2 = new CampaignRun(null, m, g2, () => {});
    run2.restore(reload(run.snapshot()));
    for (const [x, r] of [[g, run], [g2, run2]] as const) {
      finish(x);
      expect(x.nodes[6].owner).toBe(1);
      const before = x.nodes[6].troops;
      r.update(x, true);
      expect(x.nodes[6].troops).toBe(before + 30);
      r.update(x, true);
      expect(x.nodes[6].troops).toBe(before + 30);
    }
    expect(said).toHaveLength(1);
    expect(g2).toEqual(g);
  });

  it('they never come if the node was captured', () => {
    const { g, run, said } = underAttack(150);
    run.update(g, true);
    finish(g);
    expect(g.nodes[6].owner).toBe(0);
    const before = g.nodes[6].troops;
    run.update(g, true);
    expect(g.nodes[6].troops).toBe(before);
    expect(said).toEqual([]);
  });

  it('a wave waits for the battle at its starting node', () => {
    const { g, run } = underAttack(8);
    const script = [{ at: 60, wave: { from: 6, to: 3, troops: 25 } }];
    const wave = new CampaignRun(null, { ...run.mission, script }, g, () => {});
    const mine = () => g.columns.filter((c) => c.owner === 1 && c.from === 6).length;
    wave.update(g, true);
    expect(mine()).toBe(0);
    finish(g);
    wave.update(g, true);
    expect(mine()).toBe(1);
  });
});

describe('battle input', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** A battle view on a stand-in page: just enough to send it pointer events. */
  function view() {
    const on: Record<string, (e: unknown) => void> = {};
    const element = (el = ''): Record<string, unknown> => ({
      dataset: { el },
      classList: { add() {}, remove() {}, toggle() {} },
      addEventListener() {},
      getContext: () => ({}),
    });
    const listen = (type: string, fn: (e: unknown) => void) => (on[type] = fn);
    const canvas = { ...element(), addEventListener: listen };
    const root = {
      ...element(),
      querySelector: () => canvas,
      querySelectorAll: () => ['leave', 'retreat', 'charge', 'others', 'lesson', 'practice'].map(element),
    };
    vi.stubGlobal('window', { addEventListener: listen, innerWidth: 1200, innerHeight: 800 });
    const state = { paused: false, scored: [] as boolean[] };
    const hooks = { isPaused: () => state.paused, onQte: (_id: number, _k: string, ok: boolean) => (state.scored.push(ok), '') };
    const bv = new BattleView(root as unknown as HTMLElement, hooks as unknown as BattleViewHooks);
    bv.battleId = 1;
    const inner = bv as unknown as { qte: Record<string, unknown> | null; mouse: { down: boolean } };
    const send = (type: string, x: number, y: number, pointerId = 1) => on[type]({ button: 0, isPrimary: pointerId === 1, pointerId, offsetX: x, offsetY: y });
    const shield = () => (inner.qte = { kind: 'shield', t: 1, x: 100, y: 100, zone: [0.5, 0.67], pressAt: null });
    const slash = () => (inner.qte = { kind: 'slash', t: 0.1, ax: 100, ay: 100, bx: 300, by: 100, grabbed: false, trail: [] });
    return { state, inner, send, shield, slash };
  }

  it('a paused war takes no presses or drags', () => {
    const { state, inner, send, shield, slash } = view();
    shield();
    state.paused = true;
    send('pointerdown', 100, 100);
    expect(inner.qte!.pressAt).toBe(null);
    expect(inner.mouse.down).toBe(false);
    state.paused = false;
    slash();
    send('pointerdown', 100, 100);
    state.paused = true;
    send('pointermove', 300, 100);
    expect(state.scored).toEqual([]);
  });

  it('letting go while paused ends the hold without scoring', () => {
    const { state, inner, send, shield, slash } = view();
    shield();
    send('pointerdown', 100, 100);
    inner.qte!.t = 1.4;
    state.paused = true;
    send('pointerup', 100, 100);
    expect(inner.qte).toMatchObject({ pressAt: null, t: 1 });
    expect(inner.mouse.down).toBe(false);
    state.paused = false;
    slash();
    send('pointerdown', 100, 100);
    state.paused = true;
    send('pointerup', 100, 100);
    expect(inner.qte!.grabbed).toBe(false);
    expect(state.scored).toEqual([]);
  });

  it('only the finger that started a hold can end it', () => {
    const { state, inner, send, shield } = view();
    shield();
    send('pointerdown', 100, 100);
    inner.qte!.t = 1 + 1.15 * 0.6;
    send('pointerup', 500, 500, 2);
    expect(state.scored).toEqual([]);
    expect(inner.mouse.down).toBe(true);
    send('pointerup', 100, 100);
    expect(state.scored).toEqual([true]);
  });

  it('a cancelled touch clears the hold without scoring', () => {
    const { state, inner, send, slash } = view();
    slash();
    send('pointerdown', 100, 100);
    send('pointercancel', 0, 0, 2);
    expect(inner.mouse.down).toBe(true);
    send('pointercancel', 0, 0);
    expect(inner.mouse.down).toBe(false);
    expect(inner.qte!.grabbed).toBe(false);
    expect(state.scored).toEqual([]);
  });
});

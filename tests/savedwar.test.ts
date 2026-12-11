import { describe, expect, it } from 'vitest';
import { aiStep, createAi } from '../src/ai';
import { CampaignRun, MISSIONS, createMissionGame } from '../src/campaign';
import { createGame, sendTroops, step, type Game } from '../src/sim';
import { generateMap } from '../src/map';
import { packAi, unpackAi } from '../src/savedwar';

/** What a reload does to the data. */
const reload = <T>(x: T): T => JSON.parse(JSON.stringify(x));

function run(g: Game, seconds: number) {
  for (let t = 0; t < seconds; t += 0.05) step(g, 0.05);
}

describe('saved war', () => {
  it('a war carries on identically after being stored and read back', () => {
    const g = createGame(generateMap(77, 10), { fog: true, commanders: ['raider', 'archer'] });
    const ai = createAi(1, 'hard', 5, true, 'aggressor');
    for (let t = 0; t < 60; t += 0.05) {
      aiStep(g, ai, 0.05);
      if (t > 10 && t < 10.04) sendTroops(g, 0, g.map.capitals[0], g.map.adj[g.map.capitals[0]][0], 20, 'assault');
      step(g, 0.05);
    }
    const copy = reload(g);
    expect(copy).toEqual(g);
    run(g, 30);
    run(copy, 30);
    expect(copy).toEqual(g);
  });

  it("the rival's mind survives, and keeps playing", () => {
    const ai = createAi(1, 'normal', 5, true, 'turtle');
    ai.abandoned.set(3, 42);
    ai.lastGainAt = 17;
    const back = createAi(1, 'normal', 5, true, 'turtle');
    unpackAi(back, reload(packAi(ai)));
    expect(back.abandoned.get(3)).toBe(42);
    expect(back.lastGainAt).toBe(17);
    expect(back.rng()).toBeGreaterThanOrEqual(0);
  });

  it('a mission keeps its stars progress and does not replay scripted waves', () => {
    const m = MISSIONS[2];
    const g = createMissionGame(m, 'archer');
    const a = new CampaignRun(null, m, g, () => {});
    a.noteQte('shield', true);
    g.time = 70;
    a.update(g, true);
    const g2 = reload(g);
    const said: string[] = [];
    const b = new CampaignRun(null, m, g2, (t) => said.push(t));
    b.restore(reload(a.snapshot()));
    const columns = g2.columns.length;
    b.update(g2, true);
    expect(g2.columns.length).toBe(columns);
    expect(said).toEqual([]);
    expect(b.stats.hits.shield).toBe(1);
  });
});

import { beforeAll, describe, expect, it } from 'vitest';
import { PERSONALITIES, type Personality } from '../src/ai';
import { MISSIONS } from '../src/campaign';
import { face } from '../src/faces';
import { MAX_WAITING, NewsFeed, type News } from '../src/news';
import { createGame, sendTroops, step } from '../src/sim';
import { Tutorial, setupTutorialGame, tutorialMap } from '../src/tutorial';

const el = () => ({ className: '', innerHTML: '', appendChild() {}, addEventListener() {}, remove() {}, classList: { add() {}, toggle() {} } });
beforeAll(() => {
  Object.assign(globalThis, { document: { createElement: el }, matchMedia: () => ({ matches: false }) });
});
const item = (html: string, rank: number, stay = 3): News => ({ html, rank, stay, tone: '' });

describe('war news', () => {
  it('shows one line at a time, the most important first', () => {
    const f = new NewsFeed();
    f.add(item('talk', 0));
    f.add(item('captured', 1));
    f.add(item('lost', 3));
    const seen: string[] = [];
    for (let t = 0; t < 12; t += 0.1) if (f.update(0.1) && f.current) seen.push(f.current.html);
    expect(seen).toEqual(['lost', 'captured', 'talk']);
    expect(f.current).toBeNull();
  });

  it('answers a click at once, and drops small talk when there is too much to say', () => {
    const f = new NewsFeed();
    f.add(item('attack', 2));
    f.update(0.1);
    f.add(item('No troops', 9));
    expect(f.current?.html).toBe('No troops');
    for (let i = 0; i < 5; i++) f.add(item(`fall ${i}`, 3));
    f.add(item('talk', 0));
    const seen: string[] = [];
    for (let t = 0; t < 30; t += 0.1) if (f.update(0.1) && f.current) seen.push(f.current.html);
    expect(seen.length).toBe(MAX_WAITING);
    expect(seen).not.toContain('talk');
  });
});

describe('rivals', () => {
  it('each has a different face, three moods and last words', () => {
    const all = Object.keys(PERSONALITIES) as Personality[];
    const faces = new Set(all.flatMap((p) => (['calm', 'glad', 'cross'] as const).map((m) => face(p, m))));
    expect(faces.size).toBe(all.length * 3);
    for (const p of all) expect(PERSONALITIES[p].last.won && PERSONALITIES[p].last.beaten).toBeTruthy();
    for (const m of MISSIONS) expect(face(m.rival)).toContain('<svg');
  });
});

describe('saving the first war', () => {
  it('carries on at the same lesson after a reload, without repeating the scripted attack', () => {
    const g = createGame(tutorialMap(), { noClock: true });
    setupTutorialGame(g);
    const view = { bvOpen: false, bvBattleId: null };
    const a = new Tutorial(null, () => {});
    sendTroops(g, 0, 0, 1, 30, 'assault');
    // Straight to the enemy's attack.
    a.index = 5;
    a.update(g, view);
    a.update(g, view);
    const marching = g.columns.filter((c) => c.owner === 1).length;
    expect(marching).toBeGreaterThan(0);
    const [g2, s] = JSON.parse(JSON.stringify([g, a.snapshot()])) as [typeof g, ReturnType<Tutorial['snapshot']>];
    const b = new Tutorial(null, () => {});
    b.restore(s);
    b.update(g2, view);
    expect(b.index).toBe(a.index);
    expect(b.aiActive).toBe(true);
    expect(g2.columns.filter((c) => c.owner === 1).length).toBe(marching);
    for (let t = 0; t < 5; t += 0.05) (step(g, 0.05), step(g2, 0.05));
    expect(g2).toEqual(g);
  });
});

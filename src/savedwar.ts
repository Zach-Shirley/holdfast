import type { AiState, Difficulty, Personality } from './ai';
import type { CampaignRun } from './campaign';
import type { DailySpec } from './daily';
import type { CommanderId, Game } from './sim';
import type { Tutorial } from './tutorial';

/**
 * The war in progress, kept in the browser so closing or reloading the page doesn't lose it.
 * The game itself is plain data; the rival's mind is stored without its random generator.
 */
export interface SavedWar {
  v: 1;
  game: Game;
  ai: Omit<AiState, 'rng' | 'abandoned'> & { abandoned: [number, number][] };
  rival: Personality;
  missionId: string | null;
  campaign: ReturnType<CampaignRun['snapshot']> | null;
  daily: DailySpec | null;
  commander: CommanderId;
  nodes: number;
  seed: number;
  difficulty: Difficulty;
  fog: 'off' | 'on';
  /** The Rival setting (it may be Random); `rival` is the one actually being fought. */
  rivalPick: Personality | 'random';
  /** The first war's lessons, if this is the first war. */
  lesson?: ReturnType<Tutorial['snapshot']> | null;
}

const KEY = 'holdfast.war.v1';

export function saveWar(war: SavedWar) {
  try {
    localStorage.setItem(KEY, JSON.stringify(war));
  } catch {
    // Storage full or blocked: the war just won't survive a reload.
  }
}

export function clearWar() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}

export function loadWar(): SavedWar | null {
  try {
    const war = JSON.parse(localStorage.getItem(KEY) ?? 'null') as SavedWar | null;
    const ok = war?.v === 1 && war.game?.winner === null && Array.isArray(war.game.nodes) && Array.isArray(war.game.map?.nodes) && !!war.ai;
    return ok ? war : null;
  } catch {
    return null;
  }
}

export function packAi(ai: AiState): SavedWar['ai'] {
  const { rng: _rng, abandoned, ...rest } = ai;
  return { ...rest, abandoned: [...abandoned] };
}

/** Put a stored mind back into a freshly made AI (which keeps its own random generator). */
export function unpackAi(ai: AiState, saved: SavedWar['ai']) {
  Object.assign(ai, saved, { abandoned: new Map(saved.abandoned) });
}

/** What happened in the war, told one line at a time in one place, so messages never cover each other. */
export interface News {
  html: string;
  tone: '' | 'good' | 'bad' | 'rival';
  /** Higher goes first: 3 a stronghold lost, 2 an attack, 1 other news and the rival talking, 0 small things. 9 answers something you just did. */
  rank: number;
  stay: number;
}

export const MAX_WAITING = 3;

export class NewsFeed {
  current: News | null = null;
  private left = 0;
  private waiting: News[] = [];

  add(n: News) {
    // An answer to your own click shows at once. Anything it interrupts early goes back in the line.
    if (n.rank === 9) {
      if (this.current && this.current.rank < 9 && this.left > this.current.stay * 0.6) this.waiting.unshift(this.current);
      this.current = n;
      this.left = n.stay;
    } else {
      const at = this.waiting.findIndex((w) => w.rank < n.rank);
      this.waiting.splice(at < 0 ? this.waiting.length : at, 0, n);
    }
    this.waiting.length = Math.min(this.waiting.length, MAX_WAITING);
  }

  /** Moves on by `dt` seconds. True when the line on screen has changed. */
  update(dt: number): boolean {
    const was = this.current;
    this.left -= dt;
    // With more news waiting, a line may leave a little early.
    if (this.current && this.left > (this.waiting.length ? this.current.stay * 0.3 : 0)) return false;
    this.current = this.waiting.shift() ?? null;
    this.left = this.current?.stay ?? 0;
    return was !== this.current;
  }

  clear() {
    this.current = null;
    this.waiting = [];
    this.left = 0;
  }
}

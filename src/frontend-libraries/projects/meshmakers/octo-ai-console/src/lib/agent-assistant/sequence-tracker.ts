/**
 * Remembers which stream sequences of one conversation were applied, so every event is taken
 * exactly once, also when a replayed event arrives after a newer live one.
 *
 * `watermark` is the highest sequence up to which every event was applied (or was already known
 * when the tracker was created); it is the value to re-subscribe with. Sequences above it that
 * were applied out of order are kept in a set until the gap below them closes.
 */
export class SequenceTracker {
  private _watermark: number;
  private readonly applied = new Set<number>();

  constructor(lastSeenSequence = 0) {
    this._watermark = lastSeenSequence;
  }

  get watermark(): number {
    return this._watermark;
  }

  /** True when the sequence was not applied yet; it counts as applied from now on. */
  accept(sequence: number): boolean {
    if (!Number.isFinite(sequence) || sequence <= this._watermark || this.applied.has(sequence)) {
      return false;
    }
    this.applied.add(sequence);
    if (this.applied.size > SequenceTracker.maxPending) {
      // A gap that never closes (events the service no longer holds): give it up.
      this._watermark = Math.min(...this.applied) - 1;
    }
    while (this.applied.delete(this._watermark + 1)) {
      this._watermark++;
    }
    return true;
  }

  /** Out-of-order sequences kept at most before the lowest gap is given up. */
  static readonly maxPending = 1000;
}

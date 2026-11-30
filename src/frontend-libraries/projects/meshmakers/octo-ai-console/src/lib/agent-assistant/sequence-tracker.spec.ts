import { SequenceTracker } from './sequence-tracker';

describe('SequenceTracker', () => {
  it('takes every sequence above the start once', () => {
    const tracker = new SequenceTracker(2);

    expect(tracker.accept(2)).toBe(false);
    expect(tracker.accept(3)).toBe(true);
    expect(tracker.accept(3)).toBe(false);
    expect(tracker.watermark).toBe(3);
  });

  it('takes a lower sequence that arrives after a higher one, and moves the watermark only over closed gaps', () => {
    const tracker = new SequenceTracker();
    expect(tracker.accept(1)).toBe(true);
    expect(tracker.accept(4)).toBe(true);
    expect(tracker.watermark).toBe(1);

    expect(tracker.accept(3)).toBe(true);
    expect(tracker.accept(2)).toBe(true);
    expect(tracker.watermark).toBe(4);
    expect([1, 2, 3, 4].some(sequence => tracker.accept(sequence))).toBe(false);
  });

  it('gives up a gap that never closes instead of holding sequences without end', () => {
    const tracker = new SequenceTracker();
    for (let sequence = 2; sequence <= SequenceTracker.maxPending + 2; sequence++) {
      tracker.accept(sequence);
    }

    expect(tracker.watermark).toBe(SequenceTracker.maxPending + 2);
    expect(tracker.accept(1)).toBe(false);
  });

  it('ignores a sequence that is not a number', () => {
    expect(new SequenceTracker().accept(Number.NaN)).toBe(false);
  });
});

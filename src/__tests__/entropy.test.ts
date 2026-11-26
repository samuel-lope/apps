import { describe, expect, it } from 'vitest';
import {
  TARGET_ENTROPY_SAMPLES,
  createEntropyCollector,
  deriveEntropySeed,
  recordEntropyPoint,
  sha256HexFallback,
} from '../apps/codegen/entropy';

describe('Mouse entropy collector', () => {
  it('rejects constant-velocity straight-line movement and never reaches 100%', () => {
    const collector = createEntropyCollector();
    let lastResult = recordEntropyPoint(collector, 0, 100, 0);
    expect(lastResult.sampleCount).toBe(0);

    // First movement establishes initial vector
    lastResult = recordEntropyPoint(collector, 20, 100, 20);
    expect(lastResult.accepted).toBe(true);
    expect(lastResult.sampleCount).toBe(1);

    // Subsequent constant-velocity horizontal moves should all be rejected
    for (let i = 2; i <= 250; i++) {
      lastResult = recordEntropyPoint(collector, i * 20, 100, i * 20);
      expect(lastResult.accepted).toBe(false);
    }

    expect(lastResult.completed).toBe(false);
    expect(lastResult.sampleCount).toBe(1);
    expect(lastResult.progress).toBeLessThan(100);
  });

  it('ignores tiny jitter (< 8px) and ultra-fast duplicate events (< 16ms)', () => {
    const collector = createEntropyCollector();
    recordEntropyPoint(collector, 100, 100, 100);

    const tooClose = recordEntropyPoint(collector, 104, 103, 130);
    expect(tooClose.accepted).toBe(false);

    const tooFast = recordEntropyPoint(collector, 150, 140, 108);
    expect(tooFast.accepted).toBe(false);
    expect(collector.samples).toHaveLength(0);
  });

  it('reaches 100% only after collecting target varied movements', () => {
    const collector = createEntropyCollector();
    let t = 0;
    recordEntropyPoint(collector, 200, 200, t);

    let last = { accepted: false, completed: false, progress: 0, sampleCount: 0 };
    for (let i = 1; i <= TARGET_ENTROPY_SAMPLES; i++) {
      t += 25 + (i % 7) * 4;
      const angle = i * 0.75;
      const radius = 25 + (i % 5) * 8;
      const x = 200 + Math.cos(angle) * radius;
      const y = 200 + Math.sin(angle) * radius;
      last = recordEntropyPoint(collector, x, y, t);
    }

    expect(last.completed).toBe(true);
    expect(last.progress).toBe(100);
    expect(last.sampleCount).toBe(TARGET_ENTROPY_SAMPLES);
  });

  it('produces valid 64-char SHA-256 hex seeds and matches FIPS 180-4 test vector', async () => {
    const abcDigest = sha256HexFallback(new TextEncoder().encode('abc'));
    expect(abcDigest).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

    const c1 = createEntropyCollector();
    const c2 = createEntropyCollector();
    recordEntropyPoint(c1, 0, 0, 0);
    recordEntropyPoint(c2, 0, 0, 0);
    recordEntropyPoint(c1, 25, 10, 25);
    recordEntropyPoint(c2, 40, 35, 30);

    const fixedSalt = new Uint8Array(16).fill(7);
    const s1 = await deriveEntropySeed(c1.samples, fixedSalt);
    const s2 = await deriveEntropySeed(c2.samples, fixedSalt);

    expect(s1).toMatch(/^[0-9a-f]{64}$/);
    expect(s2).toMatch(/^[0-9a-f]{64}$/);
    expect(s1).not.toBe(s2);
  });
});

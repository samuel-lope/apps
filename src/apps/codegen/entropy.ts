export const TARGET_ENTROPY_SAMPLES = 120;
export const MIN_DISTANCE_PX = 8;
export const MIN_INTERVAL_MS = 16;
export const MIN_ANGLE_CHANGE_RAD = 0.12;
export const MIN_SPEED_RATIO_CHANGE = 0.35;

export interface EntropySample {
  x: number;
  y: number;
  dx: number;
  dy: number;
  dt: number;
  angle: number;
}

export interface EntropyCollectorState {
  samples: EntropySample[];
  anchor: { x: number; y: number; time: number } | null;
  lastVector: { angle: number; speed: number } | null;
}

export interface RecordEntropyResult {
  accepted: boolean;
  completed: boolean;
  progress: number;
  sampleCount: number;
}

export function createEntropyCollector(): EntropyCollectorState {
  return {
    samples: [],
    anchor: null,
    lastVector: null,
  };
}

export function recordEntropyPoint(
  state: EntropyCollectorState,
  x: number,
  y: number,
  timeMs: number,
  targetSamples = TARGET_ENTROPY_SAMPLES,
): RecordEntropyResult {
  if (state.samples.length >= targetSamples) {
    return {
      accepted: false,
      completed: true,
      progress: 100,
      sampleCount: state.samples.length,
    };
  }

  if (!state.anchor) {
    state.anchor = { x, y, time: timeMs };
    return { accepted: false, completed: false, progress: 0, sampleCount: 0 };
  }

  const dx = x - state.anchor.x;
  const dy = y - state.anchor.y;
  const dist = Math.hypot(dx, dy);
  const dt = timeMs - state.anchor.time;

  if (dt < MIN_INTERVAL_MS || dist < MIN_DISTANCE_PX) {
    return {
      accepted: false,
      completed: false,
      progress: Math.min(100, Math.floor((state.samples.length / targetSamples) * 100)),
      sampleCount: state.samples.length,
    };
  }

  const angle = Math.atan2(dy, dx);
  const speed = dist / dt;

  if (state.lastVector) {
    const rawDiff = Math.abs(angle - state.lastVector.angle);
    const angleDiff = Math.min(rawDiff, Math.PI * 2 - rawDiff);
    const speedChange =
      state.lastVector.speed > 0
        ? Math.abs(speed - state.lastVector.speed) / state.lastVector.speed
        : 1;

    if (angleDiff < MIN_ANGLE_CHANGE_RAD && speedChange < MIN_SPEED_RATIO_CHANGE) {
      // Advance anchor so curved movements accumulate local deltas without letting straight lines pass.
      state.anchor = { x, y, time: timeMs };
      return {
        accepted: false,
        completed: false,
        progress: Math.min(100, Math.floor((state.samples.length / targetSamples) * 100)),
        sampleCount: state.samples.length,
      };
    }
  }

  state.samples.push({
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
    dx: Math.round(dx * 100) / 100,
    dy: Math.round(dy * 100) / 100,
    dt: Math.round(dt * 1000) / 1000,
    angle: Math.round(angle * 10000) / 10000,
  });

  state.anchor = { x, y, time: timeMs };
  state.lastVector = { angle, speed };

  const sampleCount = state.samples.length;
  const completed = sampleCount >= targetSamples;
  const progress = completed ? 100 : Math.min(99, Math.floor((sampleCount / targetSamples) * 100));

  return {
    accepted: true,
    completed,
    progress,
    sampleCount,
  };
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function sha256HexFallback(input: Uint8Array): string {
  const bitLen = input.length * 8;
  const paddedLen = Math.ceil((input.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(input);
  padded[input.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) {
    outView.setUint32(i * 4, h[i], false);
  }
  return bytesToHex(out);
}

export async function deriveEntropySeed(
  samples: EntropySample[],
  saltBytes?: Uint8Array,
): Promise<string> {
  const salt = saltBytes ?? crypto.getRandomValues(new Uint8Array(16));
  const payload = JSON.stringify({
    salt: bytesToHex(salt),
    samples: samples.map((s) => [s.x, s.y, s.dx, s.dy, s.dt, s.angle]),
  });
  const encoded = new TextEncoder().encode(payload);

  if (globalThis.crypto?.subtle?.digest) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    return bytesToHex(new Uint8Array(digest));
  }

  return sha256HexFallback(encoded);
}

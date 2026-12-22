import { InstancedBufferAttribute } from "three";
import { VOCAB, type Atlas } from "./words";

/** World units: the screen is 10 tall at z = 0. */
export type Formation = {
  place: InstancedBufferAttribute; // x, y, z, height
  rect: InstancedBufferAttribute;
  turn: InstancedBufferAttribute;
  width: number; // how much room the shape needs, for fitting narrow screens
  sway: number; // how far it turns in 3D
  animate?: (t: number) => void;
};

const TAU = Math.PI * 2;
const rnd = (a = 1, b?: number) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const wrap = (v: number, n: number) => ((v % n) + n) % n;

class Sheet {
  p: Float32Array; r: Float32Array; t: Float32Array;
  i = 0;
  n: number;
  atlas: Atlas;
  constructor(n: number, atlas: Atlas) {
    this.n = n;
    this.atlas = atlas;
    this.p = new Float32Array(n * 4);
    this.r = new Float32Array(n * 4);
    this.t = new Float32Array(n);
  }
  put(word: string, x: number, y: number, z: number, h: number, turn = 0) {
    if (this.i >= this.n) return;
    this.r.set(this.atlas.rect.get(word)!, this.i * 4);
    this.move(this.i++, x, y, z, h, turn);
  }
  move(i: number, x: number, y: number, z: number, h: number, turn = 0) {
    const k = i * 4;
    this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z; this.p[k + 3] = h;
    this.t[i] = turn;
  }
  wide(word: string, h: number) {
    const r = this.atlas.rect.get(word)!;
    return (r[2] / r[3]) * h;
  }
  /** Words this shape does not need wait, invisible, on top of ones it does. */
  done(width: number, sway: number, animate?: (t: number) => void): Formation {
    const used = Math.max(1, this.i);
    for (let i = used; i < this.n; i++) {
      const s = i % used;
      this.p.copyWithin(i * 4, s * 4, s * 4 + 3);
      this.p[i * 4 + 3] = 0;
      this.r.copyWithin(i * 4, s * 4, s * 4 + 4);
    }
    const place = new InstancedBufferAttribute(this.p, 4);
    const turn = new InstancedBufferAttribute(this.t, 1);
    return {
      place, turn, width, sway, rect: new InstancedBufferAttribute(this.r, 4),
      animate: animate && ((t) => { animate(t); place.needsUpdate = turn.needsUpdate = true; }),
    };
  }
}

function stem(s: Sheet, from: [number, number], bend: [number, number], to: [number, number], h: number) {
  const steps = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / (h * 0.62));
  for (let i = 0; i < steps; i++) {
    const u = i / steps, v = 1 - u;
    const x = v * v * from[0] + 2 * v * u * bend[0] + u * u * to[0];
    const y = v * v * from[1] + 2 * v * u * bend[1] + u * u * to[1];
    s.put(pick(VOCAB.stem), x + rnd(-0.07, 0.07), y, rnd(-0.1, 0.1), h);
  }
}

function flower(n: number, atlas: Atlas) {
  const s = new Sheet(n, atlas);
  const cx = 0.1, cy = 1.2;
  stem(s, [-1.5, -5.6], [-0.9, -2], [cx - 0.1, cy - 0.6], 0.25);
  stem(s, [-1.02, -2.9], [0.9, -3.0], [2.45, -1.7], 0.22);
  const words: { x: number; y: number; z: number; h: number; u: number; word: string }[] = [];
  const rows = new Map<number, [number, number][]>();
  // Typeset the petals: words sit on shared lines and may only just touch.
  const set = (x: number, y: number, z: number, h: number, u: number, word: string) => {
    const row = Math.round(y / 0.158), half = s.wide(word, h) / 2;
    const line = rows.get(row) ?? [];
    if (line.some(([a, b]) => x + half > a + 0.05 && x - half < b - 0.05)) return;
    line.push([x - half, x + half]);
    rows.set(row, line);
    words.push({ x, y: row * 0.158, z, h, u, word });
  };
  for (let i = 0; i < 60; i++) {
    const u = Math.random(), w = Math.sin(Math.PI * u) * 0.34 * rnd(-1, 1);
    set(2.1 + u * 1.5 - w * 0.6, -3.1 + u * 1.5 + w * 0.8, 0.1, 0.2, 0, pick(VOCAB.stem));
  }
  const petals = 7;
  for (let i = 0; i < 9000; i++) {
    const k = i % petals;
    const a = (k / petals) * TAU + 0.35; // the light petals in FIELD share these angles
    const len = 2.95 + Math.sin(k * 3.7) * 0.5;
    const u = Math.random();
    const side = rnd(-1, 1);
    const w = 0.8 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.88 + 0.06)), 0.8) * side;
    const r = 0.3 + u * len;
    const curl = 0.35 * u * u * Math.sin(k * 2.3);
    const x = Math.cos(a + curl) * r - Math.sin(a + curl) * w;
    const y = Math.sin(a + curl) * r + Math.cos(a + curl) * w;
    set(x, y * 0.88, 1.5 * Math.sin(u * 2.3) - 1.1 * u - 0.5 * w * w, rnd(0.17, 0.225), u, pick(VOCAB.flower));
  }
  words.sort((a, b) => a.u - b.u);
  for (const w of words) s.put(w.word, cx + w.x, cy + w.y, w.z, w.h);
  return s.done(7.4, 0.42);
}

/** Traces the pen strokes of the sketch: each word lies along the line it sits on. */
async function portrait(n: number, atlas: Atlas, src: string) {
  const s = new Sheet(n, atlas);
  const img = new Image();
  // Not decode(): that stalls for as long as the tab is in the background.
  await new Promise((ok, fail) => { img.onload = ok; img.onerror = fail; img.src = src; });
  const W = 382, H = Math.round((W * img.height) / img.width);
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, W, H);
  const px = ctx.getImageData(0, 0, W, H).data;
  const lit = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && (px[(y * W + x) * 4 + 3] * px[(y * W + x) * 4]) / 255 > 90;
  const pts: [number, number][] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (lit(x, y)) pts.push([x, y]);
  const unit = 9.3 / (H * 0.72);
  const taken = new Map<number, [number, number][]>(); // coarse grid, to space words out along the strokes
  const gap = 0.1 / unit;
  for (let i = 0; i < 14000 && pts.length; i++) {
    const [x, y] = pick(pts);
    const cell = Math.floor(x / 20) + Math.floor(y / 20) * 1000;
    if ([-1001, -1000, -999, -1, 0, 1, 999, 1000, 1001].some((o) => taken.get(cell + o)?.some(([a, b]) => (a - x) ** 2 + (b - y) ** 2 < gap * gap))) continue;
    taken.set(cell, [...(taken.get(cell) ?? []), [x, y]]);
    let sx = 0, sy = 0, m = 0, xx = 0, xy = 0, yy = 0;
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      if (!lit(x + dx, y + dy)) continue;
      m++; sx += dx; sy += dy; xx += dx * dx; xy += dx * dy; yy += dy * dy;
    }
    xx = xx / m - (sx / m) ** 2; yy = yy / m - (sy / m) ** 2; xy = xy / m - (sx * sy) / (m * m);
    let turn = -0.5 * Math.atan2(2 * xy, xx - yy);
    if (turn > Math.PI / 2) turn -= Math.PI;
    // Pull towards the middle of the stroke so lines stay thin.
    const gx = x + (sx / m) * 0.7, gy = y + (sy / m) * 0.7;
    // Shrink the word to the stroke it lies on, so short marks like the eyes stay sharp.
    const reach = (dir: number) => { let d = 0; while (d < 34 && lit(Math.round(gx + Math.cos(turn) * d * dir), Math.round(gy - Math.sin(turn) * d * dir))) d++; return d; };
    const room = (reach(1) + reach(-1)) * unit * 1.15;
    const word = [0, 1, 2].map(() => pick(VOCAB.portrait)).sort((a, b) => s.wide(a, 1) - s.wide(b, 1))[0];
    const h = Math.max(0.055, Math.min(rnd(0.1, 0.13), room / s.wide(word, 1)));
    s.put(word, (gx - W * 0.49) * unit, (H * 0.49 - gy) * unit, rnd(-0.15, 0.15), h, turn);
  }
  return s.done(6.8, 0.26);
}

/** Passages spiralling in towards the few that get cited. */
function galaxy(n: number, atlas: Atlas) {
  const s = new Sheet(n, atlas);
  const core = 30, count = Math.min(n, 860);
  const seed = Array.from({ length: count }, (_, i) => ({ u: Math.random(), arm: i % 3, spread: rnd(-1, 1) * Math.random(), lift: rnd(-1, 1) * Math.random() }));
  for (let i = 0; i < count; i++) s.put(pick(i < core ? VOCAB.cite : VOCAB.gaminai), 0, 0, 0, 0.1);
  const tilt = 1.02, ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(-0.4), sr = Math.sin(-0.4);
  return s.done(8.4, 0.3, (t) => {
    for (let i = 0; i < count; i++) {
      const d = seed[i];
      let r: number, a: number, h: number, lift: number;
      if (i < core) {
        r = 0.95 * Math.sqrt(i / core); a = i * 2.39996 + t * 0.2; h = 0.32; lift = d.lift * 0.3;
      } else {
        const u = wrap(d.u - t * 0.012, 1);
        r = 1.0 + 4.3 * Math.pow(u, 0.8);
        a = (d.arm / 3) * TAU + Math.log(r) * 2.3 + d.spread * (0.95 - 0.3 * u) + t * 0.05;
        h = (0.17 + 0.05 * d.lift) * Math.min(1, u * 14, (1 - u) * 14);
        lift = d.lift * 0.4;
      }
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y = lift * ct + z * st * 0.62;
      s.move(i, x * cr - y * sr, x * sr + y * cr, z * ct + lift, h);
    }
  });
}

/** Live voice levels, 0..1 per band. Filled by the microphone while someone is speaking. */
export const voice = { on: false, bands: new Float32Array(32) };

/** Swar means a musical note, so the waveform is built from sa re ga ma pa dha ni. */
function wave(n: number, atlas: Atlas) {
  const s = new Sheet(n, atlas);
  const rows = 17, bars = Math.min(76, Math.floor(n / rows)), span = 0.235 * bars;
  const level = new Float32Array(bars);
  const own = Float32Array.from({ length: bars }, () => rnd(0.35, 1));
  for (let b = 0; b < bars; b++) for (let r = 0; r < rows; r++) s.put(VOCAB.swar[(b + (r % 2) * 7) % 14], 0, 0, 0, 0.2);
  let then = 0;
  return s.done(9.5, 0.2, (t) => {
    const ease = 1 - Math.exp(-Math.min(0.25, Math.max(0, t - then)) * 11);
    then = t;
    for (let b = 0; b < bars; b++) {
      const u = b / (bars - 1), x = (u - 0.5) * span, bell = Math.exp(-((u - 0.5) ** 2) * 8);
      let goal: number;
      if (voice.on) {
        goal = 0.06 + 1.45 * voice.bands[Math.min(31, Math.floor(Math.abs(u - 0.5) * 2 * 31))] * (0.35 + 0.65 * bell);
      } else {
        const phrase = 0.62 + 0.38 * Math.sin(t * 0.9) * Math.sin(t * 0.37 + 1);
        goal = 0.08 + 2.3 * bell * phrase * own[b] * (0.35 + 0.65 * Math.abs(Math.sin(u * 19 + t * 1.6) * 0.6 + Math.sin(u * 47 - t * 2.3) * 0.4));
      }
      level[b] += (goal - level[b]) * ease;
      for (let r = 0; r < rows; r++) {
        const v = (r / (rows - 1)) * 2 - 1;
        s.move(b * rows + r, x, v * level[b], Math.sin(u * 7 + t * 0.4) * 0.8, 0.2);
      }
    }
  });
}

/** A focus timer. Each second of the minute lights one spoke of words. */
function dial(n: number, atlas: Atlas) {
  const s = new Sheet(n, atlas);
  const spokes = 60, start = 2.45;
  const spot: { k: number; from: number; half: number }[] = [];
  for (let k = 0; k < spokes; k++) {
    let at = 0;
    for (let j = 0; at < 1.25 && j < 4; j++) {
      const word = VOCAB.focus[(k * 4 + j * 3 + (k % 3)) % VOCAB.focus.length], w = s.wide(word, 0.2);
      s.put(word, 0, 0, 0, 0.2);
      spot.push({ k, from: at, half: w / 2 });
      at += w * 0.94;
    }
  }
  return s.done(8.4, 0.34, (t) => {
    const sec = t % 60;
    for (let i = 0; i < spot.length; i++) {
      const { k, from, half } = spot[i];
      const a = Math.PI / 2 - (k / spokes) * TAU;
      const lit = Math.min(1, Math.max(0, sec - k)), size = 0.45 + 0.55 * lit;
      const r = start + (from + half) * size;
      s.move(i, Math.cos(a) * r, Math.sin(a) * r, 0.3 * lit * Math.sin(from * 2), 0.2 * size, a + (Math.cos(a) < 0 ? Math.PI : 0));
    }
  });
}

/** The RunAway stickman, on forward kinematics like the original, crossing a field of words. */
function runner(n: number, atlas: Atlas) {
  const s = new Sheet(n, atlas);
  // Words laid end to end along each bone.
  const lengths = [2.9, 1.6, 1, 1.05, 1, 1.05, 0.72, 0.7, 0.72, 0.7];
  const joint: { limb: number; u: number; j: number }[] = [];
  lengths.forEach((len, limb) => {
    const each = Math.max(2, Math.round(len / 0.3));
    for (let i = 0; i < each; i++) joint.push({ limb, u: (i + 0.5) / each, j: 0 });
  });
  for (let i = 0; i < joint.length; i++) s.put(pick(VOCAB.run), 0, 0, 0, 0.2);
  const field = Math.min(n - joint.length, 760);
  const blade = Array.from({ length: field }, () => ({ x: rnd(-12, 12), z: rnd(-4, 2.2), up: rnd(-0.6, 0.95), lean: rnd(-0.35, 0.2), h: rnd(0.17, 0.27) }));
  for (let i = 0; i < field; i++) s.put(pick(VOCAB.grass), 0, 0, 0, 0.1);

  type P = [number, number];
  const step = (p: P, a: number, l: number): P => [p[0] + Math.sin(a) * l, p[1] - Math.cos(a) * l];
  return s.done(6.5, 0.12, (t) => {
    const w = t * 7.2;
    const hip: P = [0, -0.35 + 0.13 * Math.abs(Math.sin(w))];
    const neck: P = [hip[0] + 0.38, hip[1] + 1.55];
    const sh: P = [neck[0], neck[1] - 0.15];
    const leg = (o: number): [P, P] => { const a = Math.sin(w + o) * 0.95 + 0.15, knee = step(hip, a, 1.0); return [knee, step(knee, a - 0.4 - Math.max(0, Math.cos(w + o)), 1.05)]; };
    const arm = (o: number): [P, P] => { const a = Math.sin(w + o) * 0.9, elbow = step(sh, a, 0.72); return [elbow, step(elbow, a + 1.35, 0.7)]; };
    const [k1, f1] = leg(0), [k2, f2] = leg(Math.PI), [e1, h1] = arm(Math.PI), [e2, h2] = arm(0);
    const bones: [P, P][] = [[hip, neck], [hip, k1], [k1, f1], [hip, k2], [k2, f2], [sh, e1], [e1, h1], [sh, e2], [e2, h2]];
    for (let i = 0; i < joint.length; i++) {
      const d = joint[i];
      if (d.limb === 0) {
        const a = d.u * TAU, r = 0.46;
        s.move(i, neck[0] + 0.2 + Math.cos(a) * r, neck[1] + 0.56 + Math.sin(a) * r, 0, 0.29, a + Math.PI / 2 + (Math.sin(a) > 0 ? Math.PI : 0));
      } else {
        const [a, b] = bones[d.limb - 1];
        const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
        let turn = Math.atan2(dy, dx);
        if (Math.abs(turn) > Math.PI / 2) turn += Math.PI;
        s.move(i, a[0] + dx * d.u - (dy / l) * d.j, a[1] + dy * d.u + (dx / l) * d.j, 0, 0.33, turn);
      }
    }
    for (let i = 0; i < field; i++) {
      const d = blade[i];
      const x = wrap(d.x - t * (1.5 + d.z * 0.15) + 12, 24) - 12;
      const bend = d.lean + 0.12 * Math.sin(t * 1.4 + x * 0.8);
      s.move(joint.length + i, x, -3.6 - d.z * 0.3 + d.up, d.z, d.h, Math.PI / 2 - bend);
    }
  });
}

/** A strip of film winding through the frame: genres for pictures, squares for sprocket holes. */
function film(n: number, atlas: Atlas) {
  const s = new Sheet(n, atlas);
  const len = 26, lanes = 7, frames = 12, frame = len / frames;
  const spot: { l: number; v: number; h: number }[] = [];
  for (let i = 0; i < 88; i++) for (const v of [-1, 1]) { s.put("■", 0, 0, 0, 0.1); spot.push({ l: (i / 88) * len, v, h: 0.26 }); }
  for (let f = 0; f < frames; f++) for (let lane = 0; lane < lanes; lane++) {
    let at = 0.16;
    for (let j = 0; at < frame - 0.55 && j < 4; j++) {
      const word = pick(VOCAB.film), w = s.wide(word, 0.235) / 0.86;
      s.put(word, 0, 0, 0, 0.1);
      spot.push({ l: f * frame + at + w / 2, v: (lane / (lanes - 1) - 0.5) * 1.5, h: 0.235 });
      at += w + 0.05;
    }
  }
  return s.done(9, 0.16, (t) => {
    for (let i = 0; i < spot.length; i++) {
      const l = wrap(spot[i].l + t * 0.4, len) - len / 2;
      const a = l * 0.4;
      const slope = Math.atan2(1.7 * 0.4 * Math.cos(a), 0.74);
      const v = spot[i].v * 1.1 * (0.5 + 0.5 * Math.abs(Math.cos(a * 0.8 + 0.6)));
      s.move(i, l * 0.74 - Math.sin(slope) * v, 1.7 * Math.sin(a) + Math.cos(slope) * v, Math.sin(a * 0.8 + 0.6) * 1.5, spot[i].h, slope);
    }
  });
}

/** Spare, slow and far away, so the work history stays readable. */
function dust(n: number, atlas: Atlas) {
  const s = new Sheet(n, atlas);
  const seed = Array.from({ length: 150 }, () => ({ x: rnd(-13, 13), y: rnd(-8, 8), z: rnd(-8, -4), v: rnd(0.05, 0.2) }));
  for (let i = 0; i < seed.length; i++) s.put(pick(VOCAB.flower), 0, 0, 0, 0.13);
  return s.done(10, 0.2, (t) => {
    seed.forEach((d, i) => s.move(i, d.x, wrap(d.y - t * d.v + 8, 16) - 8, d.z, 0.24));
  });
}

/** A dandelion of greetings. Some always leave. */
function dandelion(n: number, atlas: Atlas) {
  const s = new Sheet(n, atlas);
  const cy = 1.1, R = 2.3;
  stem(s, [-0.9, -5.6], [-0.5, -2], [0, cy - 0.4], 0.23);
  const from = s.i, count = Math.min(n - from, 720);
  const seed = Array.from({ length: count }, (_, i) => {
    const y = 1 - 2 * ((i + 0.5) / count), a = i * 2.39996, q = Math.sqrt(1 - y * y);
    return { x: Math.cos(a) * q, y, z: Math.sin(a) * q, r: i % 4 === 0 ? rnd(0.3, 0.8) : rnd(0.94, 1.1), life: Math.random(), away: i % 9 === 0 };
  });
  for (let i = 0; i < count; i++) s.put(pick(VOCAB.hello), 0, 0, 0, 0.1);
  return s.done(6.6, 0.5, (t) => {
    for (let i = 0; i < count; i++) {
      const d = seed[i];
      let x = d.x * R * d.r, y = cy + d.y * R * d.r, z = d.z * R * d.r, h = 0.185;
      let turn = Math.atan2(d.y, d.x);
      if (Math.abs(turn) > Math.PI / 2) turn += Math.PI;
      if (d.away) {
        const u = wrap(d.life + t * 0.035, 1), go = Math.max(0, u - 0.25) / 0.75;
        x += go * go * 7; y += go * 1.6 + Math.sin(go * 9 + d.life * 20) * 0.35 * go; z += go * 1.5;
        h *= Math.min(1, (1 - go) * 4, u * 10); turn += go * 1.5;
      }
      s.move(from + i, x, y, z, h, turn);
    }
  });
}

/** In page order, matching MOODS and the [data-scene] sections. */
export async function buildFormations(n: number, atlas: Atlas): Promise<Formation[]> {
  return [
    flower(n, atlas),
    await portrait(n, atlas, "/sketch.webp"),
    galaxy(n, atlas), wave(n, atlas), dial(n, atlas), runner(n, atlas), film(n, atlas), dust(n, atlas), dandelion(n, atlas),
  ];
}

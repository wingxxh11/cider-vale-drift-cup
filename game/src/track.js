// Track geometry: a closed Catmull-Rom centreline sampled into segments,
// plus the dirt shortcut lane. Progress along the lap is arc length `s`.
export const ROAD_HALF = 78;   // half width of the tarmac
export const CUT_HALF = 46;    // half width of the shortcut dirt lane
const SAMPLES_PER_POINT = 42;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(def) {
  const pts = def.points, n = pts.length, samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_POINT; j++) {
      const [x, y] = catmull(p0, p1, p2, p3, j / SAMPLES_PER_POINT);
      samples.push({ x, y, s: 0, angle: 0, curve: 0 });
    }
  }
  let length = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i], b = samples[(i + 1) % samples.length];
    a.s = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  for (let i = 0; i < samples.length; i++) {
    const prev = samples[(i - 6 + samples.length) % samples.length];
    const next = samples[(i + 6) % samples.length];
    let d = next.angle - prev.angle;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    samples[i].curve = d; // signed bend over the next stretch, for AI braking
  }
  // Shortcut: quadratic bezier from cut.from to cut.to, bowed off the racing line.
  const a = pointAt(samples, length, def.cut.from * length);
  const b = pointAt(samples, length, def.cut.to * length);
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const dx = b.x - a.x, dy = b.y - a.y, dl = Math.hypot(dx, dy) || 1;
  const cx = mx + (-dy / dl) * def.cut.bow, cy = my + (dx / dl) * def.cut.bow;
  const cutSamples = [];
  for (let i = 0; i <= 60; i++) {
    const t = i / 60, u = 1 - t;
    cutSamples.push({
      x: u * u * a.x + 2 * u * t * cx + t * t * b.x,
      y: u * u * a.y + 2 * u * t * cy + t * t * b.y,
      // progress maps linearly between the two gates, so the cut truly gains
      s: (def.cut.from + (def.cut.to - def.cut.from) * t) * length,
      t,
    });
  }
  return { def, samples, length, cutSamples, cutFrom: def.cut.from * length, cutTo: def.cut.to * length };
}

export function pointAt(samples, length, s) {
  const wrapped = ((s % length) + length) % length;
  let lo = 0, hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].s <= wrapped) lo = mid; else hi = mid - 1;
  }
  const a = samples[lo], b = samples[(lo + 1) % samples.length];
  const segLen = ((b.s - a.s) + length) % length || 1;
  const t = (wrapped - a.s) / segLen;
  return {
    x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t,
    angle: a.angle, curve: a.curve, index: lo,
  };
}

// Nearest centreline sample near a hint index (karts move continuously).
export function nearestOnTrack(track, x, y, hint = 0, window = 90) {
  const samples = track.samples, n = samples.length;
  let best = null, bestD2 = Infinity;
  for (let k = -window; k <= window; k++) {
    const i = ((hint + k) % n + n) % n;
    const p = samples[i];
    const d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d2 < bestD2) { bestD2 = d2; best = { ...p, index: i, dist: Math.sqrt(d2) }; }
  }
  return best;
}

export function nearestOnCut(track, x, y) {
  let best = null, bestD2 = Infinity;
  for (const p of track.cutSamples) {
    const d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d2 < bestD2) { bestD2 = d2; best = { ...p, dist: Math.sqrt(d2) }; }
  }
  return best;
}

// Surface under a point: "road" | "cut" (dirt shortcut) | "grass".
export function surfaceAt(track, x, y, hint) {
  const road = nearestOnTrack(track, x, y, hint);
  if (road.dist <= ROAD_HALF) return { kind: "road", s: road.s, index: road.index, dist: road.dist };
  const cut = nearestOnCut(track, x, y);
  if (cut.dist <= CUT_HALF) return { kind: "cut", s: cut.s, index: road.index, dist: cut.dist };
  // Off track: keep whichever progress is nearer so positions stay honest.
  const useCut = cut.dist < road.dist;
  return { kind: "grass", s: useCut ? cut.s : road.s, index: road.index, dist: Math.min(road.dist, cut.dist) };
}

export function gridSlot(track, slot) {
  // Two columns behind the start line, player starts 4th: someone to chase.
  const row = Math.floor(slot / 2), col = slot % 2;
  const s = track.length - 70 - row * 86;
  const p = pointAt(track.samples, track.length, s);
  const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
  const off = col === 0 ? -34 : 34;
  return { x: p.x + nx * off, y: p.y + ny * off, angle: p.angle, s, progress: s - track.length };
}

// Kart physics: arcade velocity model with grip, drift charge tiers,
// boost, off-track drag and one-spin hits. Pure step function, no DOM.
import { TUNING } from "./config.js";
import { surfaceAt } from "./track.js";

export function makeKart(racer, slot, start) {
  return {
    racer, slot, x: start.x, y: start.y, angle: start.angle,
    vx: 0, vy: 0, speed: 0, steerVis: 0,
    hint: 0, s: start.s, lap: 1, progress: start.progress ?? 0, // grid sits behind line
    surface: "road", drifting: false, driftDir: 0, driftTime: 0, driftTier: 0,
    boostTime: 0, spinTime: 0, spinDir: 1, shield: false, item: null,
    magnetTime: 0, finished: false, finishTime: null, bestLap: null,
    lapStart: 0, skid: [], smoke: 0, offroad: false, wrongWay: false,
    lastS: start.s, place: slot + 1, itemCooldown: 0,
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// input: {steer:-1..1, throttle:bool, brake:bool, drift:bool}
export function stepKart(kart, input, track, dt, events) {
  const T = TUNING;
  const surf = surfaceAt(track, kart.x, kart.y, kart.hint);
  kart.surface = surf.kind;
  kart.hint = surf.index;
  kart.offroad = surf.kind === "grass";
  updateProgress(kart, surf.s, track);

  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let fSpeed = kart.vx * fx + kart.vy * fy;
  let lSpeed = -kart.vx * fy + kart.vy * fx;

  if (kart.spinTime > 0) {
    kart.spinTime -= dt;
    kart.angle += kart.spinDir * 9.5 * dt * Math.max(0.25, kart.spinTime / T.spinTime);
    fSpeed *= Math.exp(-2.6 * dt);
    lSpeed *= Math.exp(-2.6 * dt);
    kart.drifting = false; kart.driftTime = 0; kart.driftTier = 0;
  } else {
    const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && fSpeed > 150;
    if (wantDrift && !kart.drifting) {
      kart.drifting = true;
      kart.driftDir = Math.sign(input.steer);
      kart.driftTime = 0;
    }
    if (kart.drifting) {
      if (!input.drift || fSpeed < 90) {
        // Release: pay out the charged tier as boost.
        if (kart.driftTier > 0) {
          kart.boostTime = Math.max(kart.boostTime, T.driftBoostTime[kart.driftTier - 1]);
          events.push({ type: "driftBoost", kart, tier: kart.driftTier });
        }
        kart.drifting = false; kart.driftTime = 0; kart.driftTier = 0;
      } else {
        kart.driftTime += dt;
        kart.driftTier = kart.driftTime >= T.driftChargeTime[1] ? 2
          : kart.driftTime >= T.driftChargeTime[0] ? 1 : 0;
        kart.smoke = 1;
      }
    }
    const steerAuthority = clamp(Math.abs(fSpeed) / 130, 0, 1) * (fSpeed < 0 ? -1 : 1);
    const turn = kart.drifting
      ? kart.driftDir * 1.55 + input.steer * 0.75
      : input.steer * T.steerRate;
    kart.angle += turn * steerAuthority * dt * (kart.drifting ? 0.92 : 1);
    kart.steerVis += ((kart.drifting ? kart.driftDir : input.steer) - kart.steerVis) * Math.min(1, dt * 10);

    const boosting = kart.boostTime > 0 || kart.magnetTime > 0;
    if (kart.boostTime > 0) kart.boostTime -= dt;
    if (kart.magnetTime > 0) kart.magnetTime -= dt;
    let top = boosting ? T.boostSpeed : T.maxSpeed;
    if (kart.offroad && !boosting) top = T.offroadSpeed;
    if (surf.kind === "cut" && !boosting) top = Math.min(top, 302); // dirt lane is slower per metre
    if (input.throttle) fSpeed += T.accel * dt * (boosting ? 1.5 : 1);
    else fSpeed -= 120 * dt;
    if (input.brake) fSpeed -= (fSpeed > 12 ? T.brake : T.accel * 0.7) * dt;
    if (kart.offroad) fSpeed -= fSpeed * 1.15 * dt;
    fSpeed = clamp(fSpeed, -T.reverseSpeed, top + (fSpeed > top ? -260 * dt : 0));
    if (fSpeed > top) fSpeed = Math.max(top, fSpeed - 300 * dt);
  }

  const grip = kart.drifting ? T.driftGrip : T.grip;
  lSpeed *= Math.exp(-grip * dt);
  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  kart.vx = nfx * fSpeed - nfy * lSpeed;
  kart.vy = nfy * fSpeed + nfx * lSpeed;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.speed = fSpeed;
  if (kart.itemCooldown > 0) kart.itemCooldown -= dt;
  return kart;
}

function updateProgress(kart, s, track) {
  const L = track.length;
  let delta = s - kart.lastS;
  if (delta > L / 2) delta -= L;       // crossed the line backwards
  if (delta < -L / 2) delta += L;      // crossed the line forwards
  kart.progress += delta;
  kart.lastS = s;
  kart.s = s;
  kart.wrongWay = delta < -2.2 && Math.abs(kart.speed) > 60;
  const lapNow = Math.floor(kart.progress / L) + 1;
  if (lapNow > kart.lap) kart.lap = lapNow;
}

// Kart-to-kart bumps: soft separation, faster kart keeps its line.
export function collideKarts(karts) {
  const R = TUNING.kartRadius * 2;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > R * R || d2 === 0) continue;
      const d = Math.sqrt(d2), push = (R - d) / 2, ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      if (rel < 0) {
        a.vx += ux * rel * 0.42; a.vy += uy * rel * 0.42;
        b.vx -= ux * rel * 0.42; b.vy -= uy * rel * 0.42;
      }
    }
  }
}

// A hit spins the kart exactly once; a bubble shield eats it instead.
export function hitKart(kart, events, source) {
  if (kart.finished || kart.spinTime > 0) return false;
  if (kart.shield) {
    kart.shield = false;
    events.push({ type: "shieldBlock", kart, source });
    return false;
  }
  kart.spinTime = TUNING.spinTime;
  kart.spinDir = kart.slot % 2 === 0 ? 1 : -1;
  kart.boostTime = 0;
  events.push({ type: "spin", kart, source });
  return true;
}

export function rankKarts(karts) {
  const order = [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((k, i) => { k.place = i + 1; });
  return order;
}

// Rival drivers: follow a racing line with per-driver lane offsets,
// brake for curvature, take the orchard cut sometimes, use items.
import { pointAt } from "./track.js";

export function makeDriver(rng, skill) {
  return {
    lane: (rng() - 0.5) * 74,
    laneTimer: rng() * 4,
    aggression: 0.85 + rng() * 0.3,
    skill,
    takesCut: rng() < 0.45,
    itemTimer: 1 + rng() * 3,
    wobble: rng() * Math.PI * 2,
    rng,
  };
}

const wrapAngle = (a) => {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
};

// Returns the same input shape the player's keyboard produces.
export function driveAI(kart, driver, track, dt, raceTime, playerProgress) {
  driver.laneTimer -= dt;
  if (driver.laneTimer <= 0) {
    driver.laneTimer = 2.5 + driver.rng() * 3;
    driver.lane = (driver.rng() - 0.5) * 84;
  }
  // On the cut, aim along the dirt lane instead of the tarmac.
  let target;
  const onCut = kart.surface === "cut" ||
    (driver.takesCut && kart.s > track.cutFrom - 280 && kart.s < track.cutTo - 40 && kart.progress > 0);
  if (onCut) {
    const ahead = track.cutSamples.find((p) => p.s > kart.s + 150) || track.cutSamples.at(-1);
    target = ahead;
  } else {
    const lookAhead = 130 + Math.abs(kart.speed) * 0.55;
    const p = pointAt(track.samples, track.length, kart.s + lookAhead);
    const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
    // Racing line: swing wide before a bend, clip the apex inside it.
    const apex = -Math.sign(p.curve) * Math.min(46, Math.abs(p.curve) * 90);
    target = { x: p.x + nx * (driver.lane * 0.45 + apex), y: p.y + ny * (driver.lane * 0.45 + apex), curve: p.curve };
  }
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = wrapAngle(want - kart.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.1));
  const bend = Math.abs(target.curve ?? 0);
  // Mild rubber-banding keeps the pack honest without teleporting anyone.
  const gap = (playerProgress - kart.progress) / track.length;
  const rubber = Math.max(-0.045, Math.min(0.06, gap * 0.09));
  const cornerSpeed = 330 * driver.skill * driver.aggression * (1 + rubber) *
    (bend > 0.55 ? 0.62 : bend > 0.3 ? 0.78 : 1);
  const throttle = kart.speed < cornerSpeed;
  const brake = kart.speed > cornerSpeed + 55 && bend > 0.4;
  const drift = bend > 0.5 && kart.speed > 210 && Math.abs(diff) > 0.32;
  return { steer, throttle, brake, drift, useItem: false };
}

export function aiWantsItem(kart, driver, dt) {
  if (!kart.item) return false;
  driver.itemTimer -= dt;
  if (driver.itemTimer > 0) return false;
  driver.itemTimer = 2 + driver.rng() * 3.5;
  if (kart.item === "hay") return kart.place <= 3;
  if (kart.item === "shield") return true;
  return kart.place > 1;
}

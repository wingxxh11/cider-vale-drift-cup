// Item boxes, boost pads, dropped hay and homing apple rockets.
// Boxes deal from the comeback table by current position.
import { ITEM_TABLE, TUNING } from "./config.js";
import { pointAt } from "./track.js";
import { hitKart } from "./physics.js";

export function makePickups(track) {
  const boxes = [];
  for (const frac of track.def.boxes) {
    for (const off of [-44, 0, 44]) {
      const p = pointAt(track.samples, track.length, frac * track.length);
      boxes.push({
        x: p.x - Math.sin(p.angle) * off, y: p.y + Math.cos(p.angle) * off,
        s: frac * track.length, active: true, respawn: 0, spin: off,
      });
    }
  }
  const pads = track.def.pads.map((frac) => {
    const p = pointAt(track.samples, track.length, frac * track.length);
    return { x: p.x, y: p.y, angle: p.angle, s: frac * track.length };
  });
  return { boxes, pads, hazards: [], rockets: [] };
}

export function dealItem(place, rng) {
  const row = ITEM_TABLE[Math.max(0, Math.min(7, place - 1))];
  return row[Math.floor(rng() * row.length)];
}

export function useItem(kart, world, events) {
  if (!kart.item || kart.spinTime > 0 || kart.finished) return false;
  const item = kart.item;
  kart.item = null;
  if (item === "cider") {
    kart.boostTime = Math.max(kart.boostTime, 1.6);
    events.push({ type: "boost", kart, source: "cider" });
  } else if (item === "shield") {
    kart.shield = true;
    events.push({ type: "shieldUp", kart });
  } else if (item === "magnet") {
    kart.magnetTime = 2.6;
    events.push({ type: "magnet", kart });
  } else if (item === "hay") {
    world.pickups.hazards.push({
      x: kart.x - Math.cos(kart.angle) * 34, y: kart.y - Math.sin(kart.angle) * 34,
      owner: kart, age: 0,
    });
    events.push({ type: "hayDrop", kart });
  } else if (item === "rocket") {
    const ahead = world.karts
      .filter((k) => k !== kart && !k.finished && k.progress > kart.progress)
      .sort((a, b) => a.progress - b.progress)[0] || null;
    world.pickups.rockets.push({
      x: kart.x + Math.cos(kart.angle) * 30, y: kart.y + Math.sin(kart.angle) * 30,
      angle: kart.angle, speed: 520, target: ahead, owner: kart, life: 6,
    });
    events.push({ type: "rocketFire", kart, target: ahead });
  }
  return true;
}

export function stepPickups(world, dt, rng, events) {
  const { boxes, pads, hazards, rockets } = world.pickups;
  for (const box of boxes) {
    if (!box.active) {
      box.respawn -= dt;
      if (box.respawn <= 0) box.active = true;
      continue;
    }
    for (const kart of world.karts) {
      if (kart.item || kart.finished) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 34) {
        kart.item = dealItem(kart.place, rng);
        box.active = false;
        box.respawn = 6;
        events.push({ type: "pickup", kart, item: kart.item });
        break;
      }
    }
  }
  for (const pad of pads) {
    for (const kart of world.karts) {
      if (kart.finished || kart.spinTime > 0) continue;
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 52 && kart.boostTime < 0.55) {
        kart.boostTime = 0.85;
        events.push({ type: "boost", kart, source: "pad" });
      }
    }
  }
  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i];
    h.age += dt;
    if (h.age > 25) { hazards.splice(i, 1); continue; }
    for (const kart of world.karts) {
      if (kart === h.owner && h.age < 1.2) continue;
      if (Math.hypot(kart.x - h.x, kart.y - h.y) < TUNING.kartRadius + 15) {
        if (hitKart(kart, events, "hay")) hazards.splice(i, 1);
        else if (kart.shield === false) hazards.splice(i, 1);
        break;
      }
    }
  }
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.life -= dt;
    if (r.life <= 0) { rockets.splice(i, 1); continue; }
    if (r.target && !r.target.finished) {
      const want = Math.atan2(r.target.y - r.y, r.target.x - r.x);
      let d = want - r.angle;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      r.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, d));
    }
    r.x += Math.cos(r.angle) * r.speed * dt;
    r.y += Math.sin(r.angle) * r.speed * dt;
    for (const kart of world.karts) {
      if (kart === r.owner) continue;
      if (Math.hypot(kart.x - r.x, kart.y - r.y) < TUNING.kartRadius + 12) {
        hitKart(kart, events, "rocket");
        rockets.splice(i, 1);
        break;
      }
    }
  }
}

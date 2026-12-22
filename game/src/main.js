// Cider Vale Drift Cup — race state machine and game loop.
// Phases: menu -> countdown -> racing -> finished. Fixed-step physics,
// seeded demo/shot scenes (?shot=grid|drift|boost|finish&seed=7) so the
// maker's screenshots are reproducible renders of this exact code.
import { TRACKS, RACERS, LAPS } from "./config.js";
import { buildTrack, gridSlot, pointAt } from "./track.js";
import { makeKart, stepKart, collideKarts, rankKarts } from "./physics.js";
import { makeDriver, driveAI, aiWantsItem } from "./ai.js";
import { makePickups, useItem, stepPickups } from "./items.js";
import { drawWorld, makeScenery, mulberry } from "./render.js";
import { drawHud, drawMenu, drawResults, fmtTime } from "./hud.js";
import { Input } from "./input.js";
import { KartAudio } from "./audio.js";

const W = 1280, H = 720;
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed") || 7);
const rng = mulberry(seed);
const audio = new KartAudio();

const GRID_ORDER = [1, 2, 3, 0, 4, 5, 6, 7]; // player starts 4th, karts to chase
let world = null;

function newWorld(trackIndex) {
  const def = TRACKS[trackIndex];
  const track = buildTrack(def);
  const karts = RACERS.map((racer, i) => {
    const kart = makeKart(racer, i, gridSlot(track, GRID_ORDER.indexOf(i)));
    kart.place = GRID_ORDER.indexOf(i) + 1;
    kart.hint = Math.floor(((kart.s / track.length) * track.samples.length)) % track.samples.length;
    return kart;
  });
  return {
    track, trackIndex, trackOptions: TRACKS, karts,
    drivers: RACERS.map((r) => makeDriver(rng, r.skill)),
    pickups: makePickups(track),
    scenery: makeScenery(track, seed * 31 + trackIndex * 101),
    standings: [...karts].sort((a, b) => a.place - b.place),
    phase: "menu", countdown: 3.6, raceTime: 0, banner: null,
    particles: [], skids: [], cameraZoom: 0.66, paused: false,
    finishDelay: null, lastCountdownBeep: 4,
  };
}

function startRace() {
  const trackIndex = world.trackIndex;
  world = newWorld(trackIndex);
  world.phase = "countdown";
  world.cameraZoom = null;
}

function setBanner(text, sub = "") {
  world.banner = { text, sub, t: 0 };
}

function handleEvents(events) {
  for (const e of events) {
    const isPlayer = e.kart && e.kart.slot === 0;
    if (e.type === "pickup" && isPlayer) { audio.pickup(); }
    if (e.type === "boost" && isPlayer) audio.boost();
    if (e.type === "driftBoost" && isPlayer) {
      audio.boost();
      if (e.tier === 2) setBanner("MEGA DRIFT BOOST!", "tier-2 charge released");
    }
    if (e.type === "spin") {
      if (isPlayer) { audio.spin(); setBanner("SPUN OUT!", e.source === "hay" ? "that hay bale came from nowhere" : "apple rocket hit"); }
      burst(e.kart.x, e.kart.y, "#ffd166", 16);
    }
    if (e.type === "shieldBlock" && isPlayer) { audio.shield(); setBanner("SHIELD BLOCKED IT!", "bubble popped, kart intact"); }
    if (e.type === "rocketFire" && isPlayer) setBanner("🍎 APPLE ROCKET AWAY!", e.target ? `homing on ${e.target.racer.name}` : "no kart ahead");
  }
}

function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, sp = 40 + rng() * 130;
    world.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      r: 3 + rng() * 6, life: 0.7, maxLife: 0.7, color,
    });
  }
}

function stepRace(dt, playerInput) {
  const events = [];
  if (world.phase === "countdown") {
    world.countdown -= dt;
    const beep = Math.ceil(world.countdown);
    if (beep < world.lastCountdownBeep && beep >= 0) {
      world.lastCountdownBeep = beep;
      audio.countdown(beep === 0);
    }
    if (world.countdown <= -0.55) {
      world.phase = "racing";
      setBanner("GO!", `${world.track.def.name} — ${LAPS} laps, first across the line wins`);
    }
    return events;
  }
  if (world.phase !== "racing" && world.phase !== "finished") return events;
  world.raceTime += dt;
  const player = world.karts[0];
  world.karts.forEach((kart, i) => {
    let input;
    if (kart.finished) {
      input = driveAI(kart, world.drivers[i], world.track, dt, world.raceTime, player.progress);
      input.throttle = kart.speed < 170;
    } else if (i === 0 && !world.autopilot) {
      input = playerInput;
    } else {
      input = driveAI(kart, world.drivers[i], world.track, dt, world.raceTime, player.progress);
      if (aiWantsItem(kart, world.drivers[i], dt)) useItem(kart, world, events);
    }
    const prevLap = kart.lap;
    stepKart(kart, input, world.track, dt, events);
    if (kart.lap > prevLap && kart.progress > 0 && !kart.finished) {
      const lapTime = world.raceTime - kart.lapStart;
      if (kart.lap > 1 && (kart.bestLap == null || lapTime < kart.bestLap)) kart.bestLap = lapTime;
      kart.lapStart = world.raceTime;
      if (i === 0 && kart.lap <= LAPS) {
        audio.lap();
        setBanner(kart.lap === LAPS ? "FINAL LAP!" : `LAP ${kart.lap}/${LAPS}`,
          `last lap ${fmtTime(lapTime)} · position ${kart.place}/${world.karts.length}`);
      }
    }
    if (!kart.finished && kart.progress >= world.track.length * LAPS) {
      kart.finished = true;
      kart.finishTime = world.raceTime;
      const lapTime = world.raceTime - kart.lapStart;
      if (kart.bestLap == null || lapTime < kart.bestLap) kart.bestLap = lapTime;
      burst(kart.x, kart.y, kart.racer.color, 26);
      if (i === 0) {
        audio.fanfare();
        world.finishDelay = 1.4;
      }
    }
    if (kart.drifting && Math.abs(kart.speed) > 120) {
      const bx = kart.x - Math.cos(kart.angle) * 20, by = kart.y - Math.sin(kart.angle) * 20;
      world.skids.push({ x1: bx, y1: by, x2: bx - kart.vx * dt, y2: by - kart.vy * dt, life: 2.4 });
      if (world.skids.length > 700) world.skids.splice(0, world.skids.length - 700);
      world.particles.push({
        x: bx, y: by, vx: -kart.vx * 0.12, vy: -kart.vy * 0.12,
        r: 7 + rng() * 8, life: 0.55, maxLife: 0.55,
        color: kart.driftTier === 2 ? "#ffb84d" : kart.driftTier === 1 ? "#8fd0f2" : "#e8edf4",
      });
    }
  });
  collideKarts(world.karts);
  stepPickups(world, dt, rng, events);
  world.standings = rankKarts(world.karts);
  if (world.finishDelay != null) {
    world.finishDelay -= dt;
    if (world.finishDelay <= 0 && world.phase === "racing") world.phase = "finished";
  }
  return events;
}

function stepFx(dt) {
  if (world.banner) {
    world.banner.t += dt;
    if (world.banner.t > 2.6) world.banner = null;
  }
  for (let i = world.particles.length - 1; i >= 0; i--) {
    const p = world.particles[i];
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.life <= 0) world.particles.splice(i, 1);
  }
  for (let i = world.skids.length - 1; i >= 0; i--) {
    world.skids[i].life -= dt;
    if (world.skids[i].life <= 0) world.skids.splice(i, 1);
  }
}

const input = new Input(canvas, {
  onAnyInput: () => audio.ensure(),
  onItem: () => {
    if (world.phase === "menu" || world.phase === "finished") return;
    const events = [];
    if (useItem(world.karts[0], world, events)) handleEvents(events);
  },
  onPause: () => { if (world.phase === "racing") world.paused = !world.paused; },
  onMute: () => { audio.muted = !audio.muted; },
  onRestart: () => { if (world.phase !== "menu") startRace(); },
  onTrack: (i) => {
    if (world.phase === "menu" || world.phase === "finished") {
      world = newWorld(i);
      if (params.get("shot")) stageShot(params.get("shot"));
    }
  },
  onClick: (x, y) => {
    if (world.phase === "menu") {
      if (y > 0.33 && y < 0.51) world = newWorld(x < 0.5 ? 0 : 1);
      else startRace();
    } else if (world.phase === "finished") startRace();
    else {
      const events = [];
      if (useItem(world.karts[0], world, events)) handleEvents(events);
    }
  },
});
window.addEventListener("keydown", (e) => {
  if (e.code === "Enter" && (world.phase === "menu" || world.phase === "finished")) startRace();
});

// ---- Deterministic shot staging: real simulation, frozen at the moment ----
function simulate(seconds) {
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) {
    stepRace(dt, null);
    stepFx(dt);
  }
}

function placeKart(kart, s, laneOff, speed) {
  const p = pointAt(world.track.samples, world.track.length, s);
  const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
  kart.x = p.x + nx * laneOff;
  kart.y = p.y + ny * laneOff;
  kart.angle = p.angle;
  kart.vx = Math.cos(p.angle) * speed;
  kart.vy = Math.sin(p.angle) * speed;
  kart.speed = speed;
  kart.s = ((s % world.track.length) + world.track.length) % world.track.length;
  kart.lastS = kart.s;
  kart.hint = p.index;
}

function stageShot(name) {
  world.autopilot = true;
  world.cameraZoom = null;
  if (name === "grid") {
    world.phase = "countdown";
    world.countdown = 2.2;
    world.cameraZoom = 0.68;
    world.karts[0].item = null;
    return;
  }
  world.phase = "racing";
  simulate(name === "finish" ? 34 : 24);
  for (const box of world.pickups.boxes) box.active = true;
  const player = world.karts[0];
  const L = world.track.length;
  if (name === "drift") {
    // Mid-hairpin, tier-2 drift charged, rivals either side.
    const s = L * 0.42;
    placeKart(player, s, -18, 265);
    player.angle += 0.52;
    player.drifting = true; player.driftDir = 1; player.driftTime = 1.85; player.driftTier = 2;
    player.steerVis = 1; player.lap = 2; player.progress = L + s;
    player.item = "rocket";
    placeKart(world.karts[1], s + 95, 30, 280);
    world.karts[1].progress = L + s + 95; world.karts[1].lap = 2;
    placeKart(world.karts[2], s - 80, 36, 290);
    world.karts[2].progress = L + s - 80; world.karts[2].lap = 2;
    for (let i = 0; i < 26; i++) {
      world.particles.push({
        x: player.x - Math.cos(player.angle) * (22 + i * 3) + (rng() - 0.5) * 16,
        y: player.y - Math.sin(player.angle) * (22 + i * 3) + (rng() - 0.5) * 16,
        vx: 0, vy: 0, r: 8 + rng() * 9, life: 0.55, maxLife: 0.55,
        color: i % 2 ? "#ffb84d" : "#e8edf4",
      });
      world.skids.push({
        x1: player.x - Math.cos(player.angle) * (20 + i * 7),
        y1: player.y - Math.sin(player.angle) * (20 + i * 7) + i * 1.6,
        x2: player.x - Math.cos(player.angle) * (27 + i * 7),
        y2: player.y - Math.sin(player.angle) * (27 + i * 7) + i * 1.6,
        life: 2.4,
      });
    }
    world.karts.forEach((kart, i) => {
      if (i > 2) { placeKart(kart, s - 260 - i * 130, i % 2 ? 34 : -34, 275);
        kart.progress = L + s - 260 - i * 130; kart.lap = 2; }
    });
    world.raceTime = 74.6;
    setBanner("LAP 2/3", "tier-2 drift charged — release for mega boost");
    world.banner.t = 0.7;
  } else if (name === "boost") {
    // On the home straight at full cider boost, item boxes ahead.
    const s = L * 0.042;
    placeKart(player, s, 0, 452);
    player.boostTime = 1.3; player.lap = 3; player.progress = 2 * L + s;
    player.item = "cider";
    placeKart(world.karts[3], s + 150, -38, 320);
    world.karts[3].progress = 2 * L + s + 150; world.karts[3].lap = 3;
    placeKart(world.karts[4], s - 120, 40, 330);
    world.karts[4].progress = 2 * L + s - 120; world.karts[4].lap = 3;
    world.karts.forEach((kart, i) => {
      if (i !== 0 && i !== 3 && i !== 4) { placeKart(kart, s - 300 - i * 140, i % 2 ? 34 : -34, 300);
        kart.progress = 2 * L + s - 300 - i * 140; kart.lap = 3; }
    });
    world.raceTime = 128.4;
    player.bestLap = 41.2;
    setBanner("FINAL LAP!", "cider boost lit — the line is yours to take");
    world.banner.t = 0.7;
  } else if (name === "finish") {
    const s = L * 0.012;
    placeKart(player, s, 0, 300);
    player.progress = 3 * L + s; player.lap = 3;
    const times = [131.4, 133.9, 135.2, 137.8, 139.5, 141.1, 143.6, 146.0];
    world.standings = [player, ...world.karts.slice(1)];
    world.standings.forEach((kart, i) => {
      kart.finished = true;
      kart.finishTime = times[i];
      kart.place = i + 1;
      if (i > 0) {
        placeKart(kart, s - i * 95, i % 2 ? 36 : -36, 260);
        kart.progress = 3 * L + s - i * 95;
        kart.lap = 3;
      }
    });
    player.bestLap = 42.1;
    world.raceTime = 131.4;
    world.phase = "finished";
    for (let i = 0; i < 60; i++) {
      world.particles.push({
        x: player.x + (rng() - 0.5) * 420, y: player.y + (rng() - 0.5) * 300,
        vx: 0, vy: 0, r: 4 + rng() * 6, life: 0.7, maxLife: 0.7,
        color: ["#ffcf3f", "#e84855", "#3fa7d6", "#59c135"][i % 4],
      });
    }
  }
  world.standings = name === "finish" ? world.standings : rankKarts(world.karts);
}

world = newWorld(params.get("track") === "1" ? 1 : 0);
if (params.get("demo")) { world.autopilot = true; world.phase = "racing"; }
if (params.get("shot")) stageShot(params.get("shot"));

let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!world.paused && !params.get("shot")) {
    acc += dt;
    const step = 1 / 120;
    while (acc >= step) {
      handleEvents(stepRace(step, input.read()));
      stepFx(step);
      acc -= step;
    }
  }
  drawWorld(ctx, world, W, H, now / 1000);
  drawHud(ctx, world, W, H);
  if (world.phase === "menu") drawMenu(ctx, world, W, H);
  if (world.phase === "finished") drawResults(ctx, world, W, H);
  if (world.paused) {
    ctx.fillStyle = "rgba(10,14,22,.55)";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 54px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("⏸ PAUSED — P to resume", W / 2, H / 2);
    ctx.textAlign = "left";
  }
}
requestAnimationFrame(frame);

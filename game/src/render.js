// World rendering: chase camera rotated to the player's heading, the
// tarmac ribbon with kerbs, the dirt cider cut, orchard scenery, item
// boxes, boost pads and detailed top-down karts. Pure canvas, no assets.
import { ROAD_HALF, CUT_HALF, pointAt } from "./track.js";

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Deterministic scenery placed clear of the road and the shortcut.
export function makeScenery(track, seed) {
  const rng = mulberry(seed);
  const items = [];
  let guard = 0;
  while (items.length < 240 && guard++ < 6000) {
    const x = (rng() - 0.5) * 2600, y = (rng() - 0.5) * 2600;
    let clear = true;
    for (let i = 0; i < track.samples.length; i += 6) {
      const p = track.samples[i];
      if ((p.x - x) ** 2 + (p.y - y) ** 2 < 150 ** 2) { clear = false; break; }
    }
    if (clear) for (const p of track.cutSamples) {
      if ((p.x - x) ** 2 + (p.y - y) ** 2 < 105 ** 2) { clear = false; break; }
    }
    if (!clear) continue;
    const roll = rng();
    items.push({
      x, y, r: 17 + rng() * 22, kind: roll < 0.72 ? "tree" : roll < 0.88 ? "hay" : "bush",
      fruit: Array.from({ length: 5 }, () => [rng() - 0.5, rng() - 0.5]),
      shade: rng(),
    });
  }
  return items;
}

export function cameraFor(world, W, H) {
  const p = world.karts[0];
  const zoom = world.cameraZoom ?? Math.max(0.78, 1.02 - Math.abs(p.speed) / 1600);
  return { x: p.x, y: p.y, angle: p.angle, zoom, W, H };
}

function applyCamera(ctx, cam) {
  ctx.translate(cam.W / 2, cam.H * 0.58);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.rotate(-cam.angle - Math.PI / 2);
  ctx.translate(-cam.x, -cam.y);
}

export function project(cam, x, y) {
  const dx = x - cam.x, dy = y - cam.y;
  const rot = -cam.angle - Math.PI / 2;
  const rx = dx * Math.cos(rot) - dy * Math.sin(rot);
  const ry = dx * Math.sin(rot) + dy * Math.cos(rot);
  return [cam.W / 2 + rx * cam.zoom, cam.H * 0.58 + ry * cam.zoom];
}

function strokePath(ctx, samples, width, style, dash = null) {
  ctx.beginPath();
  samples.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = "round";
  ctx.setLineDash(dash || []);
  ctx.stroke();
  ctx.setLineDash([]);
}

export function drawWorld(ctx, world, W, H, time) {
  const { track } = world;
  const def = track.def;
  const cam = cameraFor(world, W, H);
  ctx.fillStyle = def.grass;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  applyCamera(ctx, cam);
  // Mown stripes across the whole vale.
  ctx.fillStyle = def.grassDark;
  for (let i = -8; i < 8; i++) if (i % 2 === 0) ctx.fillRect(i * 220, -1900, 220, 3800);
  // Shortcut dirt lane under the tarmac joins.
  ctx.beginPath();
  track.cutSamples.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.lineWidth = CUT_HALF * 2 + 14; ctx.strokeStyle = "#8a6238"; ctx.lineJoin = "round"; ctx.stroke();
  ctx.lineWidth = CUT_HALF * 2; ctx.strokeStyle = def.dirt; ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = "rgba(255,244,214,.65)"; ctx.setLineDash([26, 30]); ctx.stroke(); ctx.setLineDash([]);
  // Kerbs, edges, tarmac.
  strokePath(ctx, track.samples, ROAD_HALF * 2 + 26, "#e84855", [34, 34]);
  strokePath(ctx, track.samples, ROAD_HALF * 2 + 26, "#f7f3e8", [34, 34]);
  // (second pass offset via dash phase trick below)
  ctx.save();
  ctx.beginPath();
  track.samples.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.lineWidth = ROAD_HALF * 2 + 26; ctx.strokeStyle = "#e84855";
  ctx.setLineDash([34, 34]); ctx.lineDashOffset = 34; ctx.stroke();
  ctx.restore();
  strokePath(ctx, track.samples, ROAD_HALF * 2 + 8, def.roadEdge);
  strokePath(ctx, track.samples, ROAD_HALF * 2, def.road);
  // Centre dashes.
  ctx.beginPath();
  track.samples.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.lineWidth = 5; ctx.strokeStyle = "rgba(255,255,255,.4)";
  ctx.setLineDash([30, 42]); ctx.stroke(); ctx.setLineDash([]);
  drawStartLine(ctx, track);
  drawScenery(ctx, world);
  drawCutGate(ctx, track, time);
  drawPads(ctx, world, time);
  drawBoxes(ctx, world, time);
  drawHazards(ctx, world);
  drawSkids(ctx, world);
  for (const kart of [...world.karts].sort((a, b) => a.y - b.y)) drawKart(ctx, kart, time);
  drawRockets(ctx, world);
  drawParticles(ctx, world);
  ctx.restore();
  drawNameTags(ctx, world, cam);
  return cam;
}

function drawStartLine(ctx, track) {
  const p = pointAt(track.samples, track.length, 0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const cols = 8, rows = 3, cw = (ROAD_HALF * 2) / cols, ch = 13;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    ctx.fillStyle = (r + c) % 2 ? "#14161c" : "#f7f3e8";
    ctx.fillRect(-ch * rows / 2 + r * ch, -ROAD_HALF + c * cw, ch, cw);
  }
  // Gantry posts + banner.
  ctx.fillStyle = "#5b3a1e";
  ctx.fillRect(-8, -ROAD_HALF - 34, 16, 30);
  ctx.fillRect(-8, ROAD_HALF + 4, 16, 30);
  ctx.restore();
}

function drawScenery(ctx, world) {
  const def = world.track.def;
  for (const s of world.scenery) {
    if (s.kind === "hay") {
      ctx.fillStyle = "#d9a441";
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 0.62, 0, 7); ctx.fill();
      ctx.strokeStyle = "#a97a24"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 0.4, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 0.2, 0, 7); ctx.stroke();
      continue;
    }
    ctx.fillStyle = "rgba(0,0,0,.18)";
    ctx.beginPath(); ctx.ellipse(s.x + 7, s.y + 9, s.r, s.r * 0.8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = s.kind === "bush" ? def.treeTop : def.tree;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill();
    ctx.fillStyle = def.treeTop;
    ctx.beginPath(); ctx.arc(s.x - s.r * 0.28, s.y - s.r * 0.3, s.r * 0.68, 0, 7); ctx.fill();
    ctx.fillStyle = def.fruit;
    for (const [fx, fy] of s.fruit) {
      ctx.beginPath(); ctx.arc(s.x + fx * s.r * 1.3, s.y + fy * s.r * 1.3, 3.4, 0, 7); ctx.fill();
    }
  }
  // Grandstand by the start line.
  const p = pointAt(world.track.samples, world.track.length, 60);
  const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
  ctx.save();
  ctx.translate(p.x + nx * (ROAD_HALF + 92), p.y + ny * (ROAD_HALF + 92));
  ctx.rotate(p.angle);
  ctx.fillStyle = "#7a4a21"; ctx.fillRect(-120, -34, 240, 68);
  const crowd = ["#e84855", "#ffcf3f", "#3fa7d6", "#59c135", "#ef6fb0", "#f7f3e8"];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 22; c++) {
    ctx.fillStyle = crowd[(r * 7 + c * 3) % crowd.length];
    ctx.beginPath(); ctx.arc(-108 + c * 10, -24 + r * 15, 4, 0, 7); ctx.fill();
  }
  ctx.fillStyle = "#a33b2e"; ctx.fillRect(-128, -46, 256, 14);
  ctx.restore();
}

function drawCutGate(ctx, track, time) {
  const gate = track.cutSamples[3];
  const next = track.cutSamples[8];
  const angle = Math.atan2(next.y - gate.y, next.x - gate.x);
  ctx.save();
  ctx.translate(gate.x, gate.y);
  ctx.rotate(angle);
  ctx.fillStyle = "#5b3a1e";
  ctx.fillRect(-6, -CUT_HALF - 16, 12, 26);
  ctx.fillRect(-6, CUT_HALF - 10, 12, 26);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = "#f7e8c3";
  const wob = Math.sin(time * 3) * 2;
  ctx.fillRect(-78, -CUT_HALF - 34 + wob * 0.2, 156, 30);
  ctx.fillStyle = "#7a3b12";
  ctx.font = "bold 19px system-ui, sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("🍎 CIDER CUT", 0, -CUT_HALF - 19 + wob * 0.2);
  ctx.restore();
}

function drawPads(ctx, world, time) {
  for (const pad of world.pickups.pads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const glow = 0.65 + Math.sin(time * 6) * 0.3;
    ctx.fillStyle = `rgba(64,200,255,${glow})`;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 34 - 16, -44); ctx.lineTo(i * 34 + 14, 0); ctx.lineTo(i * 34 - 16, 44);
      ctx.lineTo(i * 34 - 2, 0); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function drawBoxes(ctx, world, time) {
  for (const box of world.pickups.boxes) {
    if (!box.active) continue;
    const bob = Math.sin(time * 4 + box.spin) * 4;
    ctx.save();
    ctx.translate(box.x, box.y + bob * 0.3);
    ctx.rotate(Math.sin(time * 2.4 + box.spin) * 0.35);
    ctx.fillStyle = "rgba(255,207,63,.35)";
    ctx.beginPath(); ctx.arc(0, 0, 30 + Math.sin(time * 5 + box.spin) * 4, 0, 7); ctx.fill();
    ctx.fillStyle = "#ffcf3f";
    roundRect(ctx, -19, -19, 38, 38, 9); ctx.fill();
    ctx.strokeStyle = "#b97e10"; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.fillStyle = "#e84855";
    ctx.beginPath(); ctx.arc(0, 3, 10, 0, 7); ctx.fill();
    ctx.strokeStyle = "#2e7d32"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, -6); ctx.quadraticCurveTo(3, -14, 9, -15); ctx.stroke();
    ctx.restore();
  }
}

function drawHazards(ctx, world) {
  for (const h of world.pickups.hazards) {
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.fillStyle = "#d9a441";
    ctx.beginPath(); ctx.arc(0, 0, 17, 0, 7); ctx.fill();
    ctx.strokeStyle = "#a97a24"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 11, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, 7); ctx.stroke();
    ctx.restore();
  }
}

function drawSkids(ctx, world) {
  ctx.strokeStyle = "rgba(20,22,28,.5)";
  ctx.lineWidth = 6; ctx.lineCap = "round";
  for (const s of world.skids) {
    ctx.globalAlpha = Math.max(0, s.life / 2.4) * 0.55;
    ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawKart(ctx, kart, time) {
  const c = kart.racer;
  ctx.save();
  ctx.translate(kart.x, kart.y);
  ctx.rotate(kart.angle);
  // Shadow + boost flames.
  ctx.fillStyle = "rgba(0,0,0,.28)";
  ctx.beginPath(); ctx.ellipse(3, 5, 30, 19, 0, 0, 7); ctx.fill();
  if (kart.boostTime > 0 || kart.magnetTime > 0) {
    const flame = 38 + Math.sin(time * 42 + kart.slot) * 11;
    const grad = ctx.createLinearGradient(-26, 0, -26 - flame, 0);
    grad.addColorStop(0, "#fff3b0"); grad.addColorStop(0.45, "#ff9f2c"); grad.addColorStop(1, "rgba(232,72,85,0)");
    ctx.fillStyle = grad;
    for (const oy of [-9, 9]) {
      ctx.beginPath();
      ctx.moveTo(-24, oy - 6); ctx.lineTo(-26 - flame, oy); ctx.lineTo(-24, oy + 6);
      ctx.closePath(); ctx.fill();
    }
  }
  // Wheels (front pair steers).
  ctx.fillStyle = "#191b21";
  for (const [wx, wy, front] of [[17, -19, 1], [17, 19, 1], [-17, -20, 0], [-17, 20, 0]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(kart.steerVis * 0.42);
    roundRect(ctx, -9, -5.5, 18, 11, 4); ctx.fill();
    ctx.fillStyle = "#3c4048"; roundRect(ctx, -4, -3, 8, 6, 2); ctx.fill();
    ctx.fillStyle = "#191b21";
    ctx.restore();
  }
  // Body: nose, side pods, seat, spoiler.
  ctx.fillStyle = c.color;
  ctx.beginPath();
  ctx.moveTo(32, 0); ctx.quadraticCurveTo(26, -15, 8, -16);
  ctx.lineTo(-14, -17); ctx.quadraticCurveTo(-26, -15, -26, -6);
  ctx.lineTo(-26, 6); ctx.quadraticCurveTo(-26, 15, -14, 17);
  ctx.lineTo(8, 16); ctx.quadraticCurveTo(26, 15, 32, 0);
  ctx.fill();
  ctx.strokeStyle = c.dark; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = c.dark;
  roundRect(ctx, -30, -20, 9, 40, 3); ctx.fill();           // spoiler
  roundRect(ctx, -8, -13, 20, 26, 6); ctx.fill();           // seat tub
  ctx.fillStyle = "rgba(255,255,255,.85)";
  roundRect(ctx, 12, -7, 17, 14, 5); ctx.fill();            // nose plate
  ctx.fillStyle = "#14161c";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(String(kart.slot + 1), 20, 0.5);
  // Driver: suit, helmet with stripe and visor.
  ctx.fillStyle = c.dark;
  ctx.beginPath(); ctx.arc(-1, 0, 10.5, 0, 7); ctx.fill();
  ctx.fillStyle = c.color;
  ctx.beginPath(); ctx.arc(1, 0, 9.5, 0, 7); ctx.fill();
  ctx.strokeStyle = "rgba(20,22,28,.55)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = "#f7f3e8";
  ctx.fillRect(-7, -2.6, 17, 5.2);
  ctx.fillStyle = "#14161c";
  roundRect(ctx, 5, -6.5, 6, 13, 3); ctx.fill();            // visor
  // Steering wheel.
  ctx.strokeStyle = "#14161c"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(11, 0, 6, 0, 7); ctx.stroke();
  if (kart.shield) {
    ctx.strokeStyle = "rgba(120,220,255,.9)"; ctx.lineWidth = 3;
    ctx.fillStyle = "rgba(120,220,255,.16)";
    ctx.beginPath(); ctx.arc(0, 0, 40 + Math.sin(time * 5) * 2.5, 0, 7); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function drawRockets(ctx, world) {
  for (const r of world.pickups.rockets) {
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(r.angle);
    ctx.fillStyle = "#e84855";
    ctx.beginPath(); ctx.arc(4, 0, 11, 0, 7); ctx.fill();
    ctx.strokeStyle = "#2e7d32"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(4, -9); ctx.quadraticCurveTo(8, -17, 15, -18); ctx.stroke();
    ctx.fillStyle = "rgba(255,159,44,.85)";
    ctx.beginPath(); ctx.moveTo(-6, -6); ctx.lineTo(-24, 0); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.5;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawNameTags(ctx, world, cam) {
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (const kart of world.karts) {
    const [x, y] = project(cam, kart.x, kart.y);
    if (x < -60 || x > cam.W + 60 || y < -40 || y > cam.H + 40) continue;
    const label = kart.slot === 0 ? "▼ YOU" : kart.racer.name;
    const w = ctx.measureText(label).width + 16;
    ctx.fillStyle = kart.slot === 0 ? "#ffcf3f" : "rgba(20,22,28,.72)";
    roundRect(ctx, x - w / 2, y - 52, w, 21, 10); ctx.fill();
    ctx.fillStyle = kart.slot === 0 ? "#14161c" : "#f7f3e8";
    ctx.fillText(label, x, y - 41);
    if (kart.item) {
      ctx.font = "17px system-ui, sans-serif";
      ctx.fillText({ cider: "🍎", rocket: "🚀", hay: "🌾", magnet: "🧲", shield: "🫧" }[kart.item], x + w / 2 + 4, y - 41);
      ctx.font = "bold 13px system-ui, sans-serif";
    }
  }
}

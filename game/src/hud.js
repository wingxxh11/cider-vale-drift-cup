// Screen-space HUD: position/lap/time board, live standings, item slot,
// drift charge, minimap, countdown lights, menu and results overlays.
import { GAME_TITLE, ITEMS, LAPS } from "./config.js";
import { roundRect } from "./render.js";

export function fmtTime(sec) {
  if (sec == null || !isFinite(sec)) return "--:--.-";
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(16,20,28,${alpha})`;
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.22)"; ctx.lineWidth = 1.5; ctx.stroke();
}

export function drawHud(ctx, world, W, H) {
  const player = world.karts[0];
  // Title strip.
  panel(ctx, 16, 14, 330, 54);
  ctx.fillStyle = "#ffcf3f";
  ctx.font = "900 24px system-ui, sans-serif";
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillText(`🍎 ${GAME_TITLE}`, 30, 34);
  ctx.fillStyle = "#dfe7f2";
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.fillText(`${world.track.def.name} · ${world.track.def.tagline}`, 30, 56);

  // Right board: POS / LAP / TIME + standings.
  const bx = W - 252;
  panel(ctx, bx, 14, 236, 316);
  ctx.fillStyle = "#8fd0f2";
  ctx.font = "800 15px system-ui, sans-serif";
  ctx.fillText("POSITION", bx + 18, 38);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 54px system-ui, sans-serif";
  ctx.fillText(`${player.place}`, bx + 16, 82);
  ctx.font = "800 22px system-ui, sans-serif";
  ctx.fillStyle = "#aebdd2";
  ctx.fillText(`/ ${world.karts.length}`, bx + 62, 92);
  ctx.fillStyle = "#8fd0f2";
  ctx.font = "800 15px system-ui, sans-serif";
  ctx.fillText("LAP", bx + 128, 38);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 40px system-ui, sans-serif";
  ctx.fillText(`${Math.min(player.lap, LAPS)}/${LAPS}`, bx + 126, 76);
  ctx.fillStyle = "#dfe7f2";
  ctx.font = "700 17px ui-monospace, monospace";
  ctx.fillText(`⏱ ${fmtTime(world.raceTime)}`, bx + 18, 122);
  ctx.font = "600 13px ui-monospace, monospace";
  ctx.fillStyle = "#aebdd2";
  ctx.fillText(`best ${player.bestLap == null ? "--:--" : fmtTime(player.bestLap)}`, bx + 132, 122);
  ctx.strokeStyle = "rgba(255,255,255,.18)";
  ctx.beginPath(); ctx.moveTo(bx + 16, 140); ctx.lineTo(bx + 220, 140); ctx.stroke();
  world.standings.forEach((kart, i) => {
    const y = 162 + i * 20.5;
    if (kart.slot === 0) {
      ctx.fillStyle = "rgba(255,207,63,.2)";
      roundRect(ctx, bx + 10, y - 9, 216, 19, 6); ctx.fill();
    }
    ctx.fillStyle = kart.racer.color;
    roundRect(ctx, bx + 18, y - 6, 16, 12, 3); ctx.fill();
    ctx.fillStyle = "#f2f6fc";
    ctx.font = kart.slot === 0 ? "800 14px system-ui, sans-serif" : "600 14px system-ui, sans-serif";
    ctx.fillText(`${i + 1}. ${kart.slot === 0 ? "YOU (Pip)" : kart.racer.name}`, bx + 42, y + 1);
    ctx.textAlign = "right";
    ctx.fillStyle = "#aebdd2";
    ctx.font = "600 12px ui-monospace, monospace";
    const gap = kart.finished ? fmtTime(kart.finishTime)
      : i === 0 ? "leader" : `+${((world.standings[0].progress - kart.progress) / 300).toFixed(1)}s`;
    ctx.fillText(gap, bx + 218, y + 1);
    ctx.textAlign = "left";
  });

  drawMinimap(ctx, world, 16, H - 196, 196, 180);
  drawItemSlot(ctx, world, W, H);
  drawSpeedAndDrift(ctx, world, W, H);
  if (world.banner) drawBanner(ctx, world, W, H);
  if (world.phase === "countdown") drawCountdown(ctx, world, W, H);
  if (player.wrongWay && world.phase === "racing") {
    ctx.fillStyle = "#e84855";
    ctx.font = "900 34px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("⚠ WRONG WAY", W / 2, 120);
    ctx.textAlign = "left";
  }
  ctx.fillStyle = "rgba(16,20,28,.66)";
  roundRect(ctx, W / 2 - 330, H - 34, 660, 26, 13); ctx.fill();
  ctx.fillStyle = "#dfe7f2";
  ctx.font = "600 13.5px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("WASD / arrows drive · SHIFT drift (release for boost) · E or click item · P pause · R restart · 1/2 track", W / 2, H - 20);
  ctx.textAlign = "left";
}

function drawMinimap(ctx, world, x, y, w, h) {
  panel(ctx, x, y, w, h, 0.72);
  const samples = world.track.samples;
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const p of samples) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const scale = Math.min((w - 24) / (maxX - minX), (h - 24) / (maxY - minY));
  const ox = x + w / 2 - ((minX + maxX) / 2) * scale;
  const oy = y + h / 2 - ((minY + maxY) / 2) * scale;
  const px = (p) => [ox + p.x * scale, oy + p.y * scale];
  ctx.beginPath();
  samples.forEach((p, i) => { const [a, b] = px(p); i === 0 ? ctx.moveTo(a, b) : ctx.lineTo(a, b); });
  ctx.closePath();
  ctx.lineWidth = 9; ctx.strokeStyle = "#f7f3e8"; ctx.lineJoin = "round"; ctx.stroke();
  ctx.lineWidth = 6; ctx.strokeStyle = "#4a4f5a"; ctx.stroke();
  ctx.beginPath();
  world.track.cutSamples.forEach((p, i) => { const [a, b] = px(p); i === 0 ? ctx.moveTo(a, b) : ctx.lineTo(a, b); });
  ctx.lineWidth = 3.5; ctx.strokeStyle = "#ffb84d"; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]);
  const [sx, sy] = px(samples[0]);
  ctx.fillStyle = "#14161c"; ctx.fillRect(sx - 5, sy - 5, 10, 10);
  ctx.fillStyle = "#fff"; ctx.fillRect(sx - 5, sy - 5, 5, 5); ctx.fillRect(sx, sy, 5, 5);
  for (const kart of world.karts) {
    const [a, b] = px(kart);
    ctx.fillStyle = kart.racer.color;
    ctx.strokeStyle = kart.slot === 0 ? "#ffffff" : "rgba(0,0,0,.5)";
    ctx.lineWidth = kart.slot === 0 ? 2.5 : 1.2;
    ctx.beginPath(); ctx.arc(a, b, kart.slot === 0 ? 6 : 4.5, 0, 7); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = "#aebdd2";
  ctx.font = "700 11px system-ui, sans-serif";
  ctx.fillText("MAP · dashed = cider cut", x + 12, y + h - 10);
}

function drawItemSlot(ctx, world, W, H) {
  const player = world.karts[0];
  const x = W - 252, y = H - 128;
  panel(ctx, x, y, 236, 92, 0.82);
  ctx.fillStyle = "#8fd0f2";
  ctx.font = "800 13px system-ui, sans-serif";
  ctx.fillText("ITEM  [E]", x + 16, y + 20);
  if (player.item) {
    const item = ITEMS[player.item];
    ctx.font = "44px system-ui, sans-serif";
    ctx.fillText(item.icon, x + 14, y + 62);
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 19px system-ui, sans-serif";
    ctx.fillText(item.name, x + 72, y + 48);
    ctx.fillStyle = "#aebdd2";
    ctx.font = "600 12.5px system-ui, sans-serif";
    wrapText(ctx, item.blurb, x + 72, y + 68, 150, 15);
  } else if (player.shield) {
    ctx.font = "40px system-ui, sans-serif";
    ctx.fillText("🫧", x + 14, y + 60);
    ctx.fillStyle = "#bdeaff";
    ctx.font = "800 18px system-ui, sans-serif";
    ctx.fillText("Shield up", x + 72, y + 52);
  } else {
    ctx.fillStyle = "#5f7089";
    ctx.font = "700 16px system-ui, sans-serif";
    ctx.fillText("— drive through a 🍎 box —", x + 16, y + 58);
  }
}

function wrapText(ctx, text, x, y, maxW, lh) {
  const words = text.split(" ");
  let line = "", yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) {
      ctx.fillText(line, x, yy); line = ""; yy += lh;
    }
    line += word + " ";
  }
  ctx.fillText(line.trim(), x, yy);
}

function drawSpeedAndDrift(ctx, world, W, H) {
  const player = world.karts[0];
  const kmh = Math.round(Math.abs(player.speed) * 0.42);
  ctx.textAlign = "right";
  ctx.fillStyle = player.boostTime > 0 ? "#ffb84d" : "#ffffff";
  ctx.font = "900 40px system-ui, sans-serif";
  ctx.fillText(`${kmh}`, W - 86, H - 156);
  ctx.font = "800 15px system-ui, sans-serif";
  ctx.fillStyle = "#aebdd2";
  ctx.fillText("km/h", W - 28, H - 156);
  ctx.textAlign = "left";
  // Drift charge bar under the kart.
  if (player.drifting || player.driftTier > 0) {
    const w = 230, x = W / 2 - w / 2, y = H - 96;
    panel(ctx, x - 8, y - 24, w + 16, 46, 0.7);
    ctx.fillStyle = "#dfe7f2";
    ctx.font = "800 12.5px system-ui, sans-serif";
    ctx.fillText(player.driftTier === 2 ? "DRIFT MAX — RELEASE FOR MEGA BOOST!"
      : player.driftTier === 1 ? "DRIFT CHARGED — RELEASE FOR BOOST" : "DRIFTING…", x, y - 10);
    ctx.fillStyle = "rgba(255,255,255,.18)";
    roundRect(ctx, x, y, w, 12, 6); ctx.fill();
    const frac = Math.min(1, player.driftTime / 1.6);
    ctx.fillStyle = player.driftTier === 2 ? "#ff9f2c" : player.driftTier === 1 ? "#3fa7d6" : "#8fd0f2";
    roundRect(ctx, x, y, w * frac, 12, 6); ctx.fill();
  }
}

function drawBanner(ctx, world, W, H) {
  const { text, sub, t } = world.banner;
  const alpha = Math.min(1, t * 3, Math.max(0, (2.6 - t) * 2));
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.font = "900 58px system-ui, sans-serif";
  ctx.lineWidth = 10; ctx.strokeStyle = "rgba(16,20,28,.85)";
  ctx.strokeText(text, W / 2, 168);
  ctx.fillStyle = "#ffcf3f";
  ctx.fillText(text, W / 2, 168);
  if (sub) {
    ctx.font = "700 21px system-ui, sans-serif";
    ctx.lineWidth = 6; ctx.strokeText(sub, W / 2, 204);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(sub, W / 2, 204);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = "left";
}

function drawCountdown(ctx, world, W, H) {
  const n = Math.ceil(world.countdown);
  ctx.textAlign = "center";
  // Start lights.
  const lit = 4 - Math.max(0, Math.min(3, n));
  panel(ctx, W / 2 - 118, 92, 236, 64, 0.85);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = world.countdown <= 0 ? "#59c135" : i < lit ? "#e84855" : "#3c4048";
    ctx.beginPath(); ctx.arc(W / 2 - 84 + i * 56, 124, 21, 0, 7); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.font = "900 92px system-ui, sans-serif";
  ctx.lineWidth = 14; ctx.strokeStyle = "rgba(16,20,28,.85)";
  const label = world.countdown > 0 ? String(Math.max(1, n)) : "GO!";
  ctx.strokeText(label, W / 2, 268);
  ctx.fillStyle = world.countdown > 0 ? "#ffffff" : "#59c135";
  ctx.fillText(label, W / 2, 268);
  ctx.textAlign = "left";
}

export function drawMenu(ctx, world, W, H) {
  ctx.fillStyle = "rgba(10,14,22,.55)";
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 400, 92, 800, 500, 0.9);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffcf3f";
  ctx.font = "900 64px system-ui, sans-serif";
  ctx.fillText(`🍎 ${GAME_TITLE}`, W / 2, 168);
  ctx.fillStyle = "#dfe7f2";
  ctx.font = "600 20px system-ui, sans-serif";
  ctx.fillText("8 karts · 3 laps · drift-boost, comeback items and a shortcut through the apple rows", W / 2, 206);
  world.trackOptions.forEach((t, i) => {
    const x = W / 2 - 356 + i * 368, y = 238;
    const selected = world.trackIndex === i;
    ctx.fillStyle = selected ? "rgba(255,207,63,.18)" : "rgba(255,255,255,.06)";
    roundRect(ctx, x, y, 344, 128, 16); ctx.fill();
    ctx.strokeStyle = selected ? "#ffcf3f" : "rgba(255,255,255,.25)";
    ctx.lineWidth = selected ? 3.5 : 1.5; ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 30px system-ui, sans-serif";
    ctx.fillText(`${i + 1}. ${t.name}`, x + 172, y + 44);
    ctx.fillStyle = "#aebdd2";
    ctx.font = "600 16px system-ui, sans-serif";
    ctx.fillText(t.tagline, x + 172, y + 78);
    ctx.fillText(selected ? "▶ selected" : "press " + (i + 1), x + 172, y + 106);
  });
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 24px system-ui, sans-serif";
  ctx.fillText("Press ENTER or click to start the race", W / 2, 432);
  ctx.fillStyle = "#aebdd2";
  ctx.font = "600 17px system-ui, sans-serif";
  ctx.fillText("WASD/arrows drive · SHIFT drift, release for boost · E item · find the 🍎 CIDER CUT", W / 2, 470);
  ctx.fillText("Item boxes deal comebacks: leaders get hay, trailers get rockets.", W / 2, 500);
  ctx.fillText("Cross the chequered line first after 3 laps. Good luck, Pip!", W / 2, 530);
  ctx.textAlign = "left";
}

export function drawResults(ctx, world, W, H) {
  ctx.fillStyle = "rgba(10,14,22,.45)";
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 36, 78, 560, 540, 0.92);
  ctx.textAlign = "center";
  const player = world.karts[0];
  ctx.fillStyle = "#ffcf3f";
  ctx.font = "900 52px system-ui, sans-serif";
  ctx.fillText(player.place === 1 ? "🏆 YOU WIN!" : `🏁 FINISHED ${ordinal(player.place)}`, 316, 142);
  ctx.fillStyle = "#dfe7f2";
  ctx.font = "600 18px system-ui, sans-serif";
  ctx.fillText(`${world.track.def.name} · ${LAPS} laps · your time ${fmtTime(player.finishTime)} · best ${fmtTime(player.bestLap)}`, 316, 178);
  world.standings.forEach((kart, i) => {
    const y = 222 + i * 42;
    if (kart.slot === 0) {
      ctx.fillStyle = "rgba(255,207,63,.2)";
      roundRect(ctx, 66, y - 19, 500, 38, 10); ctx.fill();
    }
    ctx.fillStyle = i === 0 ? "#ffcf3f" : "#dfe7f2";
    ctx.font = "900 24px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`${i + 1}`, 88, y + 1);
    ctx.fillStyle = kart.racer.color;
    roundRect(ctx, 124, y - 11, 30, 22, 5); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = kart.slot === 0 ? "800 23px system-ui, sans-serif" : "600 23px system-ui, sans-serif";
    ctx.fillText(kart.slot === 0 ? "YOU (Pip)" : kart.racer.name, 168, y + 1);
    ctx.textAlign = "right";
    ctx.fillStyle = "#aebdd2";
    ctx.font = "600 19px ui-monospace, monospace";
    ctx.fillText(kart.finished ? fmtTime(kart.finishTime) : "racing…", 548, y + 1);
    ctx.textAlign = "center";
  });
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 21px system-ui, sans-serif";
  ctx.fillText("Press R or ENTER to race again · 1/2 switches track", 316, 584);
  ctx.textAlign = "left";
}

function ordinal(n) {
  return n + (["th", "st", "nd", "rd"][n % 10 > 3 || (n % 100 >= 11 && n % 100 <= 13) ? 0 : n % 10]);
}

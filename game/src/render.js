// Canvas renderer: board, terrain, wardens, panel, forecast and screens.
import { TERRAIN, ROLES, MISSIONS } from "./data.js";
import { W, H, terrainAt, living, forecast, dist } from "./engine.js";
import { tileHash } from "./rng.js";

export const L = {
  W: 1280, H: 800, BX: 26, BY: 104, TILE: 68,
  PX: 790, PW: 464, PY: 104, PH: 676,
};
export const tilePx = (x, y) => ({ x: L.BX + x * L.TILE, y: L.BY + y * L.TILE });
export const tileCenter = (x, y) => ({ x: L.BX + x * L.TILE + L.TILE / 2, y: L.BY + y * L.TILE + L.TILE / 2 });

const INK = "#f3e9d2", DIM = "#b9b3a4", GOLD = "#ffd98a", PANEL = "rgba(24,28,46,.92)";
const SERIF = "Georgia, 'Times New Roman', serif";

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(ctx, str, x, y, size, color = INK, align = "left", bold = false) {
  ctx.font = `${bold ? "bold " : ""}${size}px ${SERIF}`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "alphabetic";
  ctx.fillText(str, x, y);
}
function wrap(ctx, str, x, y, maxW, size, color = DIM, lineH = null) {
  ctx.font = `${size}px ${SERIF}`;
  const words = str.split(" "); let line = "", yy = y;
  for (const word of words) {
    const trial = line ? line + " " + word : word;
    if (ctx.measureText(trial).width > maxW && line) {
      text(ctx, line, x, yy, size, color); line = word; yy += lineH || size + 5;
    } else line = trial;
  }
  if (line) { text(ctx, line, x, yy, size, color); yy += lineH || size + 5; }
  return yy;
}

export function buttonsFor(view) {
  const b = [];
  if (view.screen === "title") {
    MISSIONS.forEach((m, i) => b.push({ id: "mission" + i, x: 340, y: 330 + i * 92, w: 600, h: 76, label: m.name }));
    return b;
  }
  if (view.screen === "over") {
    b.push({ id: "again", x: 430, y: 560, w: 190, h: 54, label: "↻ Play again" });
    if (view.state.over === "win" && view.state.mission < 2) {
      b.push({ id: "next", x: 640, y: 560, w: 210, h: 54, label: "Next mission →" });
    }
    b.push({ id: "title", x: 430, y: 628, w: 420, h: 46, label: "Mission select" });
    return b;
  }
  b.push({ id: "end", x: L.PX + 16, y: L.PY + L.PH - 64, w: 200, h: 48, label: "End turn  (E)", primary: true });
  b.push({ id: "ability", x: L.PX + 228, y: L.PY + L.PH - 64, w: 220, h: 48, label: view.abilityLabel || "Ability  (Q)" });
  b.push({ id: "wait", x: L.BX, y: 716, w: 150, h: 44, label: "Wait  (Space)" });
  b.push({ id: "restart", x: L.BX + 162, y: 716, w: 150, h: 44, label: "↻ Restart  (R)" });
  b.push({ id: "mute", x: L.BX + 324, y: 716, w: 130, h: 44, label: view.muted ? "🔇 Sound off" : "🔊 Sound on" });
  b.push({ id: "title", x: L.BX + 466, y: 716, w: 170, h: 44, label: "Missions  (Esc)" });
  return b;
}

function drawButton(ctx, b, view) {
  const hover = view.hoverButton === b.id;
  rr(ctx, b.x, b.y, b.w, b.h, 10);
  ctx.fillStyle = b.primary ? (hover ? "#f0b84e" : "#e8a13a") : (hover ? "#39415f" : "#2a3049");
  ctx.fill();
  ctx.strokeStyle = b.primary ? "#ffe2a8" : "rgba(255,217,138,.35)"; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 7, b.h > 60 ? 24 : 19,
    b.primary ? "#2a1c05" : INK, "center", true);
}

function drawTerrain(ctx, s, x, y, now) {
  const { x: px, y: py } = tilePx(x, y), T = L.TILE;
  const ch = s.map[y][x];
  const alt = (x + y) % 2 === 0;
  // Meadow base under everything.
  ctx.fillStyle = alt ? "#4d7c4a" : "#47744a";
  ctx.fillRect(px, py, T, T);
  for (let i = 0; i < 5; i++) {
    const hx = px + 6 + tileHash(x, y, i) * (T - 12);
    const hy = py + 6 + tileHash(y, x, i + 9) * (T - 12);
    ctx.strokeStyle = "rgba(30,60,30,.35)"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + 2, hy - 5); ctx.moveTo(hx + 4, hy); ctx.lineTo(hx + 6, hy - 4); ctx.stroke();
  }
  if (ch === "W") {
    const g = ctx.createLinearGradient(px, py, px, py + T);
    g.addColorStop(0, "#2e6ea8"); g.addColorStop(1, "#1d4e7d");
    ctx.fillStyle = g; ctx.fillRect(px, py, T, T);
    ctx.strokeStyle = "rgba(190,225,255,.55)"; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 20 + Math.sin(now / 700 + x + i) * 2;
      ctx.beginPath();
      for (let k = 0; k <= 4; k++) ctx.lineTo(px + 6 + k * 14, wy + Math.sin(k * 1.7 + now / 500) * 2.5);
      ctx.stroke();
    }
  } else if (ch === "B") {
    ctx.fillStyle = "#2e6ea8"; ctx.fillRect(px, py, T, T);
    ctx.fillStyle = "#9a6b3f"; ctx.fillRect(px, py + 8, T, T - 16);
    ctx.fillStyle = "#b07f4a";
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 3 + i * 17, py + 10, 13, T - 20);
    ctx.fillStyle = "rgba(60,38,18,.8)";
    ctx.fillRect(px, py + 8, T, 4); ctx.fillRect(px, py + T - 12, T, 4);
  } else if (ch === "F") {
    ctx.fillStyle = "rgba(24,66,38,.45)"; ctx.fillRect(px, py, T, T);
    for (let i = 0; i < 5; i++) {
      const bx = px + 10 + tileHash(x, y, i + 20) * (T - 20);
      const top = py + 4 + tileHash(y, x, i + 30) * 10;
      ctx.strokeStyle = i % 2 ? "#3f9e57" : "#57b96e"; ctx.lineWidth = 5; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(bx, py + T - 4); ctx.quadraticCurveTo(bx + 3, py + T / 2, bx - 2, top); ctx.stroke();
      ctx.strokeStyle = "rgba(20,70,35,.7)"; ctx.lineWidth = 1.6;
      for (let j = 1; j <= 3; j++) {
        const sy = py + T - 4 - j * (T - 14) / 3.4;
        ctx.beginPath(); ctx.moveTo(bx - 3, sy); ctx.lineTo(bx + 3, sy); ctx.stroke();
      }
      ctx.fillStyle = "#2e7d46";
      ctx.beginPath(); ctx.ellipse(bx + 6, top + 6, 8, 3.4, -0.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(bx - 6, top + 12, 8, 3.4, 0.6, 0, Math.PI * 2); ctx.fill();
    }
  } else if (ch === "H") {
    ctx.fillStyle = "#8a9a58"; ctx.fillRect(px, py, T, T);
    ctx.strokeStyle = "rgba(90,80,40,.55)"; ctx.lineWidth = 2.4;
    for (const r of [26, 18, 10]) {
      ctx.beginPath(); ctx.ellipse(px + T / 2, py + T / 2 + 4, r, r * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
    }
    text(ctx, "▲", px + T / 2, py + 22, 15, "rgba(255,240,200,.85)", "center", true);
  } else if (ch === "#") {
    ctx.fillStyle = "#5b5f6e"; ctx.fillRect(px + 2, py + 2, T - 4, T - 4);
    ctx.fillStyle = "#6e7284"; ctx.fillRect(px + 2, py + 2, T - 4, 16);
    ctx.strokeStyle = "rgba(30,32,42,.65)"; ctx.lineWidth = 2;
    ctx.strokeRect(px + 2, py + 2, T - 4, T - 4);
    ctx.beginPath();
    ctx.moveTo(px + 2, py + 24); ctx.lineTo(px + T - 2, py + 24);
    ctx.moveTo(px + 2, py + 46); ctx.lineTo(px + T - 2, py + 46);
    ctx.moveTo(px + 24, py + 2); ctx.lineTo(px + 24, py + 24);
    ctx.moveTo(px + 46, py + 24); ctx.lineTo(px + 46, py + 46);
    ctx.moveTo(px + 24, py + 46); ctx.lineTo(px + 24, py + T - 2);
    ctx.stroke();
  } else if (ch === "R") {
    ctx.fillStyle = "#7a5c38"; ctx.fillRect(px + 6, py + 30, T - 12, T - 36);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? "#c94f42" : "#f0e2c4";
      ctx.beginPath();
      ctx.moveTo(px + 2 + i * 16, py + 30); ctx.lineTo(px + 10 + i * 16, py + 12);
      ctx.lineTo(px + 18 + i * 16, py + 12); ctx.lineTo(px + 18 + i * 16, py + 30);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = "#e8a13a"; ctx.beginPath(); ctx.arc(px + 20, py + 48, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#2e9e6b"; ctx.beginPath(); ctx.arc(px + 36, py + 50, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#c94f42"; ctx.beginPath(); ctx.arc(px + 50, py + 47, 6, 0, Math.PI * 2); ctx.fill();
  } else if (ch === "S") {
    const glow = ctx.createRadialGradient(px + T / 2, py + T / 2, 4, px + T / 2, py + T / 2, 44);
    glow.addColorStop(0, "rgba(255,205,110,.75)"); glow.addColorStop(1, "rgba(255,205,110,0)");
    ctx.fillStyle = glow; ctx.fillRect(px - 8, py - 8, T + 16, T + 16);
    ctx.fillStyle = "#6e5136"; ctx.fillRect(px + T / 2 - 3, py + 26, 6, T - 30);
    ctx.fillStyle = "#8a6a45"; ctx.fillRect(px + T / 2 - 14, py + T - 8, 28, 5);
    const flicker = 0.9 + Math.sin(now / 160 + x) * 0.1;
    ctx.fillStyle = `rgba(255,${Math.floor(190 * flicker)},90,1)`;
    rr(ctx, px + T / 2 - 11, py + 6, 22, 24, 7); ctx.fill();
    ctx.strokeStyle = "#5a3d1e"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#fff3cf";
    ctx.beginPath(); ctx.ellipse(px + T / 2, py + 19, 4.5, 7, 0, 0, Math.PI * 2); ctx.fill();
    text(ctx, "✚", px + T - 11, py + T - 7, 15, "#ffe9b0", "center", true);
  }
  ctx.strokeStyle = "rgba(16,24,18,.28)"; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, T - 1, T - 1);
}

function drawUnit(ctx, u, cx, cy, view, now) {
  const T = L.TILE;
  const dimmed = u.side === "hero" && u.acted && view.state.phase === "player";
  ctx.save();
  if (dimmed) ctx.globalAlpha = 0.55;
  // Team ring + shadow.
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.beginPath(); ctx.ellipse(cx, cy + 24, 21, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = u.side === "hero" ? "#ffd98a" : "#ff7a6b";
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(cx, cy + 23, 22, 8, 0, 0, Math.PI * 2); ctx.stroke();
  const bob = Math.sin(now / 480 + u.id * 1.7) * 1.6;
  const top = cy - 26 + bob;
  // Robe / armour body.
  ctx.fillStyle = u.color;
  ctx.beginPath();
  ctx.moveTo(cx - 15, cy + 23); ctx.quadraticCurveTo(cx - 14, top + 16, cx - 8, top + 13);
  ctx.lineTo(cx + 8, top + 13); ctx.quadraticCurveTo(cx + 14, top + 16, cx + 15, cy + 23);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,.22)"; ctx.fillRect(cx - 13, cy + 12, 26, 5);
  ctx.fillStyle = u.side === "hero" ? GOLD : "#d8d3c8";
  ctx.fillRect(cx - 3, cy + 12, 6, 5);
  // Head.
  ctx.fillStyle = u.skin;
  ctx.beginPath(); ctx.arc(cx, top + 6, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#2b2118";
  ctx.beginPath(); ctx.arc(cx - 3.5, top + 6, 1.5, 0, Math.PI * 2); ctx.arc(cx + 3.5, top + 6, 1.5, 0, Math.PI * 2); ctx.fill();
  // Role headgear + weapon.
  ctx.strokeStyle = "#3a2c1c"; ctx.lineWidth = 3; ctx.lineCap = "round";
  if (u.role === "blade" || u.role === "raider" || u.role === "captain") {
    ctx.fillStyle = u.role === "captain" ? "#c9a227" : "#8b93a7";
    ctx.beginPath(); ctx.arc(cx, top + 3, 10.5, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 10.5, top + 1, 21, 3.4);
    if (u.role === "captain") text(ctx, "♛", cx, top - 6, 17, GOLD, "center", true);
    ctx.strokeStyle = "#dfe6f2"; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(cx + 13, cy + 8); ctx.lineTo(cx + 24, cy - 16); ctx.stroke();
    ctx.strokeStyle = "#6e5136"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx + 10, cy + 12); ctx.lineTo(cx + 14, cy + 6); ctx.stroke();
  } else if (u.role === "archer" || u.role === "slinger") {
    ctx.fillStyle = u.role === "archer" ? "#1f6b46" : "#5b4a35";
    ctx.beginPath(); ctx.arc(cx, top + 4, 11, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.strokeStyle = "#7a5230"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx + 15, cy - 2, 15, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = "rgba(240,240,230,.8)"; ctx.lineWidth = 1.2;
    const a1 = { x: cx + 15 + 15 * Math.cos(-1.25), y: cy - 2 + 15 * Math.sin(-1.25) };
    const a2 = { x: cx + 15 + 15 * Math.cos(1.25), y: cy - 2 + 15 * Math.sin(1.25) };
    ctx.beginPath(); ctx.moveTo(a1.x, a1.y); ctx.lineTo(a2.x, a2.y); ctx.stroke();
  } else if (u.role === "mage" || u.role === "hexer") {
    ctx.fillStyle = u.role === "mage" ? "#5a439e" : "#3c3f58";
    ctx.beginPath(); ctx.moveTo(cx - 12, top + 2); ctx.lineTo(cx + 2, top - 20); ctx.lineTo(cx + 12, top + 2); ctx.closePath(); ctx.fill();
    ctx.fillRect(cx - 13, top, 26, 3.6);
    ctx.strokeStyle = "#6e5136"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx + 14, cy + 20); ctx.lineTo(cx + 17, cy - 14); ctx.stroke();
    const orb = ctx.createRadialGradient(cx + 17, cy - 18, 1, cx + 17, cy - 18, 8);
    orb.addColorStop(0, "#fff"); orb.addColorStop(1, u.role === "mage" ? "#ff8c42" : "#9d7bff");
    ctx.fillStyle = orb; ctx.beginPath(); ctx.arc(cx + 17, cy - 18, 6.5, 0, Math.PI * 2); ctx.fill();
  } else if (u.role === "healer") {
    ctx.fillStyle = "#f5ead2";
    ctx.beginPath(); ctx.arc(cx, top + 3, 11, Math.PI, 0); ctx.fill();
    text(ctx, "✚", cx, top + 1, 13, "#c94f42", "center", true);
    ctx.strokeStyle = "#8a6a45"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx + 14, cy + 20); ctx.lineTo(cx + 16, cy - 12); ctx.stroke();
    ctx.fillStyle = "#ffd98a"; rr(ctx, cx + 10, cy - 22, 12, 13, 4); ctx.fill();
    ctx.strokeStyle = "#5a3d1e"; ctx.lineWidth = 1.6; ctx.stroke();
  } else if (u.role === "brute") {
    ctx.fillStyle = "#4c4238";
    ctx.beginPath(); ctx.arc(cx, top + 4, 11.5, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = "#6e5136"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(cx + 14, cy + 10); ctx.lineTo(cx + 25, cy - 14); ctx.stroke();
    ctx.fillStyle = "#8b93a7"; ctx.beginPath(); ctx.arc(cx + 26, cy - 16, 7, 0, Math.PI * 2); ctx.fill();
  }
  if (u.burn > 0) text(ctx, "🔥", cx - 17, top - 2, 15, "#ffb35c", "center");
  ctx.restore();
  // Name + HP bar (always readable, never dimmed).
  const bw = 52, bx = cx - bw / 2, by = cy - T / 2 + 3;
  ctx.fillStyle = "rgba(10,12,20,.72)"; rr(ctx, bx - 2, by - 13, bw + 4, 24, 5); ctx.fill();
  text(ctx, u.name, cx, by - 3, 11.5, u.side === "hero" ? "#ffe9b0" : "#ffc4ba", "center", true);
  ctx.fillStyle = "#3a3f55"; ctx.fillRect(bx, by, bw, 6);
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.5 ? "#57c96e" : frac > 0.25 ? "#e8c53a" : "#e4572e";
  ctx.fillRect(bx, by, bw * frac, 6);
  text(ctx, `${u.hp}`, cx + bw / 2 + 9, by + 6, 12, "#fff", "left", true);
}

function drawPanel(ctx, view, now) {
  const s = view.state, m = MISSIONS[s.mission];
  rr(ctx, L.PX, L.PY, L.PW, L.PH, 14); ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = "rgba(255,217,138,.3)"; ctx.lineWidth = 1.5; ctx.stroke();
  const x = L.PX + 18, w = L.PW - 36;
  let y = L.PY + 34;
  text(ctx, m.name, x, y, 23, GOLD, "left", true); y += 24;
  y = wrap(ctx, "🎯 " + m.goal, x, y, w, 16, INK, 20) + 2;
  // Turn order strip.
  text(ctx, "TURN ORDER", x, y + 8, 13, DIM, "left", true); y += 16;
  const order = [...living(s, "hero"), ...living(s, "enemy")];
  order.forEach((u, i) => {
    const ix = x + (i % 8) * 54, iy = y + Math.floor(i / 8) * 52;
    const active = view.selected && view.selected.id === u.id;
    const done = u.side === "hero" ? u.acted : s.phase === "player";
    rr(ctx, ix, iy, 48, 46, 8);
    ctx.fillStyle = active ? "#e8a13a" : u.side === "hero" ? "#2f4a3a" : "#4a2f36";
    ctx.globalAlpha = done && !active ? 0.45 : 1; ctx.fill(); ctx.globalAlpha = 1;
    text(ctx, ROLES[u.role].glyph, ix + 24, iy + 22, 19, active ? "#2a1c05" : INK, "center", true);
    text(ctx, `${u.hp}♥`, ix + 24, iy + 40, 12.5, active ? "#2a1c05" : DIM, "center", true);
  });
  y += Math.ceil(order.length / 8) * 52 + 10;
  // Selected / hovered unit card.
  const u = view.inspect || view.selected;
  if (u) {
    const r = ROLES[u.role];
    rr(ctx, x, y, w, 166, 10); ctx.fillStyle = "rgba(255,255,255,.05)"; ctx.fill();
    ctx.strokeStyle = u.side === "hero" ? "rgba(255,217,138,.45)" : "rgba(255,122,107,.45)"; ctx.stroke();
    ctx.fillStyle = u.color; ctx.beginPath(); ctx.arc(x + 26, y + 28, 16, 0, Math.PI * 2); ctx.fill();
    text(ctx, r.glyph, x + 26, y + 35, 20, "#fff", "center", true);
    text(ctx, `${u.name} — ${r.title}`, x + 52, y + 26, 20, INK, "left", true);
    text(ctx, `${u.side === "hero" ? "Warden" : "Enemy"} · on ${terrainAt(s, u.x, u.y).name}`, x + 52, y + 47, 14.5, DIM);
    const stats = `♥ ${u.hp}/${u.maxHp}   ⚔ ATK ${u.atk}   🛡 DEF ${u.def}   👢 ${u.move}   ◎ ${u.range[0]}–${u.range[1]}`;
    text(ctx, stats, x + 14, y + 76, 16, INK, "left", true);
    text(ctx, "HP        attack     defence    move   range", x + 14, y + 92, 11, DIM);
    let yy = wrap(ctx, r.blurb, x + 14, y + 114, w - 28, 14.5, DIM, 18);
    if (u.side === "hero") {
      const cd = u.cooldown > 0 ? ` (ready in ${u.cooldown})` : " — press Q";
      text(ctx, `✦ ${r.ability}${cd}:`, x + 14, yy + 4, 14.5, GOLD, "left", true);
      wrap(ctx, r.abilityDesc, x + 14, yy + 23, w - 28, 13.5, DIM, 17);
    }
    y += 178;
  }
  // Combat forecast.
  if (view.forecast) {
    const f = view.forecast;
    rr(ctx, x, y, w, 104, 10); ctx.fillStyle = "rgba(201,79,66,.16)"; ctx.fill();
    ctx.strokeStyle = "rgba(255,122,107,.6)"; ctx.stroke();
    text(ctx, `⚔ ${f.attacker.name} → ${f.target.name}`, x + 14, y + 28, 19, "#ffd9d2", "left", true);
    text(ctx, `${f.dmg} damage · ${f.hit}% hit${f.cover ? ` · cover -${f.cover}%` : ""}${f.lethal ? " · LETHAL!" : ""}`,
      x + 14, y + 56, 17, INK, "left", true);
    text(ctx, f.counter ? `Counter: ${f.counter.dmg} damage · ${f.counter.hit}% hit` : "No counterattack",
      x + 14, y + 82, 15.5, DIM);
    y += 116;
  } else if (view.hint) {
    y = wrap(ctx, view.hint, x, y + 6, w, 15.5, "#ffe9b0", 20) + 8;
  }
  // Battle log (latest last).
  const logTop = L.PY + L.PH - 64 - 118;
  text(ctx, "BATTLE LOG", x, Math.max(y + 14, logTop), 13, DIM, "left", true);
  const lines = s.log.slice(-5);
  lines.forEach((line, i) => {
    text(ctx, "· " + line, x, Math.max(y + 14, logTop) + 22 + i * 19, 14,
      i === lines.length - 1 ? INK : DIM);
  });
}

export function draw(ctx, view) {
  const s = view.state, now = view.now;
  // Night backdrop.
  const bg = ctx.createLinearGradient(0, 0, 0, L.H);
  bg.addColorStop(0, "#1b2138"); bg.addColorStop(1, "#12162a");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, L.W, L.H);
  for (let i = 0; i < 70; i++) {
    const sx = tileHash(i, 3) * L.W, sy = tileHash(5, i) * 90;
    ctx.fillStyle = `rgba(255,240,200,${0.25 + tileHash(i, i) * 0.6})`;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.fillStyle = "#f5ead2"; ctx.beginPath(); ctx.arc(512, 40, 19, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#1b2138"; ctx.beginPath(); ctx.arc(502, 35, 16, 0, Math.PI * 2); ctx.fill();
  // Header.
  text(ctx, "🏮 LANTERN WARDENS", 26, 46, 34, GOLD, "left", true);
  text(ctx, "turn-based tactics · defend the festival lanterns", 28, 74, 16, DIM);
  const phaseLabel = s.over ? (s.over === "win" ? "VICTORY" : "DEFEAT")
    : s.phase === "player" ? "YOUR TURN" : "ENEMY TURN";
  rr(ctx, 560, 18, 214, 64, 12);
  ctx.fillStyle = s.phase === "player" && !s.over ? "#2f4a3a" : "#4a2f36"; ctx.fill();
  ctx.strokeStyle = "rgba(255,217,138,.4)"; ctx.stroke();
  text(ctx, phaseLabel, 667, 47, 22, INK, "center", true);
  text(ctx, `Round ${s.round} · Score ${s.score}`, 667, 72, 15.5, GOLD, "center", true);
  text(ctx, `Wardens ${living(s, "hero").length}/4   ·   Enemies ${living(s, "enemy").length}`,
    1254, 46, 19, INK, "right", true);
  text(ctx, MISSIONS[s.mission].goal, 1254, 72, 15, DIM, "right");

  // Board frame + tiles.
  rr(ctx, L.BX - 8, L.BY - 8, W * L.TILE + 16, H * L.TILE + 16, 14);
  ctx.fillStyle = "#26331f"; ctx.fill();
  ctx.strokeStyle = "rgba(255,217,138,.35)"; ctx.lineWidth = 2; ctx.stroke();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) drawTerrain(ctx, s, x, y, now);
  // Reachable / target highlights.
  if (view.reachable && view.screen === "battle") {
    for (const node of view.reachable.values()) {
      if (node.cost === 0) continue;
      const { x: px, y: py } = tilePx(node.x, node.y);
      ctx.fillStyle = "rgba(90,170,255,.34)"; ctx.fillRect(px + 2, py + 2, L.TILE - 4, L.TILE - 4);
      ctx.strokeStyle = "rgba(160,210,255,.8)"; ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 2, py + 2, L.TILE - 4, L.TILE - 4);
    }
  }
  if (view.pathPreview && view.pathPreview.length) {
    ctx.fillStyle = "#ffe9b0";
    for (const step of view.pathPreview) {
      const c = tileCenter(step.x, step.y);
      ctx.beginPath(); ctx.arc(c.x, c.y, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (view.targets) {
    for (const u of view.targets) {
      const { x: px, y: py } = tilePx(u.x, u.y);
      const pulse = 0.5 + Math.sin(now / 180) * 0.22;
      ctx.fillStyle = view.abilityMode ? `rgba(255,170,60,${pulse * 0.55})` : `rgba(255,70,55,${pulse * 0.55})`;
      ctx.fillRect(px + 2, py + 2, L.TILE - 4, L.TILE - 4);
      ctx.strokeStyle = view.abilityMode ? "#ffb35c" : "#ff6b5c"; ctx.lineWidth = 3;
      ctx.strokeRect(px + 3, py + 3, L.TILE - 6, L.TILE - 6);
      text(ctx, "◎", px + L.TILE - 13, py + 20, 19, "#fff", "center", true);
    }
  }
  // Cursor.
  if (view.cursor && view.screen === "battle") {
    const { x: px, y: py } = tilePx(view.cursor.x, view.cursor.y);
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.6;
    const c = 13;
    for (const [cx, cy, dx, dy] of [[px + 3, py + 3, 1, 1], [px + L.TILE - 3, py + 3, -1, 1],
      [px + 3, py + L.TILE - 3, 1, -1], [px + L.TILE - 3, py + L.TILE - 3, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(cx + dx * c, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * c); ctx.stroke();
    }
  }
  // Units (sorted by row for overlap).
  const units = s.units.filter((u) => u.alive).sort((a, b) => a.y - b.y);
  for (const u of units) {
    const pos = view.animPos && view.animPos.get(u.id);
    const c = pos || tileCenter(u.x, u.y);
    if (view.selected && view.selected.id === u.id && view.screen === "battle") {
      ctx.strokeStyle = GOLD; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.ellipse(c.x, c.y + 23, 27 + Math.sin(now / 200) * 2.4, 10, 0, 0, Math.PI * 2); ctx.stroke();
      text(ctx, "▼", c.x, c.y - 52 + Math.sin(now / 220) * 3, 19, GOLD, "center", true);
    }
    drawUnit(ctx, u, c.x, c.y, view, now);
  }
  // FX: projectiles, rings, floating numbers.
  for (const fx of view.fx || []) {
    const t = Math.min(1, Math.max(0, (now - fx.t0) / fx.dur));
    if (fx.kind === "shot") {
      const x = fx.from.x + (fx.to.x - fx.from.x) * t;
      const y = fx.from.y + (fx.to.y - fx.from.y) * t - Math.sin(t * Math.PI) * 34;
      ctx.fillStyle = fx.color; ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = fx.color; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(x - (fx.to.x - fx.from.x) * 0.09, y + 4); ctx.lineTo(x, y); ctx.stroke();
    } else if (fx.kind === "ring") {
      ctx.strokeStyle = fx.color; ctx.globalAlpha = 1 - t; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, 12 + t * (fx.radius || 70), 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (fx.kind === "text") {
      ctx.globalAlpha = t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25;
      ctx.font = `bold ${fx.size || 24}px ${SERIF}`;
      ctx.textAlign = "center";
      ctx.lineWidth = 5; ctx.strokeStyle = "rgba(10,10,16,.85)";
      const yy = fx.y - t * 46;
      ctx.strokeText(fx.text, fx.x, yy);
      ctx.fillStyle = fx.color; ctx.fillText(fx.text, fx.x, yy);
      ctx.globalAlpha = 1;
    }
  }
  // Bottom help bar.
  rr(ctx, L.BX - 8, 662, W * L.TILE + 16, 118, 14); ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = "rgba(255,217,138,.25)"; ctx.stroke();
  const help = view.help || "Click a warden, click a blue tile to move, click a red enemy to attack.  Tab = next warden · Q = ability · E = end turn · Arrows + Enter also work.";
  wrap(ctx, help, L.BX + 8, 690, W * L.TILE - 16, 16, INK, 21);

  drawPanel(ctx, view, now);
  for (const b of buttonsFor(view)) if (view.screen === "battle") drawButton(ctx, b, view);

  if (view.banner && now < view.banner.until) {
    const t = 1 - (view.banner.until - now) / view.banner.dur;
    ctx.globalAlpha = t < 0.15 ? t / 0.15 : t > 0.8 ? (1 - t) / 0.2 : 1;
    rr(ctx, 240, 330, 560, 92, 16); ctx.fillStyle = "rgba(16,18,32,.9)"; ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, view.banner.title, 520, 372, 36, GOLD, "center", true);
    if (view.banner.sub) text(ctx, view.banner.sub, 520, 402, 18, INK, "center");
    ctx.globalAlpha = 1;
  }
  if (view.screen === "title") drawTitle(ctx, view, now);
  if (view.screen === "over") drawOver(ctx, view);
}

function drawTitle(ctx, view, now) {
  ctx.fillStyle = "rgba(10,12,24,.78)"; ctx.fillRect(0, 0, L.W, L.H);
  text(ctx, "🏮 LANTERN WARDENS 🏮", 640, 150, 58, GOLD, "center", true);
  text(ctx, "Turn-based tactics at the night market", 640, 192, 24, INK, "center");
  wrap(ctx, "Four wardens — Blade, Archer, Ember Mage and Dawn Healer — hold the festival ground. " +
    "Move on the grid, strike from hills and bamboo cover, mind each unit's range, and out-think the raiders' turns.",
    340, 232, 600, 17.5, DIM, 23);
  for (const b of buttonsFor(view)) {
    drawButton(ctx, b, view);
    const i = Number(b.id.slice(7));
    text(ctx, MISSIONS[i].goal, b.x + b.w / 2, b.y + 58, 15.5, DIM, "center");
  }
  text(ctx, "Mouse or keyboard · sound on for lantern chimes · M = mute", 640, 660, 16, DIM, "center");
  for (let i = 0; i < 9; i++) {
    const lx = 90 + i * 140, ly = 716 + Math.sin(now / 600 + i) * 5;
    const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 34);
    glow.addColorStop(0, "rgba(255,205,110,.8)"); glow.addColorStop(1, "rgba(255,205,110,0)");
    ctx.fillStyle = glow; ctx.fillRect(lx - 34, ly - 34, 68, 68);
    ctx.fillStyle = "#ffbe5a"; rr(ctx, lx - 9, ly - 12, 18, 24, 7); ctx.fill();
  }
}

function drawOver(ctx, view) {
  const s = view.state, win = s.over === "win";
  ctx.fillStyle = "rgba(10,12,24,.72)"; ctx.fillRect(0, 0, L.W, L.H);
  rr(ctx, 330, 170, 620, 540, 20); ctx.fillStyle = "rgba(24,28,46,.97)"; ctx.fill();
  ctx.strokeStyle = win ? GOLD : "#ff7a6b"; ctx.lineWidth = 2.4; ctx.stroke();
  text(ctx, win ? "🏮 VICTORY!" : "🌑 THE LANTERNS FALL", 640, 248, 46, win ? GOLD : "#ff9a8a", "center", true);
  text(ctx, win ? MISSIONS[s.mission].goal + " — done." : "The wardens are down. The market goes dark… this time.",
    640, 288, 18.5, INK, "center");
  const heroes = living(s, "hero");
  const stars = win ? (heroes.length === 4 && s.round <= 8 ? 3 : heroes.length >= 3 ? 2 : 1) : 0;
  text(ctx, "★★★".slice(0, stars) + "☆☆☆".slice(0, 3 - stars), 640, 344, 42, GOLD, "center", true);
  const rows = [
    ["Rounds", s.round], ["Enemies defeated", `${s.kills} / ${s.units.filter((u) => u.side === "enemy").length}`],
    ["Wardens standing", `${heroes.length} / 4`], ["Final score", s.score],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, 470, 404 + i * 40, 20, DIM);
    text(ctx, String(v), 810, 404 + i * 40, 20, INK, "right", true);
  });
  for (const b of buttonsFor(view)) drawButton(ctx, b, view);
}

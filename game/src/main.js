// Lantern Wardens — input, turn flow, animation and screenshot/test modes.
import {
  newBattle, reachable, canHit, healTargets, forecast, attack, heal,
  abilityTargets, useAbility, moveUnit, beginPhase, takeTurn, living,
  unitAt, autoBattle, key,
} from "./engine.js";
import { MISSIONS, ROLES } from "./data.js";
import { draw, buttonsFor, tileCenter, L } from "./render.js";
import { sfx, setMuted, isMuted } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed") || 42);

const view = {
  screen: "title", state: newBattle(0, seed), selected: null, inspect: null,
  reachable: null, targets: [], abilityMode: false, forecast: null,
  cursor: { x: 1, y: 3 }, hoverButton: null, fx: [], animPos: new Map(),
  banner: null, help: null, muted: false, now: performance.now(),
  abilityLabel: "Ability  (Q)", pathPreview: [],
};
let animations = [];
let phaseToken = 0;

function banner(title, sub = "", dur = 1500) {
  view.banner = { title, sub, dur, until: performance.now() + dur };
}

function addFxFromEvents(events, baseDelay = 0) {
  const now = performance.now() + baseDelay;
  let delay = 0;
  for (const ev of events) {
    if (ev.type === "move" && ev.path.length) {
      const points = [tileCenter(ev.from.x, ev.from.y), ...ev.path.map((p) => tileCenter(p.x, p.y))];
      animations.push({ unit: ev.unit, points, t0: now + delay, dur: 130 * ev.path.length });
      delay += 130 * ev.path.length;
      sfx.move();
    } else if (ev.type === "attack") {
      const from = tileCenter(ev.from.x, ev.from.y), to = tileCenter(ev.to.x, ev.to.y);
      if (ev.ranged) {
        view.fx.push({ kind: "shot", from, to, t0: now + delay, dur: 340,
          color: ev.from.role === "mage" || ev.from.role === "hexer" ? "#ff9a4d" : "#ffe9b0" });
        if (ev.from.role === "mage" || ev.from.role === "hexer") sfx.magic(); else sfx.arrow();
        delay += 320;
      } else {
        animations.push({ unit: ev.from, lungeTo: to, home: from, t0: now + delay, dur: 300 });
        sfx.sword();
        delay += 260;
      }
    } else if (ev.type === "damage") {
      const c = tileCenter(ev.unit.x, ev.unit.y);
      view.fx.push({ kind: "text", x: c.x, y: c.y - 34, text: "-" + ev.amount,
        color: ev.unit.side === "hero" ? "#ff8a76" : "#ffd98a", t0: now + delay, dur: 950, size: 27 });
      sfx.hurt();
    } else if (ev.type === "crit") {
      const c = tileCenter(ev.unit.x, ev.unit.y);
      view.fx.push({ kind: "text", x: c.x, y: c.y - 66, text: "CRITICAL!", color: "#ffcf4d",
        t0: now + delay, dur: 1000, size: 22 });
    } else if (ev.type === "miss") {
      const c = tileCenter(ev.unit.x, ev.unit.y);
      view.fx.push({ kind: "text", x: c.x, y: c.y - 34, text: "MISS", color: "#cfd6e4",
        t0: now + delay, dur: 900, size: 21 });
      sfx.miss();
    } else if (ev.type === "heal") {
      const c = tileCenter(ev.unit.x, ev.unit.y);
      view.fx.push({ kind: "text", x: c.x, y: c.y - 34, text: "+" + ev.amount + " ♥",
        color: "#8fe6a0", t0: now + delay, dur: 950, size: 24 });
      view.fx.push({ kind: "ring", x: c.x, y: c.y, color: "#8fe6a0", radius: 46, t0: now + delay, dur: 600 });
      sfx.heal();
    } else if (ev.type === "nova") {
      const c = tileCenter(ev.unit.x, ev.unit.y);
      view.fx.push({ kind: "ring", x: c.x, y: c.y, color: "#ffb35c", radius: 105, t0: now + delay, dur: 650 });
      sfx.magic();
    } else if (ev.type === "death") {
      const c = tileCenter(ev.unit.x, ev.unit.y);
      view.fx.push({ kind: "ring", x: c.x, y: c.y, color: "#ffffff", radius: 60, t0: now + delay, dur: 700 });
      view.fx.push({ kind: "text", x: c.x, y: c.y - 40, text: "DOWN!", color: "#ffffff",
        t0: now + delay, dur: 1050, size: 24 });
      sfx.death();
    }
  }
  return delay;
}

function refreshSelection() {
  const s = view.state, u = view.selected;
  view.forecast = null; view.pathPreview = [];
  if (!u || !u.alive || u.acted || s.phase !== "player" || s.over) {
    view.targets = []; view.reachable = null; view.abilityMode = false;
    view.abilityLabel = "Ability  (Q)";
    return;
  }
  view.reachable = u.moved ? null : reachable(s, u);
  if (view.abilityMode) {
    view.targets = abilityTargets(s, u);
  } else if (u.role === "healer") {
    const heals = healTargets(s, u);
    view.targets = heals.length ? heals : living(s, "enemy").filter((e) => canHit(s, u, e));
  } else {
    view.targets = living(s, "enemy").filter((e) => canHit(s, u, e));
  }
  const r = ROLES[u.role];
  view.abilityLabel = u.cooldown > 0 ? `${r.ability} (${u.cooldown})` : `✦ ${r.ability} (Q)`;
  view.help = view.abilityMode
    ? `${u.name}: choose a target for ${r.ability}. ${r.abilityDesc} Esc cancels.`
    : view.targets.length
      ? `${u.name} can strike ${view.targets.map((t) => t.name).join(", ")} — hover for the forecast, click to attack${u.moved ? "" : ", or click a blue tile to move first"}.`
      : `${u.name}: click a blue tile to move (👢 ${u.move}), then attack in range ${u.range[0]}–${u.range[1]}. Q = ${r.ability}.`;
}

function select(unit) {
  view.selected = unit;
  view.inspect = unit;
  view.abilityMode = false;
  if (unit) { view.cursor = { x: unit.x, y: unit.y }; sfx.select(); }
  refreshSelection();
}

function afterAction() {
  const s = view.state;
  refreshSelection();
  if (s.over) { finishBattle(); return; }
  if (view.selected && view.selected.acted) {
    const next = living(s, "hero").find((u) => !u.acted);
    if (next) select(next);
    else { view.selected = null; refreshSelection(); view.help = "All wardens have acted — press E or End Turn."; }
  }
}

function finishBattle() {
  const s = view.state;
  setTimeout(() => {
    view.screen = "over";
    if (s.over === "win") sfx.win(); else sfx.lose();
  }, 900);
}

function startMission(index, battleSeed = seed) {
  phaseToken++;
  view.state = newBattle(index, battleSeed);
  view.screen = "battle";
  view.fx = []; animations = [];
  select(living(view.state, "hero")[0]);
  banner(MISSIONS[index].name, MISSIONS[index].goal, 1700);
  sfx.turn();
}

function endTurn() {
  const s = view.state;
  if (view.screen !== "battle" || s.phase !== "player" || s.over) return;
  const token = ++phaseToken;
  view.selected = null; view.targets = []; view.reachable = null; view.forecast = null;
  banner("ENEMY TURN", "The raiders move…", 1100);
  sfx.enemyTurn();
  addFxFromEvents(beginPhase(s, "enemy"));
  if (s.over) { finishBattle(); return; }
  const queue = [...living(s, "enemy")];
  const step = () => {
    if (token !== phaseToken) return;
    if (s.over) { finishBattle(); return; }
    const unit = queue.shift();
    if (!unit) {
      s.round++;
      addFxFromEvents(beginPhase(s, "hero"));
      if (s.over) { finishBattle(); return; }
      banner("YOUR TURN", `Round ${s.round}`, 1000);
      sfx.turn();
      const first = living(s, "hero").find((u) => !u.acted);
      if (first) select(first);
      return;
    }
    view.inspect = unit;
    const delay = addFxFromEvents(takeTurn(s, unit));
    setTimeout(step, Math.max(620, delay + 260));
  };
  setTimeout(step, 750);
}

function clickTile(x, y) {
  const s = view.state;
  if (view.screen !== "battle" || s.phase !== "player" || s.over) return;
  view.cursor = { x, y };
  const clicked = unitAt(s, x, y);
  const u = view.selected;
  // Attack / heal / ability on a highlighted target.
  if (u && !u.acted && clicked && view.targets.some((t) => t.id === clicked.id)) {
    let events;
    if (view.abilityMode) events = useAbility(s, u, clicked);
    else if (clicked.side === "hero") events = heal(s, u, clicked);
    else events = attack(s, u, clicked);
    view.abilityMode = false;
    addFxFromEvents(events);
    afterAction();
    return;
  }
  if (clicked && clicked.side === "hero" && !clicked.acted) { select(clicked); return; }
  if (clicked) { view.inspect = clicked; return; }
  // Move along the highlighted reachable set.
  if (u && !u.moved && !u.acted && view.reachable) {
    const node = view.reachable.get(key(x, y));
    if (node && node.cost > 0) {
      addFxFromEvents(moveUnit(s, u, node));
      refreshSelection();
      if (!view.targets.length) view.help = `${u.name} moved. No target in range ${u.range[0]}–${u.range[1]} — Space to wait, Q for ${ROLES[u.role].ability}, Tab for the next warden.`;
      return;
    }
  }
}

function pressButton(id) {
  const s = view.state;
  if (id.startsWith("mission")) startMission(Number(id.slice(7)));
  else if (id === "end") endTurn();
  else if (id === "again") startMission(s.mission, seed + s.round);
  else if (id === "next") startMission(Math.min(2, s.mission + 1));
  else if (id === "title") { phaseToken++; view.screen = "title"; }
  else if (id === "restart") startMission(s.mission, seed + Math.floor(Math.random() * 1000));
  else if (id === "mute") { setMuted(!isMuted()); view.muted = isMuted(); }
  else if (id === "wait") waitSelected();
  else if (id === "ability") toggleAbility();
}

function waitSelected() {
  const u = view.selected;
  if (!u || view.state.phase !== "player") return;
  u.acted = true; u.moved = true;
  view.state.log.push(`${u.name} holds position.`);
  afterAction();
}

function toggleAbility() {
  const u = view.selected;
  if (!u || u.acted || u.cooldown > 0 || view.state.phase !== "player") return;
  view.abilityMode = !view.abilityMode;
  sfx.select();
  refreshSelection();
  if (view.abilityMode && !view.targets.length) {
    view.help = `${ROLES[u.role].ability}: no valid target from here — move first, or Esc to cancel.`;
  }
}

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (L.W / rect.width),
    y: (event.clientY - rect.top) * (L.H / rect.height),
  };
}
function tileFromPos(p) {
  const x = Math.floor((p.x - L.BX) / L.TILE), y = Math.floor((p.y - L.BY) / L.TILE);
  return x >= 0 && y >= 0 && x < 11 && y < 8 ? { x, y } : null;
}

canvas.addEventListener("mousemove", (event) => {
  const p = canvasPos(event);
  const btn = buttonsFor(view).find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  view.hoverButton = btn ? btn.id : null;
  const tile = tileFromPos(p);
  if (tile && view.screen === "battle") {
    view.cursor = tile;
    const u = view.selected;
    const hovered = unitAt(view.state, tile.x, tile.y);
    if (hovered) view.inspect = hovered;
    else if (u) view.inspect = u;
    view.forecast = null;
    if (u && hovered && hovered.side === "enemy" && view.targets.some((t) => t.id === hovered.id)) {
      const opts = view.abilityMode && u.role === "archer"
        ? { ignoreCover: true, bonusHit: 15, bonusDmg: 3 } : {};
      view.forecast = { attacker: u, target: hovered, ...forecast(view.state, u, hovered, opts) };
    }
    view.pathPreview = [];
    if (u && !u.moved && view.reachable && !hovered) {
      const node = view.reachable.get(key(tile.x, tile.y));
      if (node) view.pathPreview = node.path;
    }
  }
});
canvas.addEventListener("click", (event) => {
  const p = canvasPos(event);
  const btn = buttonsFor(view).find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (btn && (view.screen !== "battle" || p.y > 650 || p.x > L.PX)) { pressButton(btn.id); return; }
  const tile = tileFromPos(p);
  if (tile) clickTile(tile.x, tile.y);
});

window.addEventListener("keydown", (event) => {
  const k = event.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "tab"].includes(k)) event.preventDefault();
  if (view.screen === "title") {
    if (["1", "2", "3"].includes(k)) startMission(Number(k) - 1);
    else if (k === "enter" || k === " ") startMission(0);
    return;
  }
  if (view.screen === "over") {
    if (k === "enter" || k === " ") {
      if (view.state.over === "win" && view.state.mission < 2) startMission(view.state.mission + 1);
      else startMission(view.state.mission, seed + 7);
    } else if (k === "escape") view.screen = "title";
    return;
  }
  const s = view.state;
  if (k === "arrowleft" || k === "a") view.cursor.x = Math.max(0, view.cursor.x - 1);
  else if (k === "arrowright" || k === "d") view.cursor.x = Math.min(10, view.cursor.x + 1);
  else if (k === "arrowup" || k === "w") view.cursor.y = Math.max(0, view.cursor.y - 1);
  else if (k === "arrowdown" || k === "s") view.cursor.y = Math.min(7, view.cursor.y + 1);
  else if (k === "enter") clickTile(view.cursor.x, view.cursor.y);
  else if (k === " ") waitSelected();
  else if (k === "tab") {
    const ready = living(s, "hero").filter((u) => !u.acted);
    if (ready.length) {
      const idx = view.selected ? ready.findIndex((u) => u.id === view.selected.id) : -1;
      select(ready[(idx + 1) % ready.length]);
    }
  }
  else if (k === "e") endTurn();
  else if (k === "q") toggleAbility();
  else if (k === "r") startMission(s.mission, seed + Math.floor(Math.random() * 1000));
  else if (k === "m") { setMuted(!isMuted()); view.muted = isMuted(); }
  else if (k === "escape") {
    if (view.abilityMode) { view.abilityMode = false; refreshSelection(); }
    else { phaseToken++; view.screen = "title"; }
  }
  const hovered = unitAt(s, view.cursor.x, view.cursor.y);
  if (hovered) view.inspect = hovered;
});

// ---- Screenshot staging: real auto-played battles, frozen mid-decision ----
function autoRounds(s, rounds) {
  for (let r = 0; r < rounds && !s.over; r++) {
    beginPhase(s, "hero");
    for (const u of [...living(s, "hero")]) { if (s.over) break; takeTurn(s, u); }
    if (s.over) break;
    beginPhase(s, "enemy");
    for (const u of [...living(s, "enemy")]) { if (s.over) break; takeTurn(s, u); }
    s.round++;
  }
  beginPhase(s, "hero");
}

function stageShot(name) {
  view.screen = "battle";
  if (name === "cover") {
    view.state = newBattle(0, seed);
    autoRounds(view.state, 2);
    const s = view.state;
    // Pick the warden who already has a shot, so the forecast shows.
    let chosen = null;
    for (const hero of living(s, "hero")) {
      select(hero);
      if (view.targets.length && hero.role !== "healer") { chosen = hero; break; }
    }
    if (!chosen) { chosen = living(s, "hero")[0]; select(chosen); }
    const target = view.targets[0];
    if (target) {
      view.forecast = { attacker: chosen, target, ...forecast(s, chosen, target) };
      view.inspect = chosen;
    }
  } else if (name === "grove") {
    view.state = newBattle(1, seed);
    autoRounds(view.state, 2);
    const mage = living(view.state, "hero").find((u) => u.role === "mage") || living(view.state, "hero")[0];
    select(mage);
    view.abilityMode = true;
    refreshSelection();
    if (!view.targets.length) { view.abilityMode = false; refreshSelection(); }
  } else if (name === "fort") {
    view.state = newBattle(2, seed);
    autoRounds(view.state, 2);
    const blade = living(view.state, "hero").find((u) => u.role === "blade") || living(view.state, "hero")[0];
    select(blade);
    const target = view.targets[0];
    if (target) view.forecast = { attacker: blade, target, ...forecast(view.state, blade, target) };
  } else if (name === "victory") {
    // Search seeds for a genuine auto-player win, then show that end state.
    for (let tries = 0; tries < 60; tries++) {
      const s = newBattle(0, seed + tries * 13);
      autoRounds(s, 30);
      if (s.over === "win") { view.state = s; break; }
      view.state = s;
    }
    view.screen = "over";
    view.selected = null; view.targets = []; view.reachable = null;
  }
  view.banner = null;
}

function runTests() {
  const results = [];
  for (let m = 0; m < 3; m++) {
    let wins = 0, losses = 0;
    for (let i = 0; i < 12; i++) {
      const r = autoBattle(m, 100 + i * 17 + m);
      if (r.result === "win") wins++;
      if (r.result === "lose") losses++;
    }
    results.push({ mission: m + 1, wins, losses, of: 12 });
  }
  const passive = autoBattle(0, 42, { passHeroes: true });
  results.push({ mission: "passive-heroes", result: passive.result, rounds: passive.rounds });
  const el = document.createElement("div");
  el.id = "test-result";
  el.dataset.testResult = JSON.stringify(results);
  el.textContent = JSON.stringify(results);
  document.body.appendChild(el);
  document.title = "TEST " + JSON.stringify(results);
}

if (params.get("test")) runTests();
if (params.get("shot")) stageShot(params.get("shot"));

function frame(now) {
  view.now = now;
  view.animPos = new Map();
  animations = animations.filter((a) => now < a.t0 + a.dur + 40);
  for (const a of animations) {
    const t = Math.min(1, Math.max(0, (now - a.t0) / a.dur));
    if (a.points) {
      const seg = Math.min(a.points.length - 2, Math.floor(t * (a.points.length - 1)));
      const local = t * (a.points.length - 1) - seg;
      const p0 = a.points[seg], p1 = a.points[seg + 1];
      view.animPos.set(a.unit.id, { x: p0.x + (p1.x - p0.x) * local, y: p0.y + (p1.y - p0.y) * local });
    } else if (a.lungeTo) {
      const k = Math.sin(t * Math.PI) * 0.42;
      view.animPos.set(a.unit.id, {
        x: a.home.x + (a.lungeTo.x - a.home.x) * k,
        y: a.home.y + (a.lungeTo.y - a.home.y) * k,
      });
    }
  }
  view.fx = view.fx.filter((fx) => now < fx.t0 + fx.dur + 60);
  draw(ctx, view);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

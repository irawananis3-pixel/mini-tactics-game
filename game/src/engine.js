// Pure tactics engine: state, movement, combat, enemy AI and the auto-player.
// No DOM here — the renderer and the headless tests drive the same rules.
import { TERRAIN, ROLES, HEROES, MISSIONS } from "./data.js";
import { makeRng } from "./rng.js";

export const W = 11, H = 8;
export const key = (x, y) => x + "," + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

let nextId = 1;
function makeUnit(side, role, name, x, y, color, skin) {
  const r = ROLES[role];
  return {
    id: nextId++, side, role, name, x, y, color, skin,
    hp: r.hp, maxHp: r.hp, move: r.move, range: r.range, atk: r.atk,
    def: r.def, hit: r.hit, moved: false, acted: false, alive: true,
    burn: 0, cooldown: 0, kills: 0,
  };
}

export function newBattle(missionIndex, seed = 42) {
  const m = MISSIONS[missionIndex];
  const units = [];
  m.heroes.forEach(([x, y], i) => {
    const h = HEROES[i];
    units.push(makeUnit("hero", h.role, h.name, x, y, h.color, h.skin));
  });
  for (const [role, name, x, y] of m.enemies) {
    units.push(makeUnit("enemy", role, name, x, y, "#4a4e69", "#c98d5f"));
  }
  return {
    mission: missionIndex, map: m.map, units, round: 1,
    phase: "player", rng: makeRng(seed), seed,
    log: [`${m.name} — ${m.goal}.`], score: 0, kills: 0,
    over: null, // "win" | "lose"
  };
}

export const terrainAt = (s, x, y) => TERRAIN[s.map[y][x]];
export const unitAt = (s, x, y) => s.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const living = (s, side) => s.units.filter((u) => u.alive && u.side === side);

// Dijkstra over terrain costs; occupied tiles block, the unit's own tile is free.
export function reachable(s, unit) {
  const best = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, path: [] }]]);
  const queue = [{ x: unit.x, y: unit.y, cost: 0, path: [] }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBoard(x, y)) continue;
      const t = terrainAt(s, x, y);
      if (!isFinite(t.cost)) continue;
      const occ = unitAt(s, x, y);
      if (occ && occ.id !== unit.id) continue;
      const cost = cur.cost + t.cost;
      if (cost > unit.move) continue;
      const prev = best.get(key(x, y));
      if (prev && prev.cost <= cost) continue;
      const node = { x, y, cost, path: [...cur.path, { x, y }] };
      best.set(key(x, y), node);
      queue.push(node);
    }
  }
  return best;
}

// Walls block ranged lines; sampled along the segment between tile centres.
export function hasLine(s, a, b) {
  const steps = 24;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = Math.round(a.x + (b.x - a.x) * t);
    const y = Math.round(a.y + (b.y - a.y) * t);
    if ((x === a.x && y === a.y) || (x === b.x && y === b.y)) continue;
    if (s.map[y][x] === "#") return false;
  }
  return true;
}

export function canHit(s, attacker, target) {
  if (!target.alive || attacker.side === target.side) return false;
  const d = dist(attacker, target);
  if (d < attacker.range[0] || d > attacker.range[1]) return false;
  if (d > 1 && !hasLine(s, attacker, target)) return false;
  return true;
}

export function healTargets(s, unit) {
  if (unit.role !== "healer") return [];
  return living(s, "hero").filter((u) => u.hp < u.maxHp && dist(unit, u) <= 2);
}

// Damage / hit forecast exactly as the combat roll will use it.
export function forecast(s, attacker, target, opts = {}) {
  const tDef = terrainAt(s, target.x, target.y);
  const hillBonus = s.map[attacker.y][attacker.x] === "H" ? 2 : 0;
  const hillHit = s.map[attacker.y][attacker.x] === "H" ? 10 : 0;
  const cover = opts.ignoreCover ? 0 : tDef.cover;
  const dmg = Math.max(1, attacker.atk + hillBonus + (opts.bonusDmg || 0) - target.def - tDef.def);
  const hit = Math.max(5, Math.min(100, attacker.hit + hillHit + (opts.bonusHit || 0) - cover));
  let counter = null;
  if (!opts.noCounter && target.alive && canHit(s, target, attacker)) {
    const c = forecast(s, target, attacker, { noCounter: true });
    counter = { dmg: Math.max(1, Math.ceil(c.dmg * 0.6)), hit: c.hit };
  }
  return { dmg, hit, counter, cover, lethal: dmg >= target.hp };
}

function applyDamage(s, target, amount, events, source) {
  target.hp -= amount;
  events.push({ type: "damage", unit: target, amount });
  if (target.hp <= 0 && target.alive) {
    target.hp = 0; target.alive = false;
    events.push({ type: "death", unit: target });
    s.log.push(`${target.name} is down!`);
    if (source && source.side === "hero") { source.kills++; s.kills++; s.score += 150; }
  }
}

function checkOver(s) {
  if (s.over) return s.over;
  if (living(s, "enemy").length === 0) s.over = "win";
  else if (living(s, "hero").length === 0) s.over = "lose";
  if (s.over === "win") {
    const hpLeft = living(s, "hero").reduce((n, u) => n + u.hp, 0);
    s.score += 500 + hpLeft * 10 + Math.max(0, 12 - s.round) * 40;
  }
  return s.over;
}

// One attack (plus counter). Returns animation events.
export function attack(s, attacker, target, opts = {}) {
  const events = [{ type: "attack", from: attacker, to: target, ranged: dist(attacker, target) > 1 }];
  const f = forecast(s, attacker, target, opts);
  if (s.rng() * 100 < f.hit) {
    const crit = s.rng() < 0.1;
    const dmg = crit ? Math.ceil(f.dmg * 1.5) : f.dmg;
    if (crit) events.push({ type: "crit", unit: target });
    applyDamage(s, target, dmg, events, attacker);
    s.log.push(`${attacker.name} hits ${target.name} for ${dmg}${crit ? " (critical!)" : ""}.`);
    if (attacker.role === "hexer" && target.alive) {
      target.burn = 2;
      s.log.push(`${target.name} is burning!`);
    }
  } else {
    events.push({ type: "miss", unit: target });
    s.log.push(`${attacker.name} misses ${target.name}.`);
  }
  if (target.alive && f.counter && !s.over) {
    events.push({ type: "attack", from: target, to: attacker, ranged: dist(attacker, target) > 1, counter: true });
    if (s.rng() * 100 < f.counter.hit) {
      applyDamage(s, attacker, f.counter.dmg, events, target);
      s.log.push(`${target.name} counters for ${f.counter.dmg}.`);
    } else {
      events.push({ type: "miss", unit: attacker });
      s.log.push(`${target.name}'s counter misses.`);
    }
  }
  attacker.acted = true;
  checkOver(s);
  return events;
}

export function heal(s, healer, target, amount = 10) {
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  healer.acted = true;
  s.log.push(`${healer.name} mends ${target.name} for ${healed} HP.`);
  return [{ type: "heal", unit: target, amount: healed }];
}

// Hero abilities (Q). Each returns events or null when not usable here.
export function abilityTargets(s, unit) {
  if (unit.cooldown > 0 || unit.acted) return [];
  if (unit.role === "blade") return living(s, "enemy").filter((u) => dist(unit, u) === 1);
  if (unit.role === "archer") return living(s, "enemy").filter((u) => canHit(s, unit, u));
  if (unit.role === "mage") return living(s, "enemy").filter((u) => dist(unit, u) <= 3 && hasLine(s, unit, u));
  if (unit.role === "healer") return living(s, "hero").filter((u) => u.hp < u.maxHp && dist(unit, u) <= 3);
  return [];
}

export function useAbility(s, unit, target) {
  const events = [];
  unit.cooldown = 3; unit.acted = true;
  if (unit.role === "blade") {
    events.push({ type: "nova", unit });
    for (const e of living(s, "enemy").filter((u) => dist(unit, u) === 1)) applyDamage(s, e, 7, events, unit);
    s.log.push(`${unit.name} whirls — every adjacent foe takes 7!`);
  } else if (unit.role === "archer") {
    unit.acted = false; // attack() marks it
    return attack(s, unit, target, { ignoreCover: true, bonusHit: 15, bonusDmg: 3 });
  } else if (unit.role === "mage") {
    events.push({ type: "nova", unit: target });
    for (const e of living(s, "enemy").filter((u) => Math.abs(u.x - target.x) <= 1 && Math.abs(u.y - target.y) <= 1)) {
      applyDamage(s, e, 8, events, unit);
    }
    s.log.push(`${unit.name}'s Ember Nova bursts over ${target.name}!`);
  } else if (unit.role === "healer") {
    unit.acted = false;
    return heal(s, unit, target, 14);
  }
  checkOver(s);
  return events;
}

export function moveUnit(s, unit, node) {
  const events = [{ type: "move", unit, path: node.path, from: { x: unit.x, y: unit.y } }];
  unit.x = node.x; unit.y = node.y; unit.moved = true;
  return events;
}

// Start-of-phase upkeep: burn ticks, shrine mending, cooldowns, fresh actions.
export function beginPhase(s, side) {
  const events = [];
  s.phase = side === "hero" ? "player" : "enemy";
  for (const u of living(s, side)) {
    u.moved = false; u.acted = false;
    if (u.cooldown > 0) u.cooldown--;
    if (u.burn > 0) {
      u.burn--;
      s.log.push(`${u.name} burns for 3.`);
      applyDamage(s, u, 3, events, null);
    }
    if (u.alive && s.map[u.y][u.x] === "S" && u.hp < u.maxHp) {
      const healed = Math.min(4, u.maxHp - u.hp);
      u.hp += healed;
      events.push({ type: "heal", unit: u, amount: healed });
      s.log.push(`Lantern light mends ${u.name} for ${healed} HP.`);
    }
  }
  checkOver(s);
  return events;
}

// ---- AI -----------------------------------------------------------------
// Score one (destination, target) plan: expected damage, kill bonus, cover
// for the mover, counter risk, and a pull toward the nearest foe.
function planScore(s, unit, dest, target) {
  const ghost = { ...unit, x: dest.x, y: dest.y };
  let score = terrainAt(s, dest.x, dest.y).cover * 0.06 + terrainAt(s, dest.x, dest.y).def * 1.5;
  if (s.map[dest.y][dest.x] === "H") score += 2;
  if (s.map[dest.y][dest.x] === "S" && unit.hp < unit.maxHp) score += 4;
  const foes = living(s, unit.side === "hero" ? "enemy" : "hero");
  if (target) {
    const f = forecast(s, ghost, target);
    score += (f.dmg * f.hit) / 100 * 2.2;
    if (f.lethal) score += 14 + target.atk;
    score += (1 - target.hp / target.maxHp) * 5; // focus the wounded
    if (target.role === "healer" || target.role === "mage") score += 3;
    if (f.counter) score -= (f.counter.dmg * f.counter.hit) / 100 * 1.1;
    if (unit.hp <= 8 && f.counter && f.counter.dmg >= unit.hp) score -= 10;
  } else if (foes.length) {
    const nearest = Math.min(...foes.map((f) => dist(ghost, f)));
    score += Math.max(0, 9 - nearest) * 1.1;
    // Ranged units keep their distance instead of walking into melee.
    if (unit.range[0] > 1 && nearest <= 1) score -= 8;
  }
  return score;
}

// Best plan for one unit right now: {dest node, target|null, healTarget|null, ability}
export function bestPlan(s, unit) {
  if (unit.role === "healer" && unit.side === "hero") {
    const hurt = living(s, "hero").filter((u) => u.hp < u.maxHp - 3);
    if (hurt.length) {
      let best = null;
      for (const node of reachable(s, unit).values()) {
        for (const ally of hurt) {
          if (Math.abs(node.x - ally.x) + Math.abs(node.y - ally.y) <= 2) {
            const gain = Math.min(10, ally.maxHp - ally.hp) * 2 - node.cost * 0.2;
            if (!best || gain > best.score) best = { dest: node, healTarget: ally, score: gain };
          }
        }
      }
      if (best) return best;
    }
  }
  let best = null;
  const foes = living(s, unit.side === "hero" ? "enemy" : "hero");
  for (const node of reachable(s, unit).values()) {
    const ghost = { ...unit, x: node.x, y: node.y };
    let acted = false;
    for (const foe of foes) {
      if (!canHit(s, ghost, foe)) continue;
      acted = true;
      const score = planScore(s, unit, node, foe);
      if (!best || score > best.score) best = { dest: node, target: foe, score };
    }
    if (!acted) {
      const score = planScore(s, unit, node, null) - 0.01;
      if (!best || score > best.score) best = { dest: node, target: null, score };
    }
  }
  // Ability check from the chosen destination.
  if (best && unit.side === "hero" && unit.cooldown === 0) {
    const ghost = { ...unit, x: best.dest.x, y: best.dest.y, acted: false };
    const targets = abilityTargets(s, ghost);
    if (unit.role === "mage" && targets.length) {
      let bestNova = null;
      for (const t of targets) {
        const inside = foes.filter((e) => Math.abs(e.x - t.x) <= 1 && Math.abs(e.y - t.y) <= 1);
        const value = inside.reduce((n, e) => n + Math.min(8, e.hp), 0) + inside.filter((e) => e.hp <= 8).length * 10;
        if (!bestNova || value > bestNova.value) bestNova = { target: t, value };
      }
      if (bestNova && bestNova.value >= 13) return { dest: best.dest, target: bestNova.target, ability: true, score: best.score + 5 };
    }
    if (unit.role === "blade" && targets.length >= 2) {
      return { dest: best.dest, target: targets[0], ability: true, score: best.score + 5 };
    }
    if (unit.role === "archer" && best.target && terrainAt(s, best.target.x, best.target.y).cover >= 20) {
      return { ...best, ability: true };
    }
  }
  return best;
}

// Execute one unit's whole turn (used by enemy phase and the auto-player).
export function takeTurn(s, unit) {
  const events = [];
  if (!unit.alive || s.over) return events;
  const plan = bestPlan(s, unit);
  if (!plan) { unit.acted = true; return events; }
  if (plan.dest.x !== unit.x || plan.dest.y !== unit.y) events.push(...moveUnit(s, unit, plan.dest));
  if (plan.healTarget && plan.healTarget.alive) events.push(...heal(s, unit, plan.healTarget));
  else if (plan.ability && plan.target && plan.target.alive) events.push(...useAbility(s, unit, plan.target));
  else if (plan.target && plan.target.alive) events.push(...attack(s, unit, plan.target));
  unit.moved = true; unit.acted = true;
  checkOver(s);
  return events;
}

// Full auto-battle for tests/screenshots. passHeroes proves defeat is real.
export function autoBattle(missionIndex, seed, { passHeroes = false, maxRounds = 40 } = {}) {
  const s = newBattle(missionIndex, seed);
  while (!s.over && s.round <= maxRounds) {
    beginPhase(s, "hero");
    if (!passHeroes) for (const u of [...living(s, "hero")]) { if (s.over) break; takeTurn(s, u); }
    if (s.over) break;
    beginPhase(s, "enemy");
    for (const u of [...living(s, "enemy")]) { if (s.over) break; takeTurn(s, u); }
    s.round++;
  }
  return { result: s.over || "draw", rounds: s.round, score: s.score, kills: s.kills,
           heroesLeft: living(s, "hero").length, enemiesLeft: living(s, "enemy").length };
}

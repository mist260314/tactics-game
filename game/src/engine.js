// CHAINLINE engine — pure, deterministic, no DOM. 100% hits, telegraphed
// enemy fire, momentum knockback chains. Imported by main.js and tests.
export const W = 8, H = 7;
export const key = (x, y) => x + ',' + y;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
export const DIRS = [[1,0],[-1,0],[0,1],[0,-1]];

export const KINDS = {
  vanguard:{name:'VANGUARD', side:'hero', hp:6, move:3, blurb:'Punch: 1 dmg, shove 2'},
  rail:{name:'RAILGUNNER', side:'hero', hp:4, move:2, blurb:'Piercing shot: 1 dmg, shove 1'},
  warper:{name:'WARPER', side:'hero', hp:4, move:3, blurb:'Hovers over pits · swap places with any unit in 3 — swap foes into the void!'},
  brute:{name:'BRUTE', side:'enemy', hp:3, move:2, dmg:2, blurb:'Telegraphs a crushing blow'},
  lancer:{name:'LANCER', side:'enemy', hp:3, move:2, dmg:2, blurb:'Telegraphs a beam line'},
  mortar:{name:'MORTAR', side:'enemy', hp:3, move:1, dmg:2, blurb:'Telegraphs a cross blast'},
  titan:{name:'TITAN', side:'enemy', hp:13, move:1, dmg:3, blurb:'Beam + cross. Cannot be shoved'},
};

// Legend: # wall  B barrel  O pit  ^ high ground  C cover plate
// V/R/W heroes  b/l/m enemies  T titan
export const MISSIONS = [
  { name:'MISSION 1 · FIRST SHOVE', tip:'Click the VANGUARD, then click the BRUTE twice: shove it into the pit!',
    rows:[
      '........',
      '.V...bO.',
      '....#...',
      '.R....l.',
      '...CC...',
      '.W..B...',
      '........'] },
  { name:'MISSION 2 · CROSSFIRE', tip:'Red cells are enemy fire next turn. Shove enemies into each other\'s lines!',
    rows:[
      '..#.....',
      '.V..b.B.',
      '....C.l.',
      '.R..#...',
      '...m..B.',
      '.W..^...',
      '..C...b.'] },
  { name:'MISSION 3 · POWDER ROOM', tip:'Barrels blast everything beside them — and chain into other barrels.',
    rows:[
      '.B....B.',
      '.V.b..l.',
      '..##....',
      '.R.B.m..',
      '....##..',
      '.W.l.B..',
      '.C....^.'] },
  { name:'MISSION 4 · THE GAUNTLET', tip:'Swap a LANCER into its own squad\'s beam. Cover plates blunt enemy fire.',
    rows:[
      '..#..l..',
      '.V.C.b..',
      '....#...',
      '.R.m..B.',
      '...C..l.',
      '.W..b...',
      '..^...m.'] },
  { name:'MISSION 5 · TITAN', tip:'The TITAN cannot be shoved — crash its escorts into it and turn its beam on them.',
    rows:[
      '...##...',
      '.V....l.',
      '..C.T...',
      '.R..B.b.',
      '....C...',
      '.W..m...',
      '...^....'] },
];

export const UPGRADES = [
  { id:'pistons', icon:'⇶', name:'HEAVY PISTONS', text:'VANGUARD shoves +1 farther.' },
  { id:'overcharge', icon:'⚡', name:'OVERCHARGE', text:'RAILGUNNER shots deal +1 damage.' },
  { id:'phaseshock', icon:'◎', name:'PHASE SHOCK', text:'Swapped enemies are stunned for a turn.' },
  { id:'momentum', icon:'✦', name:'MOMENTUM CORE', text:'Crash damage +1.' },
  { id:'plating', icon:'⬢', name:'REACTIVE PLATING', text:'All heroes +1 max HP, heal 2.' },
  { id:'servos', icon:'➤', name:'SERVO LEGS', text:'All heroes +1 movement.' },
];

let uid = 1;
export function makeUnit(kind, x, y) {
  const k = KINDS[kind];
  return { id: uid++, kind, side: k.side, name: k.name, x, y,
    hp: k.hp, max: k.hp, move: k.move, dmg: k.dmg || 0,
    moved: false, acted: false, stunned: false, intent: null, px: x, py: y };
}

export function newGame() {
  uid = 1;
  return { mission: 0, turn: 1, phase: 'player', units: [], terrain: {},
    upgrades: [], log: [], stats: { kills: 0, chains: 0, friendly: 0, crashes: 0 },
    banner: '', over: false, won: false, seed: 1 };
}

export function loadMission(g, idx, keepHeroes) {
  const m = MISSIONS[idx];
  g.mission = idx; g.turn = 1; g.phase = 'player'; g.over = false; g.won = false;
  g.terrain = {};
  const heroesBefore = {};
  if (keepHeroes) for (const u of g.units) if (u.side === 'hero') heroesBefore[u.kind] = u;
  g.units = [];
  const heroAt = { V:'vanguard', R:'rail', W:'warper' };
  const foeAt = { b:'brute', l:'lancer', m:'mortar', T:'titan' };
  m.rows.forEach((row, y) => {
    [...row].forEach((c, x) => {
      if (c === '#') g.terrain[key(x,y)] = 'wall';
      else if (c === 'B') g.terrain[key(x,y)] = 'barrel';
      else if (c === 'O') g.terrain[key(x,y)] = 'pit';
      else if (c === '^') g.terrain[key(x,y)] = 'high';
      else if (c === 'C') g.terrain[key(x,y)] = 'cover';
      else if (heroAt[c]) {
        const old = heroesBefore[heroAt[c]];
        const u = makeUnit(heroAt[c], x, y);
        if (old) { u.max = old.max; u.hp = Math.min(u.max, old.hp + 2); }
        if (g.upgrades.includes('servos')) u.move += 1;
        g.units.push(u);
      } else if (foeAt[c]) g.units.push(makeUnit(foeAt[c], x, y));
    });
  });
  for (const u of g.units) if (u.side === 'enemy') setIntent(g, u);
  log(g, m.name + ' — ' + m.tip);
  return g;
}

export function log(g, s) { g.log.push(s); if (g.log.length > 40) g.log.shift(); }
export const unitAt = (g, x, y) => g.units.find(u => u.hp > 0 && u.x === x && u.y === y) || null;
export const terrainAt = (g, x, y) => g.terrain[key(x,y)] || 'floor';
export const heroes = g => g.units.filter(u => u.side === 'hero' && u.hp > 0);
export const enemies = g => g.units.filter(u => u.side === 'enemy' && u.hp > 0);
const blocked = (g, x, y) => !inBoard(x,y) || ['wall','barrel','pit'].includes(terrainAt(g,x,y));

export function reachable(g, u) {
  const seen = new Map([[key(u.x,u.y), 0]]);
  const q = [[u.x, u.y, 0]];
  while (q.length) {
    const [x, y, d] = q.shift();
    if (d >= u.move) continue;
    for (const [dx, dy] of DIRS) {
      const nx = x+dx, ny = y+dy, k = key(nx,ny);
      const pitOk = u.kind === 'warper' && terrainAt(g,nx,ny) === 'pit';
      if (seen.has(k) || (blocked(g,nx,ny) && !pitOk) || unitAt(g,nx,ny)) continue;
      seen.set(k, d+1); q.push([nx, ny, d+1]);
    }
  }
  seen.delete(key(u.x,u.y));
  return [...seen.keys()].map(k => k.split(',').map(Number));
}

// Cells an enemy's telegraphed attack will hit, computed from where it
// stands NOW — shove it and its fire moves with it. That is the whole game.
export function intentCells(g, u) {
  if (!u.intent || u.hp <= 0) return [];
  const cells = [];
  const addBeam = (dx, dy) => {
    let x = u.x, y = u.y;
    for (let i = 0; i < 8; i++) {
      x += dx; y += dy;
      if (!inBoard(x,y)) break;
      cells.push([x,y]);
      const t = terrainAt(g,x,y);
      if (t === 'wall' || t === 'barrel') break;
    }
  };
  const it = u.intent;
  if (it.type === 'blow') { if (inBoard(u.x+it.dx, u.y+it.dy)) cells.push([u.x+it.dx, u.y+it.dy]); }
  if (it.type === 'beam' || it.type === 'titan') addBeam(it.dx, it.dy);
  if (it.type === 'cross' || it.type === 'titan') {
    for (const [dx,dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]) {
      const x = it.tx+dx, y = it.ty+dy;
      if (inBoard(x,y)) cells.push([x,y]);
    }
  }
  return cells;
}

function nearestHero(g, u) {
  let best = null, bd = 1e9;
  for (const h of heroes(g)) {
    const d = Math.abs(h.x-u.x) + Math.abs(h.y-u.y);
    if (d < bd) { bd = d; best = h; }
  }
  return best;
}

export function setIntent(g, u) {
  const h = nearestHero(g, u);
  if (!h) { u.intent = null; return; }
  const dx = Math.sign(h.x - u.x), dy = Math.sign(h.y - u.y);
  const horiz = Math.abs(h.x-u.x) >= Math.abs(h.y-u.y);
  if (u.kind === 'brute') u.intent = { type:'blow', dx: horiz ? dx : 0, dy: horiz ? 0 : dy };
  else if (u.kind === 'lancer') u.intent = { type:'beam', dx: horiz ? (dx||1) : 0, dy: horiz ? 0 : (dy||1) };
  else if (u.kind === 'mortar') u.intent = { type:'cross', tx: h.x, ty: h.y };
  else if (u.kind === 'titan') u.intent = { type:'titan', dx: horiz ? (dx||-1) : 0, dy: horiz ? 0 : (dy||1), tx: h.x, ty: h.y };
}

function damage(g, u, amount, events, source) {
  if (u.hp <= 0 || amount <= 0) return;
  let amt = amount;
  if (source === 'enemyfire' && terrainAt(g,u.x,u.y) === 'cover') {
    amt = Math.max(0, amt - 1);
    if (amt < amount) events.push({ t:'text', x:u.x, y:u.y, s:'COVER −1', c:'#7ee2ff' });
  }
  u.hp -= amt;
  events.push({ t:'hit', x:u.x, y:u.y, amt, id:u.id });
  if (u.hp <= 0) {
    events.push({ t:'die', x:u.x, y:u.y, id:u.id, name:u.name, side:u.side });
    if (u.side === 'enemy') g.stats.kills++;
    log(g, u.name + ' destroyed!');
  }
}

export function explodeBarrel(g, x, y, events, depth = 0) {
  if (terrainAt(g,x,y) !== 'barrel') return;
  delete g.terrain[key(x,y)];
  events.push({ t:'boom', x, y });
  if (depth > 0) { g.stats.chains++; events.push({ t:'text', x, y, s:'CHAIN!', c:'#ffd166' }); }
  for (const [dx,dy] of DIRS) {
    const nx = x+dx, ny = y+dy;
    const u = unitAt(g,nx,ny);
    if (u) damage(g, u, 2, events, 'blast');
    if (terrainAt(g,nx,ny) === 'barrel') explodeBarrel(g, nx, ny, events, depth+1);
  }
}

// Shove a unit step by step. Walls, barrels and bodies stop it with crash
// damage; pits and the island edge are fatal. Returns via events.
export function pushUnit(g, u, dx, dy, dist, events) {
  if (u.kind === 'titan') {
    events.push({ t:'text', x:u.x, y:u.y, s:'IMMOVABLE', c:'#ffb3b3' });
    return;
  }
  const crash = 1 + (g.upgrades.includes('momentum') ? 1 : 0);
  for (let i = 0; i < dist; i++) {
    const nx = u.x + dx, ny = u.y + dy;
    if (!inBoard(nx,ny) || terrainAt(g,nx,ny) === 'pit') {
      u.x = nx; u.y = ny; u.hp = 0;
      events.push({ t:'fall', x:nx, y:ny, id:u.id, name:u.name });
      if (u.side === 'enemy') g.stats.kills++;
      events.push({ t:'text', x:Math.max(0,Math.min(W-1,nx)), y:Math.max(0,Math.min(H-1,ny)), s:'INTO THE VOID!', c:'#ffd166' });
      log(g, u.name + ' shoved into the void!');
      return;
    }
    const t = terrainAt(g,nx,ny);
    const other = unitAt(g,nx,ny);
    if (t === 'wall' || t === 'barrel' || other) {
      g.stats.crashes++;
      events.push({ t:'crash', x:u.x, y:u.y });
      events.push({ t:'text', x:u.x, y:u.y, s:'CRASH! −'+crash, c:'#ffd166' });
      damage(g, u, crash, events, 'crash');
      if (other) damage(g, other, crash, events, 'crash');
      if (t === 'barrel') explodeBarrel(g, nx, ny, events);
      return;
    }
    u.x = nx; u.y = ny;
    events.push({ t:'slide', id:u.id, x:nx, y:ny });
  }
}

export function attackTargets(g, u) {
  const out = [];
  if (u.kind === 'vanguard') {
    for (const e of enemies(g))
      if (Math.abs(e.x-u.x)+Math.abs(e.y-u.y) === 1) out.push(e);
  } else if (u.kind === 'rail') {
    for (const [dx,dy] of DIRS) {
      let x = u.x, y = u.y;
      for (let i = 0; i < 6; i++) {
        x += dx; y += dy;
        if (!inBoard(x,y)) break;
        const t = terrainAt(g,x,y);
        if (t === 'wall') break;
        const v = unitAt(g,x,y);
        if (v && v.side === 'enemy') out.push(v);
        if (t === 'barrel') { out.push({ barrel:true, x, y, id:-x*10-y, name:'BARREL' }); break; }
      }
    }
  } else if (u.kind === 'warper') {
    for (const v of g.units)
      if (v.hp > 0 && v.id !== u.id && Math.abs(v.x-u.x)+Math.abs(v.y-u.y) <= 3) out.push(v);
  }
  return out;
}

// Apply a hero action. target: unit (or {barrel,x,y}). Mutates g, returns events.
export function applyAttack(g, u, target) {
  const events = [];
  u.acted = true;
  const highBonus = terrainAt(g,u.x,u.y) === 'high' ? 1 : 0;
  if (u.kind === 'vanguard') {
    const dx = Math.sign(target.x-u.x), dy = Math.sign(target.y-u.y);
    events.push({ t:'punch', x:target.x, y:target.y, id:u.id });
    damage(g, target, 1 + highBonus, events, 'hero');
    if (target.hp > 0) pushUnit(g, target, dx, dy, 2 + (g.upgrades.includes('pistons') ? 1 : 0), events);
  } else if (u.kind === 'rail') {
    const dx = Math.sign(target.x-u.x), dy = Math.sign(target.y-u.y);
    events.push({ t:'beam', x:u.x, y:u.y, dx, dy, friendly:true });
    // collect line, resolve farthest first so shoves don't block each other
    const line = [];
    let x = u.x, y = u.y;
    for (let i = 0; i < 6; i++) {
      x += dx; y += dy;
      if (!inBoard(x,y)) break;
      const t = terrainAt(g,x,y);
      if (t === 'wall') break;
      const v = unitAt(g,x,y);
      if (v && v.side === 'enemy') line.push(v);
      if (t === 'barrel') { line.push({ barrel:true, x, y }); break; }
    }
    const dmg = 1 + highBonus + (g.upgrades.includes('overcharge') ? 1 : 0);
    for (const v of line.reverse()) {
      if (v.barrel) explodeBarrel(g, v.x, v.y, events);
      else { damage(g, v, dmg, events, 'hero'); if (v.hp > 0) pushUnit(g, v, dx, dy, 1, events); }
    }
  } else if (u.kind === 'warper') {
    events.push({ t:'swap', x:u.x, y:u.y, x2:target.x, y2:target.y });
    const tx = target.x, ty = target.y;
    target.x = u.x; target.y = u.y; u.x = tx; u.y = ty;
    if (terrainAt(g, target.x, target.y) === 'pit' && target.kind !== 'warper') {
      target.hp = 0;
      events.push({ t:'fall', x:target.x, y:target.y, id:target.id, name:target.name });
      events.push({ t:'text', x:target.x, y:target.y, s:'PIT KILL!', c:'#ffd166' });
      if (target.side === 'enemy') g.stats.kills++;
      log(g, target.name + ' swapped over the void!');
    }
    if (target.side === 'enemy' && g.upgrades.includes('phaseshock')) {
      target.stunned = true;
      events.push({ t:'text', x:target.x, y:target.y, s:'STUNNED', c:'#c39bff' });
    }
    log(g, 'WARPER swaps with ' + target.name + '.');
  }
  checkEnd(g, events);
  return events;
}

// Preview: simulate on a deep clone, describe the outcome, never mutate g.
export function previewAttack(g, u, target) {
  const clone = JSON.parse(JSON.stringify(g));
  const cu = clone.units.find(v => v.id === u.id);
  let ct = target.barrel ? { barrel:true, x:target.x, y:target.y }
    : clone.units.find(v => v.id === target.id);
  const before = new Map(g.units.map(v => [v.id, v.hp]));
  const events = applyAttack(clone, cu, ct);
  const lines = [];
  for (const v of clone.units) {
    const b = before.get(v.id);
    if (b === undefined) continue;
    if (v.hp <= 0 && b > 0) lines.push(v.name + ' DESTROYED');
    else if (v.hp < b) lines.push(v.name + ' −' + (b - v.hp) + ' HP');
    const orig = g.units.find(w => w.id === v.id);
    if (orig && (v.x !== orig.x || v.y !== orig.y) && v.hp > 0 && v.hp === b)
      lines.push(v.name + ' → (' + (v.x+1) + ',' + (v.y+1) + ')');
  }
  if (events.some(e => e.t === 'boom')) lines.push('Barrel blast: 2 dmg beside it');
  if (!lines.length) lines.push('Reposition only — check the red cells!');
  // danger after: hero cells covered by intents in the clone
  const danger = new Set();
  for (const e of enemies(clone)) for (const [x,y] of intentCells(clone, e)) danger.add(key(x,y));
  const exposed = heroes(clone).filter(h => danger.has(key(h.x,h.y))).map(h => h.name);
  // ghost-preview data: where units land, where moved enemies will now
  // fire, which heroes escape the red, and who takes how much damage
  const moved = [], dmgById = {};
  for (const v of clone.units) {
    const orig = g.units.find(w => w.id === v.id);
    if (!orig) continue;
    if (v.hp < orig.hp) dmgById[v.id] = orig.hp - Math.max(0, v.hp);
    if ((v.x !== orig.x || v.y !== orig.y) && inBoard(v.x, v.y))
      moved.push({ id: v.id, kind: v.kind, side: v.side, fx: orig.x, fy: orig.y,
        x: v.x, y: v.y, dead: v.hp <= 0 });
  }
  const shifted = [];
  for (const m of moved) {
    if (m.side !== 'enemy' || m.dead) continue;
    const ce = clone.units.find(v => v.id === m.id);
    for (const [x,y] of intentCells(clone, ce)) shifted.push([x,y]);
  }
  const dangerBefore = new Set();
  for (const e of enemies(g)) for (const [x,y] of intentCells(g, e)) dangerBefore.add(key(x,y));
  const saved = heroes(clone)
    .filter(h => { const o = g.units.find(w => w.id === h.id);
      return o && dangerBefore.has(key(o.x,o.y)) && !danger.has(key(h.x,h.y)); })
    .map(h => h.name);
  return { lines, exposed, events, moved, shifted, saved, dmgById };
}

export function enemyPhase(g) {
  const events = [];
  // 1) telegraphed fire executes from current positions — friendly fire counts
  for (const e of enemies(g)) {
    if (e.stunned) { events.push({ t:'text', x:e.x, y:e.y, s:'STUNNED', c:'#c39bff' }); continue; }
    const cells = intentCells(g, e);
    if (!cells.length) continue;
    events.push({ t:'fire', id:e.id, cells, kind:e.kind });
    const hitBarrels = [];
    for (const [x,y] of cells) {
      const v = unitAt(g,x,y);
      if (v && v.id !== e.id) {
        if (v.side === 'enemy') { g.stats.friendly++; events.push({ t:'text', x, y, s:'FRIENDLY FIRE!', c:'#ffd166' }); }
        damage(g, v, e.dmg, events, 'enemyfire');
      }
      if (terrainAt(g,x,y) === 'barrel') hitBarrels.push([x,y]);
    }
    for (const [x,y] of hitBarrels) explodeBarrel(g, x, y, events);
    if (checkEnd(g, events)) return events;
  }
  // 2) survivors move, then telegraph their next attack
  for (const e of enemies(g)) {
    if (e.stunned) { e.stunned = false; e.intent = null; setIntent(g, e); continue; }
    moveEnemy(g, e, events);
    setIntent(g, e);
  }
  for (const h of heroes(g)) { h.moved = false; h.acted = false; }
  g.turn++;
  g.phase = 'player';
  log(g, 'Turn ' + g.turn + ' — red cells fire at the end of your turn.');
  checkEnd(g, events);
  return events;
}

function moveEnemy(g, e, events) {
  const spots = [[e.x, e.y], ...reachable(g, e)];
  let best = [e.x, e.y], bestScore = -1e9;
  for (const [x,y] of spots) {
    let score = 0;
    const fake = { ...e, x, y };
    const h = nearestHero(g, fake);
    if (!h) break;
    const d = Math.abs(h.x-x) + Math.abs(h.y-y);
    if (e.kind === 'brute') score = (d === 1 ? 100 : 0) - d * 4;
    else if (e.kind === 'lancer') score = ((h.x === x || h.y === y) ? 80 : 0) - Math.abs(d - 3) * 6;
    else if (e.kind === 'mortar') score = -Math.abs(d - 4) * 6;
    else score = -Math.abs(d - 3) * 6;
    if (terrainAt(g,x,y) === 'cover') score += 3;
    // avoid standing in a teammate's telegraphed line when possible
    for (const o of enemies(g)) {
      if (o.id === e.id) continue;
      if (intentCells(g, o).some(([cx,cy]) => cx === x && cy === y)) score -= 25;
    }
    if (score > bestScore) { bestScore = score; best = [x,y]; }
  }
  if (best[0] !== e.x || best[1] !== e.y) {
    e.x = best[0]; e.y = best[1];
    events.push({ t:'slide', id:e.id, x:e.x, y:e.y });
  }
}

export function checkEnd(g, events = []) {
  if (g.over) return true;
  if (enemies(g).length === 0) {
    g.over = true; g.won = true;
    events.push({ t:'missionwon' });
    log(g, MISSIONS[g.mission].name + ' cleared!');
    return true;
  }
  if (heroes(g).length === 0) {
    g.over = true; g.won = false;
    events.push({ t:'missionlost' });
    log(g, 'Squad destroyed.');
    return true;
  }
  return false;
}

export function upgradeChoices(g) {
  const pool = UPGRADES.filter(u => !g.upgrades.includes(u.id));
  if (!pool.length) return [];
  const a = pool[(g.mission * 2) % pool.length];
  const b = pool[(g.mission * 2 + 3) % pool.length];
  return a.id === b.id ? [a] : [a, b];
}

export function applyUpgrade(g, id) {
  g.upgrades.push(id);
  if (id === 'plating') for (const h of heroes(g)) { h.max += 1; h.hp = Math.min(h.max, h.hp + 2); }
  if (id === 'servos') for (const h of heroes(g)) h.move += 1;
}

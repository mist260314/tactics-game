// Headless engine tests: node tests.mjs
import * as E from './game/src/engine.js';
let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; } else { fail++; console.log('FAIL', name); } };
const fresh = (m = 0) => { const g = E.newGame(); E.loadMission(g, m, false); return g; };
const find = (g, k) => g.units.find(u => u.kind === k);

// missions load with heroes + enemies + intents
for (let i = 0; i < 5; i++) {
  const g = fresh(i);
  ok(E.heroes(g).length === 3, 'mission ' + i + ' heroes');
  ok(E.enemies(g).length >= 2, 'mission ' + i + ' enemies');
  ok(E.enemies(g).every(e => e.intent), 'mission ' + i + ' intents telegraphed');
}
// movement BFS respects walls/units/range
{
  const g = fresh(0), v = find(g, 'vanguard');
  const cells = E.reachable(g, v);
  ok(cells.length > 0 && cells.every(([x, y]) => Math.abs(x - v.x) + Math.abs(y - v.y) <= 3), 'reachable within move');
  ok(!cells.some(([x, y]) => E.terrainAt(g, x, y) === 'wall'), 'reachable avoids walls');
}
// tutorial shove into pit kills
{
  const g = fresh(0), v = find(g, 'vanguard'), b = find(g, 'brute');
  v.x = 4; v.y = 1;
  ok(E.attackTargets(g, v).includes(b), 'vanguard adjacent target');
  E.applyAttack(g, v, b);
  ok(b.hp <= 0, 'brute shoved into pit dies');
}
// preview does not mutate
{
  const g = fresh(1), v = find(g, 'vanguard'), b = find(g, 'brute');
  v.x = 3; v.y = 1; b.x = 4; b.y = 1;
  const before = JSON.stringify(g.units.map(u => [u.x, u.y, u.hp]));
  const pv = E.previewAttack(g, v, b);
  ok(JSON.stringify(g.units.map(u => [u.x, u.y, u.hp])) === before, 'preview pure');
  ok(pv.lines.length > 0, 'preview describes outcome');
}
// crash into wall damages both sides of collision
{
  const g = fresh(1), v = find(g, 'vanguard'), b = find(g, 'brute');
  // wall at (2,0); put brute at (3,0), vanguard at (4,0) punch west
  b.x = 3; b.y = 0; v.x = 4; v.y = 0;
  const hp = b.hp;
  E.applyAttack(g, v, b);
  ok(b.hp <= hp - 2, 'punch + wall crash damage');
  ok(b.x === 3, 'crash stops movement');
}
// barrel chain explosion
{
  const g = fresh(2);
  const barrels = Object.entries(g.terrain).filter(([, t]) => t === 'barrel');
  ok(barrels.length >= 4, 'powder room barrels');
  const ev = [];
  const [k] = barrels[0]; const [x, y] = k.split(',').map(Number);
  E.explodeBarrel(g, x, y, ev);
  ok(ev.some(e => e.t === 'boom'), 'barrel explodes');
  ok(E.terrainAt(g, x, y) !== 'barrel', 'barrel consumed');
}
// rail pierces a line and shoves
{
  const g = fresh(2), r = find(g, 'rail');
  const foes = E.enemies(g);
  r.x = 0; r.y = 1; foes[0].x = 3; foes[0].y = 1; foes[1].x = 5; foes[1].y = 1;
  const h0 = foes[0].hp, h1 = foes[1].hp;
  E.applyAttack(g, r, foes[0]);
  ok(foes[0].hp < h0 && foes[1].hp < h1, 'rail pierces both');
}
// warper swap + phase shock stun
{
  const g = fresh(0), w = find(g, 'warper'), l = find(g, 'lancer');
  w.x = 4; w.y = 3; l.x = 6; l.y = 3;
  E.applyUpgrade(g, 'phaseshock');
  E.applyAttack(g, w, l);
  ok(w.x === 6 && l.x === 4, 'swap positions');
  ok(l.stunned, 'phase shock stuns');
}
// friendly fire: shoved lancer beam hits its own brute
{
  const g = fresh(1), l = find(g, 'lancer'), b = find(g, 'brute');
  // lancer at (6,2) beaming west; brute stands in the line at (4,2)
  l.x = 6; l.y = 2; b.x = 4; b.y = 2;
  for (const h of E.heroes(g)) { h.x = 0; h.y = 6; }
  E.heroes(g)[1].x = 1; E.heroes(g)[2].x = 2;
  l.intent = { type: 'beam', dx: -1, dy: 0 };
  b.intent = { type: 'blow', dx: 0, dy: 1 };
  for (const e of E.enemies(g)) if (e !== l && e !== b) e.intent = { type: 'blow', dx: 0, dy: -1 };
  const hp = b.hp;
  E.enemyPhase(g);
  ok(b.hp < hp, 'enemy beam friendly-fires brute');
  ok(g.stats.friendly >= 1, 'friendly fire counted');
}
// cover blunts enemy fire
{
  const g = fresh(1), v = find(g, 'vanguard'), m = find(g, 'mortar');
  v.x = 4; v.y = 2; // cover tile in mission 2
  ok(E.terrainAt(g, 4, 2) === 'cover', 'cover tile exists');
  m.intent = { type: 'cross', tx: 4, ty: 2 };
  for (const e of E.enemies(g)) if (e !== m) e.intent = { type: 'blow', dx: 0, dy: -1 };
  const hp = v.hp;
  E.enemyPhase(g);
  ok(v.hp === hp - 1, 'cover reduces 2 dmg to 1');
}
// titan immovable but crashable
{
  const g = fresh(4), v = find(g, 'vanguard'), b = find(g, 'brute'), t = find(g, 'titan');
  v.x = 6; v.y = 2; b.x = 5; b.y = 2;
  const thp = t.hp;
  E.applyAttack(g, v, b);
  ok(t.x === 4 && t.y === 2, 'titan does not move');
  ok(t.hp < thp, 'crashing escort damages titan');
}
// enemy phase resets heroes, advances turn, re-telegraphs
{
  const g = fresh(0);
  for (const h of E.heroes(g)) { h.acted = true; h.moved = true; h.x = 0; }
  E.heroes(g)[1].y = 2; E.heroes(g)[2].y = 4;
  E.enemyPhase(g);
  ok(g.turn === 2, 'turn advances');
  ok(E.heroes(g).every(h => !h.acted && !h.moved), 'heroes reset');
  ok(E.enemies(g).every(e => e.intent), 'new intents set');
}
// win detection + upgrades
{
  const g = fresh(0);
  for (const e of E.enemies(g)) e.hp = 0;
  ok(E.checkEnd(g) && g.won, 'mission won when enemies cleared');
  const choices = E.upgradeChoices(g);
  ok(choices.length === 2, 'two upgrade choices');
  E.applyUpgrade(g, 'plating');
  ok(E.heroes(g).every(h => h.max >= 5), 'plating raises max hp');
}
// full AI-vs-AI soak: enemy phases never crash, game terminates or progresses
{
  const g = fresh(1);
  for (let i = 0; i < 30 && !g.over; i++) {
    for (const h of E.heroes(g)) {
      const t = E.attackTargets(g, h).find(t => !t.barrel && t.side === 'enemy');
      if (t) E.applyAttack(g, h, t); else h.acted = true;
      if (g.over) break;
    }
    if (!g.over) E.enemyPhase(g);
  }
  ok(g.turn > 1 || g.over, 'soak progresses without crash');
}

// WARPER hover: can stand on pit, swap foe into void
{
  const g = fresh(0), w = find(g, 'warper'), b = find(g, 'brute');
  w.x = 4; w.y = 1; b.x = 0; b.y = 6; // pit at (6,1), path clear
  ok(E.reachable(g, w).some(([x,y]) => x === 6 && y === 1), 'warper can hover onto pit');
  w.x = 6; w.y = 1; b.x = 5; b.y = 1;
  E.applyAttack(g, w, b);
  ok(b.hp <= 0, 'swap into pit kills brute');
  ok(w.hp > 0 && w.x === 5, 'warper lands safely');
}
// ghost preview data: shifted fire cells + damage map
{
  const g = fresh(1), v = find(g, 'vanguard'), b = find(g, 'brute');
  v.x = 3; v.y = 1; b.x = 4; b.y = 1;
  const pv = E.previewAttack(g, v, b);
  ok(Array.isArray(pv.moved) && Array.isArray(pv.shifted), 'preview carries ghost data');
  ok(pv.dmgById[b.id] >= 1, 'preview damage map');
}
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

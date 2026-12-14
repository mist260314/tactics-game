// CHAINLINE — telegraphed friendly-fire tactics.
// Enemy fire is fully telegraphed; every hero attack shoves. Push enemies
// into pits, barrels, walls — and into each other's red lines of fire.
import * as E from './engine.js';
import { sfx, setMuted, isMuted } from './audio.js';

const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
const $ = id => document.getElementById(id);
const TW = 110, TH = 55, OX = 446, OY = 116;
const iso = (x, y) => [OX + (x - y) * TW / 2, OY + (x + y) * TH / 2];
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

let g = E.newGame(); E.loadMission(g, 0, false);
let demo = E.newGame(); E.loadMission(demo, 1, false);
let mode = 'title';            // title | play | upgrade | over
let sel = null, pending = null, hover = null, undoInfo = null;
let particles = [], floaters = [], beams = [], shake = 0, freeze = 0;
let attractTimer = 0, attractSteps = 0, time = 0, busy = 0;
let previewCache = null;

const COLORS = {
  vanguard:'#2ee6c8', rail:'#37b6ff', warper:'#c39bff',
  brute:'#ff5d5d', lancer:'#ff9f43', mortar:'#ff5da2', titan:'#ff3838',
};
const ICON = { vanguard:'⬢', rail:'➤', warper:'◎', brute:'✊', lancer:'⚡', mortar:'✸', titan:'♜' };

function syncPx(game) { for (const u of game.units) { u.px = u.x; u.py = u.y; } }
syncPx(g); syncPx(demo);

// ---------- FX ----------
function burst(x, y, color, n = 22, speed = 3.2) {
  const [sx, sy] = iso(x, y);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = (0.4 + Math.random()) * speed;
    particles.push({ x: sx, y: sy - 26, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2.2,
      life: 1, decay: 0.02 + Math.random() * 0.025, color, r: 2 + Math.random() * 4 });
  }
}
function floater(x, y, s, color = '#fff', big = false) {
  const [sx, sy] = iso(x, y);
  floaters.push({ x: sx, y: sy - 74, s, color, life: 1, big });
}
function applyFx(events) {
  for (const e of events) {
    if (e.t === 'hit') { burst(e.x, e.y, '#ffd166', 12, 2.4); floater(e.x, e.y, '−' + e.amt, '#ffd166'); sfx.hurt(); }
    if (e.t === 'crash') { burst(e.x, e.y, '#ffffff', 26, 3.6); shake = Math.max(shake, 7); freeze = Math.max(freeze, 3); sfx.crash(); }
    if (e.t === 'boom') { burst(e.x, e.y, '#ff9f43', 46, 4.6); burst(e.x, e.y, '#ffd166', 30, 3); shake = Math.max(shake, 11); freeze = Math.max(freeze, 4); sfx.boom(); }
    if (e.t === 'die') { burst(e.x, e.y, e.side === 'hero' ? '#37b6ff' : '#ff5d5d', 34, 3.8); floater(e.x, e.y, e.name + ' DOWN', '#ffb3b3', true); sfx.die(); }
    if (e.t === 'fall') { floater(e.x, e.y, 'VOID!', '#ffd166', true); sfx.die(); }
    if (e.t === 'text') floater(e.x, e.y, e.s, e.c || '#fff', /CRASH|CHAIN|FRIENDLY|VOID/.test(e.s));
    if (e.t === 'punch') sfx.punch();
    if (e.t === 'beam') { beams.push({ x: e.x, y: e.y, dx: e.dx, dy: e.dy, life: 1, friendly: true }); sfx.rail(); }
    if (e.t === 'swap') { burst(e.x, e.y, '#c39bff', 18, 2.6); burst(e.x2, e.y2, '#c39bff', 18, 2.6); sfx.swap(); }
    if (e.t === 'fire') {
      sfx.fire();
      for (const [x, y] of e.cells) burst(x, y, '#ff5d5d', 7, 2);
      shake = Math.max(shake, 5);
    }
  }
}

// ---------- game flow ----------
function startGame() {
  g = E.newGame(); E.loadMission(g, 0, false); syncPx(g);
  mode = 'play'; sel = E.heroes(g)[0]; pending = null; undoInfo = null;
  $('playBtn').style.display = 'none'; $('overlay').style.display = 'none';
  updateButtons(); sfx.turn();
}
function afterAction() {
  updateButtons();
  if (g.over) { busy = 55; setTimeout(missionEnd, 850); }
}
function missionEnd() {
  if (!g.won) {
    mode = 'over'; sfx.lose();
    showOverlay('<h2>SQUAD LOST</h2><p>The red cells always tell the truth. Shove the shooters, ' +
      'not just the targets — their fire moves with them.</p>' +
      '<button class="btn" id="againBtn">↻ TRY AGAIN</button>');
    $('againBtn').onclick = startGame; return;
  }
  if (g.mission >= E.MISSIONS.length - 1) {
    mode = 'over'; sfx.win();
    const s = g.stats;
    showOverlay('<h2>★ CHAINLINE COMPLETE ★</h2><p>The TITAN falls to its own crossfire.<br>' +
      'Kills ' + s.kills + ' · Crashes ' + s.crashes + ' · Chain blasts ' + s.chains +
      ' · Friendly-fire hits ' + s.friendly + '</p>' +
      '<button class="btn" id="againBtn">↻ PLAY AGAIN</button>');
    $('againBtn').onclick = startGame; return;
  }
  mode = 'upgrade'; sfx.upgrade();
  const choices = E.upgradeChoices(g);
  showOverlay('<h2>MISSION CLEAR</h2><p>Choose one upgrade. Heroes patch +2 HP.</p><div class="cards">' +
    choices.map(c => '<div class="ucard" data-id="' + c.id + '"><div class="ic">' + c.icon +
      '</div><h3>' + c.name + '</h3><p>' + c.text + '</p></div>').join('') + '</div>');
  document.querySelectorAll('.ucard').forEach(el => el.onclick = () => {
    E.applyUpgrade(g, el.dataset.id);
    E.loadMission(g, g.mission + 1, true); syncPx(g);
    mode = 'play'; sel = E.heroes(g)[0]; pending = null; undoInfo = null;
    $('overlay').style.display = 'none'; updateButtons(); sfx.turn();
  });
}
function showOverlay(html) { const o = $('overlay'); o.innerHTML = html; o.style.display = 'flex'; }

function executePending() {
  if (!sel || !pending || busy > 0) return;
  const events = E.applyAttack(g, sel, pending);
  applyFx(events);
  pending = null; previewCache = null; undoInfo = null;
  const next = E.heroes(g).find(h => !h.acted);
  if (next && sel.acted) sel = next;
  afterAction();
}
function endTurn() {
  if (mode !== 'play' || busy > 0 || g.over) return;
  pending = null; undoInfo = null; busy = 40;
  const events = E.enemyPhase(g);
  applyFx(events);
  sel = E.heroes(g)[0] || null;
  sfx.turn(); afterAction();
}
function updateButtons() {
  const playing = mode === 'play';
  $('endTurn').style.display = playing ? 'block' : 'none';
  $('undo').style.display = playing ? 'block' : 'none';
  $('undo').disabled = !undoInfo;
  $('confirm').style.display = (playing && pending) ? 'block' : 'none';
  const allActed = playing && E.heroes(g).every(h => h.acted);
  $('endTurn').classList.toggle('pulse', !!allActed);
  $('endTurn').textContent = allActed ? 'END TURN ▸▸' : 'END TURN ▸';
}

// ---------- input ----------
function canvasPos(ev) {
  const r = cv.getBoundingClientRect();
  return [(ev.clientX - r.left) * 1280 / r.width, (ev.clientY - r.top) * 720 / r.height];
}
function pickCell(mx, my) {
  // units first (sprites stand above their tile)
  const game = mode === 'title' ? demo : g;
  let best = null, bd = 42;
  for (const u of game.units) {
    if (u.hp <= 0) continue;
    const [sx, sy] = iso(u.px, u.py);
    const d = Math.hypot(mx - sx, my - (sy - 30));
    if (d < bd) { bd = d; best = { x: u.x, y: u.y, unit: u }; }
  }
  if (best) return best;
  const dx = (mx - OX) / (TW / 2), dy = (my - OY) / (TH / 2);
  const fx = (dx + dy) / 2, fy = (dy - dx) / 2;
  const x = Math.round(fx), y = Math.round(fy);
  if (E.inBoard(x, y) && Math.abs(fx - x) + Math.abs(fy - y) < 0.62)
    return { x, y, unit: E.unitAt(g, x, y) };
  return null;
}
cv.addEventListener('mousemove', ev => { hover = pickCell(...canvasPos(ev)); });
cv.addEventListener('click', ev => {
  if (mode !== 'play' || busy > 0) return;
  const pick = pickCell(...canvasPos(ev));
  if (!pick) { pending = null; updateButtons(); return; }
  const { x, y, unit } = pick;
  // confirm pending by clicking same target again
  if (pending && pending.x === x && pending.y === y) { executePending(); return; }
  if (unit && unit.side === 'hero') {
    sel = unit; pending = null; previewCache = null; sfx.select(); updateButtons(); return;
  }
  if (!sel || sel.acted) return;
  const targets = E.attackTargets(g, sel);
  const t = targets.find(t => t.x === x && t.y === y);
  if (t) {
    pending = t;
    previewCache = E.previewAttack(g, sel, t);
    sfx.select(); updateButtons(); return;
  }
  if (!sel.moved && E.reachable(g, sel).some(([rx, ry]) => rx === x && ry === y)) {
    undoInfo = { id: sel.id, x: sel.x, y: sel.y };
    sel.x = x; sel.y = y; sel.moved = true;
    pending = null; previewCache = null; sfx.move(); updateButtons(); return;
  }
  pending = null; updateButtons();
});
$('confirm').onclick = executePending;
$('endTurn').onclick = endTurn;
$('undo').onclick = () => {
  if (!undoInfo) return;
  const u = g.units.find(v => v.id === undoInfo.id);
  if (u && !u.acted) { u.x = undoInfo.x; u.y = undoInfo.y; u.moved = false; sel = u; }
  undoInfo = null; pending = null; sfx.select(); updateButtons();
};
$('playBtn').onclick = startGame;
$('muteBtn').onclick = () => { setMuted(!isMuted()); $('muteBtn').textContent = isMuted() ? '♪ MUTED' : '♪ SOUND'; };
$('helpBtn').onclick = () => {
  showOverlay('<h2>HOW TO PLAY</h2><p><b>Red cells</b> are where enemies will fire at the end of ' +
    'your turn — 100% certain, no dice. Every hero attack <b>shoves</b>: punch foes into pits, ' +
    'barrels and walls (crash damage), or into their own squad\'s red lines so they shoot each other.</p>' +
    '<p>Click a hero → click a <span style="color:#37e0ff">blue cell</span> to move → click a target ' +
    'to preview the exact outcome → click it again (or CONFIRM) to strike. Each hero moves + acts once ' +
    'per turn. Keys: 1/2/3 select · E end turn · U undo move · Enter confirm · Esc cancel · M mute.</p>' +
    '<p>⬢ VANGUARD shoves 2 · ➤ RAILGUNNER pierces a line · ◎ WARPER swaps places.<br>' +
    'Cover plates blunt enemy fire · high ground adds +1 damage · barrels blast 2 beside them.</p>' +
    '<button class="btn" id="closeHelp">CLOSE</button>');
  $('closeHelp').onclick = () => { $('overlay').style.display = 'none'; };
};
addEventListener('keydown', ev => {
  const k = ev.key.toLowerCase();
  if (mode === 'title' && (k === 'enter' || k === ' ')) { startGame(); return; }
  if (k === 'm') { $('muteBtn').click(); return; }
  if (mode !== 'play') return;
  if (['1','2','3'].includes(k)) { const h = E.heroes(g)[+k - 1]; if (h) { sel = h; pending = null; sfx.select(); updateButtons(); } }
  else if (k === 'e') endTurn();
  else if (k === 'u') $('undo').click();
  else if (k === 'enter') executePending();
  else if (k === 'escape') { pending = null; previewCache = null; $('overlay').style.display = 'none'; updateButtons(); }
});

// ---------- attract mode: AI plays behind the title ----------
function attractStep() {
  if (demo.over || attractSteps > 16) {
    demo = E.newGame(); E.loadMission(demo, 1 + (Math.random() * 3 | 0), false); syncPx(demo);
    attractSteps = 0; return;
  }
  attractSteps++;
  const hero = E.heroes(demo).find(h => !h.acted);
  if (!hero) { applyFx(E.enemyPhase(demo)); return; }
  let best = null, bestScore = 0.5;
  const spots = [[hero.x, hero.y], ...E.reachable(demo, hero)];
  for (const [sx, sy] of spots) {
    const ox = hero.x, oy = hero.y; hero.x = sx; hero.y = sy;
    for (const t of E.attackTargets(demo, hero)) {
      if (t.side === 'hero') continue;
      const pv = E.previewAttack(demo, hero, t);
      let score = 0;
      for (const l of pv.lines) {
        if (/DESTROYED/.test(l)) score += 6;
        const m = l.match(/−(\d+) HP/); if (m) score += +m[1] * 2;
      }
      score -= pv.exposed.length * 1.5;
      if (score > bestScore) { bestScore = score; best = { sx, sy, t }; }
    }
    hero.x = ox; hero.y = oy;
  }
  if (best) {
    hero.x = best.sx; hero.y = best.sy; hero.moved = true;
    const t = best.t.barrel ? best.t : demo.units.find(u => u.id === best.t.id);
    applyFx(E.applyAttack(demo, hero, t));
  } else {
    const foes = E.enemies(demo);
    if (foes.length && !hero.moved) {
      const spots2 = E.reachable(demo, hero);
      spots2.sort((a, b) => Math.min(...foes.map(f => Math.abs(f.x-a[0])+Math.abs(f.y-a[1]))) -
                             Math.min(...foes.map(f => Math.abs(f.x-b[0])+Math.abs(f.y-b[1]))));
      if (spots2.length) { hero.x = spots2[0][0]; hero.y = spots2[0][1]; }
    }
    hero.moved = true; hero.acted = true;
  }
}

// ---------- drawing ----------
function diamond(sx, sy, w = TW, h = TH) {
  ctx.beginPath();
  ctx.moveTo(sx, sy - h / 2); ctx.lineTo(sx + w / 2, sy);
  ctx.lineTo(sx, sy + h / 2); ctx.lineTo(sx - w / 2, sy);
  ctx.closePath();
}
function drawTile(game, x, y) {
  const [sx, sy] = iso(x, y);
  const t = E.terrainAt(game, x, y);
  const checker = (x + y) % 2 === 0;
  // island thickness
  ctx.fillStyle = '#101c33';
  ctx.beginPath();
  ctx.moveTo(sx - TW/2, sy); ctx.lineTo(sx, sy + TH/2); ctx.lineTo(sx + TW/2, sy);
  ctx.lineTo(sx + TW/2, sy + 16); ctx.lineTo(sx, sy + TH/2 + 16); ctx.lineTo(sx - TW/2, sy + 16);
  ctx.closePath(); ctx.fill();
  let top = checker ? '#22355c' : '#1b2c4e';
  if (t === 'pit') top = '#05070d';
  if (t === 'high') top = '#3d5a8f';
  if (t === 'cover') top = '#24506b';
  diamond(sx, sy); ctx.fillStyle = top; ctx.fill();
  ctx.strokeStyle = 'rgba(120,180,255,.28)'; ctx.lineWidth = 1.4; ctx.stroke();
  if (t === 'pit') {
    diamond(sx, sy, TW * 0.72, TH * 0.72);
    ctx.fillStyle = '#000'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,93,93,.55)'; ctx.stroke();
    ctx.fillStyle = 'rgba(160,200,255,.8)'; ctx.font = '700 11px sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('VOID', sx, sy + 4);
  }
  if (t === 'high') {
    ctx.fillStyle = '#ffd166'; ctx.font = '900 15px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('▲ +1 DMG', sx, sy + 5);
  }
  if (t === 'cover') {
    ctx.strokeStyle = '#7ee2ff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(sx - 18, sy + 6); ctx.lineTo(sx, sy - 6); ctx.lineTo(sx + 18, sy + 6); ctx.stroke();
    ctx.fillStyle = '#7ee2ff'; ctx.font = '700 10px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('COVER', sx, sy + 17);
  }
  if (t === 'wall') {
    const hgt = 52;
    ctx.fillStyle = '#2c3e63';
    ctx.beginPath(); // left face
    ctx.moveTo(sx - TW/2, sy); ctx.lineTo(sx, sy + TH/2); ctx.lineTo(sx, sy + TH/2 - hgt); ctx.lineTo(sx - TW/2, sy - hgt);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3a5284';
    ctx.beginPath(); // right face
    ctx.moveTo(sx + TW/2, sy); ctx.lineTo(sx, sy + TH/2); ctx.lineTo(sx, sy + TH/2 - hgt); ctx.lineTo(sx + TW/2, sy - hgt);
    ctx.closePath(); ctx.fill();
    diamond(sx, sy - hgt); ctx.fillStyle = '#54749f'; ctx.fill();
    ctx.strokeStyle = 'rgba(190,220,255,.7)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#dceaff'; ctx.font = '900 16px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('▦', sx, sy - hgt + 6);
  }
  if (t === 'barrel') {
    ctx.fillStyle = 'rgba(0,0,0,.4)';
    ctx.beginPath(); ctx.ellipse(sx, sy + 8, 20, 8, 0, 0, 7); ctx.fill();
    const grad = ctx.createLinearGradient(sx - 17, 0, sx + 17, 0);
    grad.addColorStop(0, '#8a4a12'); grad.addColorStop(0.5, '#ff9f43'); grad.addColorStop(1, '#8a4a12');
    ctx.fillStyle = grad;
    ctx.fillRect(sx - 16, sy - 34, 32, 40);
    ctx.beginPath(); ctx.ellipse(sx, sy - 34, 16, 7, 0, 0, 7); ctx.fillStyle = '#ffc078'; ctx.fill();
    ctx.strokeStyle = '#5c2f08'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(sx - 16, sy - 20); ctx.lineTo(sx + 16, sy - 20);
    ctx.moveTo(sx - 16, sy - 6); ctx.lineTo(sx + 16, sy - 6); ctx.stroke();
    ctx.fillStyle = '#fff3d6'; ctx.font = '900 17px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('✸', sx, sy - 9);
  }
}

function drawUnit(u, game) {
  const [sx, sy] = iso(u.px, u.py);
  const c = COLORS[u.kind], big = u.kind === 'titan';
  const s = big ? 1.65 : 1;
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 9, 26 * s, 10 * s, 0, 0, 7); ctx.fill();
  if (sel && u.id === sel.id && mode === 'play') {
    diamond(sx, sy, TW * 0.92, TH * 0.92);
    ctx.strokeStyle = '#37e0ff'; ctx.lineWidth = 3.5; ctx.stroke();
  }
  const bob = Math.sin(time * 0.06 + u.id * 1.7) * 2;
  const baseY = sy - 6 + bob;
  ctx.save(); ctx.translate(sx, baseY); ctx.scale(s, s);
  ctx.lineWidth = 3; ctx.strokeStyle = '#0a1220'; ctx.lineJoin = 'round';
  const dim = u.side === 'hero' && u.acted && mode === 'play';
  ctx.globalAlpha = dim ? 0.55 : 1;
  // legs
  ctx.fillStyle = '#16233d';
  ctx.beginPath(); ctx.moveTo(-13, 4); ctx.lineTo(-5, 4); ctx.lineTo(-7, -16); ctx.lineTo(-14, -16); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(5, 4); ctx.lineTo(13, 4); ctx.lineTo(14, -16); ctx.lineTo(7, -16); ctx.closePath(); ctx.fill(); ctx.stroke();
  // torso per kind
  ctx.fillStyle = c;
  if (u.kind === 'vanguard' || u.kind === 'brute' || big) { // broad shield torso
    ctx.beginPath(); ctx.moveTo(-19, -14); ctx.lineTo(19, -14); ctx.lineTo(14, -46); ctx.lineTo(-14, -46); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath(); ctx.moveTo(0, -42); ctx.lineTo(8, -30); ctx.lineTo(0, -18); ctx.lineTo(-8, -30); ctx.closePath(); ctx.fill();
  } else if (u.kind === 'rail' || u.kind === 'lancer') { // slim + long gun
    ctx.beginPath(); ctx.moveTo(-11, -14); ctx.lineTo(11, -14); ctx.lineTo(8, -44); ctx.lineTo(-8, -44); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = c; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(6, -34); ctx.lineTo(38, -44); ctx.stroke();
    ctx.strokeStyle = '#0a1220'; ctx.lineWidth = 3;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(38, -44, 4.5, 0, 7); ctx.fill(); ctx.stroke();
  } else if (u.kind === 'warper') { // floating triangle
    ctx.beginPath(); ctx.moveTo(0, -56); ctx.lineTo(18, -16); ctx.lineTo(-18, -16); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -34, 6, 0, 7); ctx.fill();
  } else { // mortar: dome + tube
    ctx.beginPath(); ctx.arc(0, -16, 19, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = c; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(14, -52); ctx.stroke();
    ctx.strokeStyle = '#0a1220'; ctx.lineWidth = 3;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(15, -53, 5, 0, 7); ctx.fill(); ctx.stroke();
  }
  // signature silhouette pieces
  ctx.fillStyle = c; ctx.strokeStyle = '#0a1220'; ctx.lineWidth = 3;
  if (u.kind === 'vanguard') { // shoulder pads + energy shield arc
    ctx.beginPath(); ctx.moveTo(-24,-40); ctx.lineTo(-12,-48); ctx.lineTo(-10,-34); ctx.lineTo(-22,-30); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(24,-40); ctx.lineTo(12,-48); ctx.lineTo(10,-34); ctx.lineTo(22,-30); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(90,240,220,.75)'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(0,-30,27,-0.5,1.15); ctx.stroke();
  } else if (u.kind === 'rail') { // twin barrels
    ctx.strokeStyle = c; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(6,-28); ctx.lineTo(38,-36); ctx.stroke();
  } else if (u.kind === 'warper') { // rotating ring
    ctx.strokeStyle = 'rgba(216,180,255,.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0,-34,25,9,Math.sin(time*0.05+u.id)*0.35,0,7); ctx.stroke();
  } else if (u.kind === 'brute') { // horns + giant fist
    ctx.beginPath(); ctx.moveTo(-12,-58); ctx.lineTo(-24,-74); ctx.lineTo(-4,-62); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12,-58); ctx.lineTo(24,-74); ctx.lineTo(4,-62); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillRect(16,-34,17,17); ctx.strokeRect(16,-34,17,17);
  } else if (u.kind === 'lancer') { // prism + spikes
    ctx.beginPath(); ctx.moveTo(0,-84); ctx.lineTo(8,-64); ctx.lineTo(-8,-64); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff7d6'; ctx.beginPath(); ctx.arc(0,-70,3.6,0,7); ctx.fill();
  } else if (u.kind === 'mortar') { // tripod + ember muzzle
    ctx.strokeStyle = c; ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.moveTo(-16,-14); ctx.lineTo(-24,3); ctx.moveTo(16,-14); ctx.lineTo(24,3); ctx.stroke();
    ctx.fillStyle = '#ffb35c'; ctx.beginPath(); ctx.arc(15,-53,3.4,0,7); ctx.fill();
  } else if (big) { // shoulder towers, pulsing core, anchor claws
    ctx.fillStyle = '#5a1620';
    ctx.fillRect(-30,-66,13,26); ctx.strokeRect(-30,-66,13,26);
    ctx.fillRect(17,-66,13,26); ctx.strokeRect(17,-66,13,26);
    ctx.fillStyle = Math.sin(time*0.16) > 0 ? '#ff5d5d' : '#ffb3b3';
    ctx.beginPath(); ctx.arc(0,-32,6.5,0,7); ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-22,4); ctx.lineTo(-30,10); ctx.moveTo(22,4); ctx.lineTo(30,10); ctx.stroke();
  }
  // head + eye
  if (u.kind !== 'warper') {
    ctx.fillStyle = '#1d2c4a';
    ctx.beginPath(); ctx.arc(0, -52, 10, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = u.side === 'hero' ? '#aef3ff' : '#ffe08a';
    ctx.fillRect(-6, -55, 12, 4);
  }
  ctx.restore();
  // HP pips + name
  const pipW = 11, total = u.max * (pipW + 2);
  const py = sy - (big ? 118 : 82) + bob;
  const pvDmg = (mode === 'play' && pending && previewCache && previewCache.dmgById[u.id]) || 0;
  for (let i = 0; i < u.max; i++) {
    const flashing = pvDmg && i >= u.hp - pvDmg && i < u.hp;
    ctx.fillStyle = flashing ? (Math.sin(time * 0.55) > 0 ? '#ffffff' : '#ff2222')
      : i < u.hp ? (u.side === 'hero' ? '#37e0a0' : '#ff5d5d') : 'rgba(255,255,255,.18)';
    ctx.fillRect(sx - total / 2 + i * (pipW + 2), py, pipW, 7);
    ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1;
    ctx.strokeRect(sx - total / 2 + i * (pipW + 2), py, pipW, 7);
  }
  ctx.font = '800 12px sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(4,8,16,.75)';
  const label = ICON[u.kind] + ' ' + u.name + (u.stunned ? ' 💫' : '');
  const wdt = ctx.measureText(label).width + 12;
  ctx.fillRect(sx - wdt / 2, py - 19, wdt, 16);
  ctx.fillStyle = u.side === 'hero' ? '#bdf3ff' : '#ffd2d2';
  ctx.fillText(label, sx, py - 7);
  if (pvDmg && pvDmg >= u.hp) {
    ctx.fillStyle = '#ff2222'; ctx.font = '900 13px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('☠ KILL', sx + total / 2 + 6, py + 7);
  }
  if (u.side === 'hero' && u.acted && mode === 'play') {
    ctx.fillStyle = '#7CFC9A'; ctx.font = '900 18px sans-serif';
    ctx.fillText('✓', sx + 30, sy - 40);
  }
}

function drawBoard(game) {
  // danger cells
  const danger = new Map();
  for (const e of E.enemies(game)) for (const [x, y] of E.intentCells(game, e)) danger.set(E.key(x, y), e);
  // move cells
  const moveCells = (mode === 'play' && sel && !sel.moved && !sel.acted)
    ? new Set(E.reachable(game, sel).map(([x, y]) => E.key(x, y))) : new Set();
  const targets = (mode === 'play' && sel && !sel.acted)
    ? new Set(E.attackTargets(game, sel).map(t => E.key(t.x, t.y))) : new Set();
  for (let s = 0; s <= E.W + E.H - 2; s++) {
    for (let x = 0; x < E.W; x++) {
      const y = s - x;
      if (y < 0 || y >= E.H) continue;
      drawTile(game, x, y);
      const [sx, sy] = iso(x, y);
      if (danger.has(E.key(x, y))) {
        diamond(sx, sy, TW * 0.94, TH * 0.94);
        ctx.fillStyle = 'rgba(255,45,45,' + (0.30 + 0.13 * Math.sin(time * 0.14)) + ')'; ctx.fill();
        ctx.strokeStyle = 'rgba(255,70,70,.9)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.strokeStyle = 'rgba(255,120,120,.5)'; ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(sx - 26, sy + 8); ctx.lineTo(sx + 8, sy - 12);
        ctx.moveTo(sx - 8, sy + 13); ctx.lineTo(sx + 26, sy - 7);
        ctx.stroke();
      }
      if (moveCells.has(E.key(x, y))) {
        diamond(sx, sy, TW * 0.9, TH * 0.9);
        ctx.fillStyle = 'rgba(55,224,255,.30)'; ctx.fill();
        ctx.strokeStyle = '#37e0ff'; ctx.lineWidth = 2.4; ctx.stroke();
      }
      if (targets.has(E.key(x, y))) {
        ctx.strokeStyle = pending && pending.x === x && pending.y === y ? '#7CFC9A' : '#ffd166';
        ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.ellipse(sx, sy + 4, 34, 16, 0, 0, 7); ctx.stroke();
        ctx.fillStyle = ctx.strokeStyle; ctx.font = '900 19px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('◎', sx, sy - 52);
      }
      if (hover && hover.x === x && hover.y === y && mode === 'play') {
        diamond(sx, sy, TW * 0.96, TH * 0.96);
        ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2; ctx.stroke();
      }
    }
  }
  // intent beams / arrows from shooters
  for (const e of E.enemies(game)) {
    if (!e.intent) continue;
    const [sx, sy] = iso(e.px, e.py);
    ctx.fillStyle = '#ff5d5d'; ctx.font = '900 17px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('⚠', sx + 34, sy - 62);
    if (e.intent.dx !== undefined && (e.intent.type === 'beam' || e.intent.type === 'titan')) {
      const cells = E.intentCells(game, e).filter(([x, y]) =>
        Math.sign(x - e.x) === e.intent.dx && Math.sign(y - e.y) === e.intent.dy);
      if (cells.length) {
        const [ex, ey] = iso(cells[cells.length - 1][0], cells[cells.length - 1][1]);
        ctx.strokeStyle = 'rgba(255,60,60,.75)'; ctx.lineWidth = 3; ctx.setLineDash([9, 7]);
        ctx.beginPath(); ctx.moveTo(sx, sy - 40); ctx.lineTo(ex, ey - 14); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }
  // preview push arrow
  if (mode === 'play' && sel && pending && !pending.barrel && sel.kind !== 'warper') {
    const dx = Math.sign(pending.x - sel.x), dy = Math.sign(pending.y - sel.y);
    const dist = sel.kind === 'vanguard' ? 2 : 1;
    const [ax, ay] = iso(pending.x, pending.y);
    const [bx, by] = iso(pending.x + dx * dist, pending.y + dy * dist);
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 5; ctx.setLineDash([11, 8]);
    ctx.beginPath(); ctx.moveTo(ax, ay - 34); ctx.lineTo(bx, by - 20); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(bx, by - 20, 9, 0, 7); ctx.fill();
    ctx.fillStyle = '#20160a'; ctx.font = '900 13px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('➤', bx, by - 15);
  }
  // units sorted by depth
  const units = game.units.filter(u => u.hp > 0).sort((a, b) => (a.px + a.py) - (b.px + b.py));
  for (const u of units) drawUnit(u, game);
  // ghost preview: landing silhouettes + shifted enemy fire (amber)
  if (mode === 'play' && pending && previewCache) {
    const shiftedSet = new Set((previewCache.shifted || []).map(([x,y]) => E.key(x,y)));
    for (const k of shiftedSet) {
      const [x, y] = k.split(',').map(Number);
      const [sx, sy] = iso(x, y);
      diamond(sx, sy, TW * 0.86, TH * 0.86);
      ctx.strokeStyle = 'rgba(255,190,60,' + (0.65 + 0.35 * Math.sin(time * 0.3)) + ')';
      ctx.lineWidth = 3; ctx.setLineDash([8, 6]); ctx.stroke(); ctx.setLineDash([]);
      const occ = E.unitAt(game, x, y);
      if (occ && occ.side === 'enemy') {
        ctx.fillStyle = '#ffd166'; ctx.font = '900 15px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('FF!', sx, sy - 58);
      }
    }
    for (const m of previewCache.moved || []) {
      const [sx, sy] = iso(m.x, m.y);
      const [fx, fy] = iso(m.fx, m.fy);
      ctx.strokeStyle = m.dead ? 'rgba(255,80,80,.9)' : 'rgba(255,209,102,.85)';
      ctx.lineWidth = 2.6; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(fx, fy - 30);
      ctx.quadraticCurveTo((fx+sx)/2, Math.min(fy, sy) - 78, sx, sy - 30); ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.5; ctx.fillStyle = COLORS[m.kind];
      ctx.beginPath(); ctx.moveTo(sx, sy - 62); ctx.lineTo(sx + 17, sy - 12);
      ctx.lineTo(sx - 17, sy - 12); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = m.dead ? '#ff5050' : '#ffd166'; ctx.lineWidth = 2.2; ctx.stroke();
      if (m.dead) {
        ctx.fillStyle = '#ff5050'; ctx.font = '900 20px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('✕', sx, sy - 30);
      }
    }
    for (const name of previewCache.saved || []) {
      const h = E.heroes(game).find(v => v.name === name);
      if (h) { const [sx, sy] = iso(h.px, h.py);
        ctx.fillStyle = '#7CFC9A'; ctx.font = '900 14px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('🛡 SAFE', sx, sy - 96); }
    }
  }
  // beams fx
  for (const b of beams) {
    const [sx, sy] = iso(b.x, b.y);
    const [ex, ey] = iso(b.x + b.dx * 6, b.y + b.dy * 6);
    ctx.strokeStyle = 'rgba(140,240,255,' + b.life + ')'; ctx.lineWidth = 7 * b.life + 1;
    ctx.beginPath(); ctx.moveTo(sx, sy - 44); ctx.lineTo(ex, ey - 20); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,' + b.life + ')'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(sx, sy - 44); ctx.lineTo(ex, ey - 20); ctx.stroke();
  }
}

function panel(x, y, w, h, title) {
  ctx.fillStyle = 'rgba(9,18,36,.88)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(90,160,255,.45)'; ctx.lineWidth = 1.6; ctx.stroke();
  if (title) {
    ctx.fillStyle = '#8fd8ff'; ctx.font = '800 13px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(title, x + 14, y + 22);
  }
}
function wrapText(text, x, y, maxW, lh, font, color) {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = 'left';
  const words = text.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) { ctx.fillText(line, x, yy); line = ''; yy += lh; }
    line += w + ' ';
  }
  if (line) ctx.fillText(line, x, yy);
  return yy + lh;
}

function drawHUD(game) {
  // top turn-order strip
  panel(18, 14, 842, 52);
  ctx.font = '900 21px sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffd166';
  ctx.fillText('CHAINLINE', 34, 48);
  ctx.font = '700 13px sans-serif'; ctx.fillStyle = '#9fc6ee';
  ctx.fillText(mode === 'title' ? 'ATTRACT DEMO — AI vs AI' :
    E.MISSIONS[game.mission].name + ' · TURN ' + game.turn, 196, 48);
  let cx = 520;
  const order = [...E.heroes(game), ...E.enemies(game)];
  for (const u of order) {
    ctx.fillStyle = COLORS[u.kind];
    ctx.beginPath(); ctx.arc(cx, 40, 13, 0, 7); ctx.fill();
    ctx.strokeStyle = sel && u.id === sel.id ? '#fff' : 'rgba(0,0,0,.5)';
    ctx.lineWidth = sel && u.id === sel.id ? 3 : 1.4; ctx.stroke();
    ctx.fillStyle = '#0a1220'; ctx.font = '900 13px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(ICON[u.kind], cx, 45);
    ctx.fillStyle = '#cfe6ff'; ctx.font = '700 10px sans-serif';
    ctx.fillText(u.hp + '', cx, 64);
    cx += 38;
  }
  // right panel
  const px = 884, pw = 378;
  panel(px, 66, pw, 500, mode === 'title' ? 'THE RULE' : 'TACTICAL READOUT');
  let y = 116;
  if (mode === 'title') {
    y = wrapText('Enemy fire is telegraphed in red — 100% certain, no dice. Every hero attack shoves. ' +
      'Push enemies into pits, barrels, walls… and into each other\'s lines of fire.',
      px + 16, y, pw - 32, 23, '600 17px sans-serif', '#e8f2ff');
    y += 12;
    for (const k of ['vanguard','rail','warper']) {
      ctx.fillStyle = COLORS[k]; ctx.font = '900 17px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(ICON[k] + ' ' + E.KINDS[k].name, px + 16, y);
      y = wrapText(E.KINDS[k].blurb + ' · move ' + E.KINDS[k].move, px + 16, y + 21, pw - 32, 20,
        '600 14.5px sans-serif', '#b9d2ee') + 8;
    }
    y = wrapText('5 missions · upgrades between missions · a TITAN that cannot be shoved — ' +
      'so crash its escorts into it.', px + 16, y + 4, pw - 32, 22, '600 15.5px sans-serif', '#ffd9a0');
  } else {
    ctx.font = '800 16px sans-serif'; ctx.fillStyle = '#ffb3b3'; ctx.textAlign = 'left';
    ctx.fillText('⚠ ENEMIES LEFT: ' + E.enemies(game).length + '   ·   RED = FIRE NEXT', px + 16, y);
    y += 14;
    y = wrapText(E.MISSIONS[game.mission].tip, px + 16, y + 12, pw - 32, 21,
      '600 15px sans-serif', '#ffd9a0') + 6;
    if (sel && sel.hp > 0) {
      ctx.fillStyle = COLORS[sel.kind]; ctx.font = '900 21px sans-serif';
      ctx.fillText(ICON[sel.kind] + ' ' + sel.name, px + 16, y + 12);
      ctx.fillStyle = '#e8f2ff'; ctx.font = '700 15px sans-serif';
      ctx.fillText('HP ' + sel.hp + '/' + sel.max + ' · MV ' + sel.move +
        (sel.acted ? ' · DONE ✓' : sel.moved ? ' · MOVED' : ''), px + 196, y + 12);
      y = wrapText(E.KINDS[sel.kind].blurb + '. ' +
        (sel.acted ? 'Pick another hero (1/2/3).' :
         pending ? 'Preview is exact — click target again or CONFIRM.' :
         'Blue cells = move. Gold ◎ = target: click to preview.'),
        px + 16, y + 36, pw - 32, 21, '600 15px sans-serif', '#c8dcf5') + 4;
    }
    if (pending && previewCache) {
      ctx.fillStyle = 'rgba(20,60,40,.75)';
      ctx.beginPath(); ctx.roundRect(px + 12, y, pw - 24, 34 + previewCache.lines.length * 22 +
        (previewCache.exposed.length ? 24 : 0), 10); ctx.fill();
      ctx.strokeStyle = '#7CFC9A'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = '#7CFC9A'; ctx.font = '900 15px sans-serif';
      ctx.fillText('▶ EXACT PREVIEW — ' + (pending.name || 'BARREL'), px + 24, y + 23);
      let ly = y + 47;
      ctx.font = '700 15.5px sans-serif'; ctx.fillStyle = '#eaffef';
      for (const l of previewCache.lines.slice(0, 4)) { ctx.fillText('· ' + l, px + 24, ly); ly += 22; }
      if (previewCache.exposed.length) {
        ctx.fillStyle = '#ffb3b3'; ctx.font = '800 14.5px sans-serif';
        ctx.fillText('⚠ Still in red: ' + previewCache.exposed.map(n=>n.slice(0,4)).join(', '), px + 24, ly);
      }
      y = ly + 16;
    }
    // legend
    ctx.font = '700 13.5px sans-serif'; ctx.fillStyle = '#9fc6ee';
    const legend = ['■ red hatch = enemy fire (moves if shoved!)',
      '✸ barrel: blasts 2 beside it, chains', 'VOID pit / island edge: fatal fall',
      '▲ high ground +1 dmg · COVER −1 from fire', '▦ wall: crash into it for +1 dmg'];
    y += 6; for (const l of legend) { if (y < 552) ctx.fillText(l, px + 16, y); y += 20; }
    if (game.upgrades.length) {
      ctx.fillStyle = '#ffd166'; ctx.font = '800 13.5px sans-serif';
      ctx.fillText('UPGRADES: ' + game.upgrades.map(id =>
        (E.UPGRADES.find(u => u.id === id) || {}).icon || '✦').join(' '), px + 16, Math.min(y + 4, 556));
    }
  }
  // bottom-left log + controls
  panel(18, 576, 842, 128, 'BATTLE LOG');
  ctx.font = '600 14.5px sans-serif'; ctx.fillStyle = '#c8dcf5'; ctx.textAlign = 'left';
  const lines = game.log.slice(-3);
  lines.forEach((l, i) => ctx.fillText('› ' + l, 34, 622 + i * 22));
  ctx.fillStyle = '#7fa6cf'; ctx.font = '600 13px sans-serif';
  ctx.fillText('Click hero → blue cell moves → gold target previews → click again to strike · 1/2/3 select · E end turn · U undo · M mute', 34, 694);
}

function drawTitle() {
  ctx.fillStyle = 'rgba(5,9,20,.55)';
  ctx.fillRect(60, 108, 804, 196);
  ctx.textAlign = 'center';
  ctx.font = '900 84px sans-serif';
  ctx.shadowColor = 'rgba(255,80,80,.85)'; ctx.shadowBlur = 34;
  ctx.fillStyle = '#fff';
  ctx.fillText('CHAIN', 322, 196);
  ctx.fillStyle = '#ffd166';
  ctx.fillText('LINE', 588, 196);
  ctx.shadowBlur = 0;
  ctx.font = '800 22px sans-serif'; ctx.fillStyle = '#bdf3ff';
  ctx.fillText('TELEGRAPHED FRIENDLY-FIRE TACTICS', 462, 234);
  ctx.font = '600 17px sans-serif'; ctx.fillStyle = '#e8f2ff';
  ctx.fillText('No dice. No misses. Shove them into their own red lines.', 462, 264);
}

function frame() {
  requestAnimationFrame(frame);
  if (freeze > 0 && !shot) { freeze--; return; }
  time++;
  if (busy > 0) busy--;
  const game = mode === 'title' ? demo : g;
  if (mode === 'title' && !shot) {
    attractTimer++;
    if (attractTimer > 52) { attractTimer = 0; attractStep(); }
  }
  for (const u of game.units) { u.px += (u.x - u.px) * 0.32; u.py += (u.y - u.py) * 0.32; }
  ctx.clearRect(0, 0, 1280, 720);
  const grad = ctx.createRadialGradient(460, 300, 80, 460, 300, 760);
  grad.addColorStop(0, '#16264d'); grad.addColorStop(0.6, '#0a1122'); grad.addColorStop(1, '#05080f');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 1280, 720);
  // starfield / dust
  ctx.fillStyle = 'rgba(160,200,255,.5)';
  for (let i = 0; i < 70; i++) {
    const x = (i * 173 + 41) % 1280, y = (i * 97 + 23) % 720;
    ctx.globalAlpha = 0.25 + 0.35 * Math.abs(Math.sin(time * 0.02 + i));
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;
  // drifting cloud bands + floating shards fill the void
  for (let i = 0; i < 3; i++) {
    const cy = 150 + i * 170, off = ((time * (0.14 + i * 0.1) + i * 420) % 1500) - 220;
    ctx.fillStyle = 'rgba(30,58,105,.20)';
    ctx.beginPath(); ctx.ellipse(off, cy, 300, 34, -0.06, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(off + 190, cy + 16, 210, 26, -0.06, 0, 7); ctx.fill();
  }
  ctx.fillStyle = 'rgba(38,62,104,.85)';
  for (let i = 0; i < 7; i++) {
    const sx = 90 + i * 128 + (i % 3) * 22;
    const sy = 500 + (i % 4) * 20 + Math.sin(time * 0.03 + i * 1.9) * 5;
    ctx.beginPath();
    ctx.moveTo(sx - 26, sy); ctx.lineTo(sx + 26, sy); ctx.lineTo(sx + 6, sy + 26); ctx.lineTo(sx - 10, sy + 20);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(90,150,230,.5)'; ctx.fillRect(sx - 26, sy - 3, 52, 3);
    ctx.fillStyle = 'rgba(38,62,104,.85)';
  }
  // island underside rock cone
  const [bcx, bcy] = iso(3.5, 3);
  ctx.fillStyle = '#0c1628';
  ctx.beginPath();
  ctx.moveTo(bcx - 330, bcy + 96); ctx.lineTo(bcx + 330, bcy + 96);
  ctx.lineTo(bcx + 40, bcy + 238); ctx.lineTo(bcx - 30, bcy + 252);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(80,140,220,.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(bcx - 120, bcy + 140); ctx.lineTo(bcx - 40, bcy + 220);
  ctx.moveTo(bcx + 150, bcy + 132); ctx.lineTo(bcx + 30, bcy + 226); ctx.stroke();
  ctx.save();
  if (shake > 0) { ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake); shake *= 0.86; if (shake < 0.4) shake = 0; }
  drawBoard(game);
  // particles + floaters
  particles = particles.filter(p => p.life > 0);
  for (const p of particles) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.life -= p.decay;
    ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * p.life + 0.6, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  floaters = floaters.filter(f => f.life > 0);
  for (const f of floaters) {
    f.y -= 0.85; f.life -= 0.014;
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    ctx.font = f.big ? '900 27px sans-serif' : '800 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(4,8,16,.85)';
    ctx.strokeText(f.s, f.x, f.y);
    ctx.fillStyle = f.color; ctx.fillText(f.s, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  drawHUD(game);
  if (mode === 'title') drawTitle();
  beams = beams.filter(b => (b.life -= 0.045) > 0);
}

// ---------- screenshot poses ----------
function setupShot(name) {
  particles = []; floaters = []; beams = [];
  if (name === 'start') {
    mode = 'title';
    demo = E.newGame(); E.loadMission(demo, 1, false);
    const v = demo.units.find(u => u.kind === 'vanguard');
    const b = demo.units.find(u => u.kind === 'brute');
    v.x = 3; v.y = 1; b.x = 4; b.y = 1; syncPx(demo);
    burst(6, 1, '#ff9f43', 40, 4.2); burst(4, 1, '#ffd166', 26, 3.2);
    floater(5, 1, 'CRASH! −1', '#ffd166', true);
    floater(6, 2, 'CHAIN!', '#ffd166', true);
    $('playBtn').style.display = 'block';
    $('endTurn').style.display = 'none'; $('undo').style.display = 'none';
  } else if (name === 'play' || name === 'chain' || name === 'boss') {
    mode = 'play'; $('playBtn').style.display = 'none';
    g = E.newGame();
    if (name === 'play') {
      E.loadMission(g, 1, false);
      const v = g.units.find(u => u.kind === 'vanguard');
      const b = g.units.find(u => u.kind === 'brute');
      v.x = 3; v.y = 1; v.moved = true; b.x = 4; b.y = 1;
      sel = v; pending = b; previewCache = E.previewAttack(g, v, b);
      floater(4, 3, 'RED = THEY FIRE THERE', '#ff8a8a', true);
    } else if (name === 'chain') {
      E.loadMission(g, 2, false);
      const r = g.units.find(u => u.kind === 'rail');
      const l = g.units.find(u => u.kind === 'lancer');
      r.x = 1; r.y = 1; l.x = 5; l.y = 1;
      sel = r; pending = l; previewCache = E.previewAttack(g, r, l);
      burst(6, 0, '#ff9f43', 52, 4.8); burst(1, 0, '#ffd166', 34, 3.6);
      beams.push({ x: 1, y: 1, dx: 1, dy: 0, life: 1, friendly: true });
      floater(5, 2, 'CRASH! −1', '#ffd166', true);
      floater(7, 0, 'CHAIN!', '#ffd166', true);
      floater(2, 4, 'FRIENDLY FIRE!', '#ffd166', true);
    } else {
      E.loadMission(g, 4, false);
      const v = g.units.find(u => u.kind === 'vanguard');
      const b = g.units.find(u => u.kind === 'brute');
      const t = g.units.find(u => u.kind === 'titan');
      v.x = 6; v.y = 2; v.moved = true; b.x = 5; b.y = 2; t.hp = 9;
      sel = v; pending = b; previewCache = E.previewAttack(g, v, b);
      floater(4, 2, 'TITAN — IMMOVABLE', '#ffb3b3', true);
    }
    syncPx(g); updateButtons();
  }
  time = 40;
}

if (shot) setupShot(shot); else updateButtons();
if (mode === 'title' && !shot) { $('endTurn').style.display = 'none'; $('undo').style.display = 'none'; }
frame();

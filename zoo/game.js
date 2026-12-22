// Pravidla hry, simulace, ovládání a panely.
const $ = q => document.querySelector(q);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pick = a => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const plural = (n, a, b, c) => n === 1 ? a : n > 1 && n < 5 ? b : c;
const coinsTxt = n => `${n} ${plural(n, 'mince', 'mince', 'mincí')}`;
const HUNTERS = ['lev', 'tygr', 'krokodyl', 'medved'];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ================= stav hry ================= */
let S = null, slot = 0, playing = false;
let occ = [], eMap = [], dist = [];          // objekt / výběh / vzdálenost k bráně pro každé políčko
let undo = [], fx = [], pickups = [], flies = [];
const at = (i, j) => i + j * N, inMap = (i, j) => i >= 0 && j >= 0 && i < N && j < N;

function newGame(name) {
  const s = { v: 2, name, coins: 300, hearts: 0, level: 1, done: [], day: 1, today: {}, last: null, land: [0, 0, 0, 0, 0, 0, 1, 1, 1], litter: [], escT: 240, party: 0, path: Array(N * N).fill(0), encl: [], objs: [], animals: [], poops: [],
    stats: { path: 0, fed: 0, poop: 0, quiz: 0, babies: 0, seen: 0, litter: 0, binned: 0, healed: 0, caught: 0, land: 0, merge: 0, moved: 0 }, tod: .15, nid: 1, album: {}, at: Date.now() };
  for (let j = N - 4; j < N; j++) s.path[at(GATE, j)] = 1;
  const put = (k, x, y) => s.objs.push({ id: s.nid++, k, x, y, w: 1, free: 1 });
  [['dub', 3, 3], ['dub', 20, 5], ['ker', 5, 19], ['kytky', 10, 22], ['kamen', 19, 18], ['akacie', 2, 12], ['dub', 9, 2], ['ker', 16, 1], ['dub', 21, 14], ['kytky', 4, 8]].forEach(p => put(...p));
  return s;
}
function start(s) {
  S = migrate(s); S.visitors = []; undo = []; fx = []; pickups = []; playing = true;
  pathAt = (i, j) => S.path[at(i, j)];
  enclAt = (i, j) => inMap(i, j) ? eMap[at(i, j)] : null; landAt = mine;
  rebuild(); if (S.turn) { for (const o of S.objs) if (o.k === 'lavicka') o.rot = autoRot('lavicka', o.x, o.y, 1); delete S.turn; }   // staré lavičky se natočí k cestě
  paintAll(); setTool(null); openTab(null);
  const [X, Y] = iso(GATE + .5, N - 5); cam.x = X; cam.y = Y; fitZoom();
  for (let k = 0; k < Math.min(5, wantVisitors()); k++) spawnVisitor();
  closeCard(); document.body.classList.add('play'); hud(); quest(true); save();
}
function rebuild() {
  occ = Array(N * N).fill(null); eMap = Array(N * N).fill(null);
  eT = new Map();
  for (const e of S.encl) { const l = []; for (const [x, y, w, h] of e.r) for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) { l.push([x + i, y + j]); eMap[at(x + i, y + j)] = e; } eT.set(e.id, l); }
  for (const o of S.objs) {
    for (let i = 0; i < o.w; i++) for (let j = 0; j < o.w; j++) occ[at(o.x + i, o.y + j)] = o;
    o.e = eMap[at(o.x, o.y)] ? eMap[at(o.x, o.y)].id : 0;
  }
  dist = Array(N * N).fill(-1);
  const q = [at(GATE, N - 1)]; if (S.path[q[0]]) dist[q[0]] = 0;
  while (q.length) {
    const c = q.shift(), i = c % N, j = (c / N) | 0; if (dist[c] < 0) continue;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inMap(i + a, j + b)) { const n = at(i + a, j + b); if (S.path[n] && dist[n] < 0) { dist[n] = dist[c] + 1; q.push(n); } }
  }
  buildStatics();
}
// výběh = seznam obdélníků e.r, může mít jakýkoli tvar
let eT = new Map();
const tilesOf = e => eT.get(e.id) || [], area = e => tilesOf(e).length;
const boxOf = e => { const t = tilesOf(e), x = t.map(p => p[0]), y = t.map(p => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
const midOf = e => { const [a, b, c, d] = boxOf(e); return [(a + c + 1) / 2, (b + d + 1) / 2]; };
const inE = (e, x, y) => enclAt(Math.floor(x), Math.floor(y)) === e;
const okSpot = (e, x, y, m = .42) => inE(e, x, y) && inE(e, x - m, y) && inE(e, x + m, y) && inE(e, x, y - m) && inE(e, x, y + m);
function spot(e, x, y) {                     // nejbližší dobré místo ve výběhu
  if (okSpot(e, x, y)) return [x, y];
  return tilesOf(e).map(([i, j]) => [i + .5, j + .5]).sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y))[0] || [x, y];
}
const around = o => { const r = []; for (let k = 0; k < o.w; k++) r.push([o.x + k, o.y - 1], [o.x + k, o.y + o.w], [o.x - 1, o.y + k], [o.x + o.w, o.y + k]); return r.filter(p => inMap(...p)); };
const touchesPath = o => around(o).some(([i, j]) => S.path[at(i, j)]);
const kindsOf = s => new Set(s.animals.map(a => a.k)).size;
const mates = a => S.animals.filter(b => b.e === a.e && b.k === a.k && !b.out).length;
const bestPair = s => s.animals.reduce((m, a) => Math.max(m, mates(a)), 0);
const enc = id => S.encl.find(e => e.id === id);
const load = e => S.animals.reduce((n, a) => n + (a.e === e.id ? ANIMALS[a.k].tiles * (a.baby ? .5 : 1) : 0), 0);

const NEEDS = [
  ['food', 'Najedené bříško', 'Má hlad. Nakrm ho!', a => a.hu < .7],
  ['space', 'Dost místa', 'Je tu těsno. Zvětši výběh, nebo někoho přestěhuj.', a => { const e = enc(a.e); return load(e) <= area(e); }],
  ['friend', 'Kamarád', 'Je mu smutno. Přidej stejné zvíře.', a => mates(a) > 1],
  ['green', 'Hezký domov', 'Dej do výběhu 2 rostliny nebo kameny.', a => S.objs.filter(o => o.e === a.e && (DECOR[o.k]?.plant)).length > 1],
  ['clean', 'Čisto', 'Je tu hovínko. Ukliď ho!', a => !S.poops.some(p => p.e === a.e)],
];
const mood = a => { const h = NEEDS.reduce((n, d) => n + (d[3](a) ? 1 : 0), 0); return a.sick ? Math.min(h, 1) : h; };
function wantVisitors() {
  const best = {};
  for (const a of S.animals) if (!a.sick && !a.out) best[a.k] = Math.max(best[a.k] || 0, ANIMALS[a.k].like * (.35 + (a.h || 0) * .13));
  let n = 2 + Object.values(best).reduce((x, y) => x + y, 0) + S.animals.length * .3 + S.objs.length * .06;
  n += new Set(S.objs.filter(o => SHOPS[o.k]).map(o => o.k)).size * .8;
  n *= 1 - Math.min(.5, S.litter.length * .025); if (runaway()) n *= .7; if (S.party > 0) n = n * 1.7 + 3;
  return Math.min(42, Math.round(n));
}

/* ================= stavění ================= */
let tool = null, tab = null, hover = null, drag = null;
const struct = () => JSON.stringify({ path: S.path, encl: S.encl, objs: S.objs, animals: S.animals });
function pushUndo(cost) { undo.push({ s: struct(), cost }); if (undo.length > 25) undo.shift(); $('#undo').disabled = false; }
function doUndo() {
  const u = undo.pop(); if (!u) return;
  const was = JSON.parse(u.s);
  S.path = was.path; S.encl = was.encl; S.objs = was.objs;
  const now = new Map(S.animals.map(a => [a.id, a]));
  S.animals = was.animals.map(a => { const n = now.get(a.id); if (n && n.e !== a.e) { n.e = a.e; n.x = a.x; n.y = a.y; n.tx = null; } return n || a; }); sel = null; ctxBar();
  S.poops = S.poops.filter(p => enc(p.e)); S.coins = Math.max(0, S.coins + u.cost);
  rebuild(); paintAll(); hud(); sfx('undo'); $('#undo').disabled = !undo.length;
}
function pay(n, X, Y) { S.coins -= n; S.today.stavby = (S.today.stavby || 0) + n; if (n) floatTxt(X, Y, (n > 0 ? '−' : '+') + Math.abs(n), n > 0 ? '#ffffff' : '#ffe14a'); hud(); }
function poor(n) { if (S.coins >= n) return false; toast(`Chybí ti ještě ${coinsTxt(n - S.coins)}. Počkej na návštěvníky!`); sfx('no'); return true; }
const freeTile = (i, j) => inMap(i, j) && mine(i, j) && !S.path[at(i, j)] && !occ[at(i, j)] && !eMap[at(i, j)];

function layPath(tiles) {
  tiles = tiles.filter(([i, j]) => freeTile(i, j)); if (!tiles.length) return;
  const can = Math.floor(S.coins / 2); if (!can) return poor(2);
  tiles = tiles.slice(0, can); pushUndo(tiles.length * 2);
  let a = N, b = N, c = 0, d = 0;
  for (const [i, j] of tiles) { S.path[at(i, j)] = 1; a = Math.min(a, i); b = Math.min(b, j); c = Math.max(c, i); d = Math.max(d, j); puff(i + .5, j + .5, 2); }
  S.stats.path += tiles.length; pay(tiles.length * 2, ...iso(c + .5, d)); rebuild(); paintTiles(a, b, c, d); sfx('path');
}
const rectOf = d => { const x = Math.min(d.a[0], d.b[0]), y = Math.min(d.a[1], d.b[1]); return { x, y, w: Math.abs(d.a[0] - d.b[0]) + 1, h: Math.abs(d.a[1] - d.b[1]) + 1 }; };
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function besides(tiles, b, not) {            // sousední výběhy se stejnou krajinou, nejdelší společný plot první
  const c = new Map(); for (const [i, j] of tiles) for (const [p, q] of SIDES) { const e = enclAt(i + p, j + q); if (e && e.b === b && e !== not) c.set(e, (c.get(e) || 0) + 1); }
  return [...c].sort((x, y) => y[1] - x[1]).map(x => x[0]);
}
const rectTiles = r => { const l = []; for (let i = 0; i < r.w; i++) for (let j = 0; j < r.h; j++) l.push([r.x + i, r.y + j]); return l; };
function together(list) {                    // můžou zvířata z těchto výběhů bydlet spolu?
  const k = new Set(S.animals.filter(a => list.some(e => e.id === a.e)).map(a => a.k)); return k.size < 2 || ![...k].some(x => HUNTERS.includes(x));
}
const canJoin = (first, list) => { const r = first ? [first] : []; for (const e of list) if (together([...r, e])) r.push(e); return first ? r.slice(1) : r; };
function rectErr(r, b) {
  if (rectTiles(r).some(([i, j]) => inMap(i, j) && !mine(i, j))) return 'Tady je ještě les. Nejdřív ho kup.';
  if (rectTiles(r).some(([i, j]) => !freeTile(i, j))) return 'Tady už něco stojí. Zkus jiné místo.';
  if (r.w > 9 || r.h > 9) return 'To je moc! Najednou jde postavit nejvíc 9 × 9.';
  if ((r.w < 3 || r.h < 3) && !(b && canJoin(null, besides(rectTiles(r), b)).length)) return 'Nový výběh musí mít aspoň 3 × 3 políčka. Táhni dál!';
}
function buildEncl(r, b) {
  const er = rectErr(r, b); if (er) { toast(er); sfx('no'); return; }
  const cost = r.w * r.h * BIOMES[b].cost; if (poor(cost)) return;
  const near = canJoin(null, besides(rectTiles(r), b)), go = join => {
    pushUndo(cost); const e = { id: S.nid++, r: [[r.x, r.y, r.w, r.h]], b, c: cost, bt: {} }; S.encl.push(e);
    if (join) { fuse(near[0], [...near.slice(1), e]); toast('Výběh je větší! Plot uprostřed zmizel.'); }
    else { rebuild(); paintTiles(r.x, r.y, r.x + r.w - 1, r.y + r.h - 1); toast({ sav: 'Savana je hotová!', jun: 'Džungle je hotová!', ice: 'Sníh je hotový!', wat: 'Jezírko je hotové!' }[b] + ' Teď tam pusť zvíře.'); }
    for (const [i, j] of rectTiles(r)) if (i === r.x || j === r.y || i === r.x + r.w - 1 || j === r.y + r.h - 1) puff(i + .5, j + .5, 2);
    pay(cost, ...iso(r.x + r.w / 2, r.y + r.h / 2)); sfx('build');
  };
  if (!near.length) go(0); else if (r.w < 3 || r.h < 3) go(1);
  else ask('Spojit s vedlejším výběhem?', 'Stavíš hned vedle. Když je spojíš, bude z nich jeden velký výběh bez plotu uprostřed.', 'Spojit', () => go(1), 'Nechat zvlášť', () => go(0), 'go');
}
function fuse(e, list) {                     // připojí výběhy ze seznamu k výběhu e
  for (const o of list) { e.r.push(...o.r); e.c += o.c; for (const a of S.animals) if (a.e === o.id) a.e = e.id; for (const p of S.poops) if (p.e === o.id) p.e = e.id; S.encl = S.encl.filter(x => x !== o); }
  S.stats.merge++; rebuild(); const b = boxOf(e); paintTiles(...b);
}
function animalErr(k, e) {
  const A = ANIMALS[k];
  if (!e) return `${A.name} potřebuje výběh: ${BIOMES[A.biome].name}.`;
  if (e.b !== A.biome) return `Tady by se ${A.name.toLowerCase()} necítil dobře. Potřebuje: ${BIOMES[A.biome].name}.`.replace('necítil', /a$|e$/.test(A.name) ? 'necítila' : 'necítil');
  const other = S.animals.find(a => a.e === e.id && a.k !== k && (HUNTERS.includes(k) || HUNTERS.includes(a.k)));
  if (other) return `${HUNTERS.includes(k) ? A.name : ANIMALS[other.k].name} by ostatní honil. Postav mu vlastní výběh!`;
  if (load(e) + A.tiles > area(e) * 1.5) return 'Sem už se nikdo nevejde. Zvětši výběh, nebo postav další!';
}
function addAnimal(k, e, x, y) {
  const er = animalErr(k, e); if (er) { toast(er); sfx('no'); return; }
  const A = ANIMALS[k]; if (poor(A.price)) return;
  pushUndo(A.price);
  const a = mkAnimal(k, e, x, y); a.p = A.price; S.animals.push(a);
  pay(A.price, ...iso(x, y)); hearts(x, y, 4); sfx('animal', k);
  if (!S.album[k]) { S.album[k] = 1; toast(`Nové zvíře v knize: ${A.name}!`); }
}
function mkAnimal(k, e, x, y, baby) {
  const used = new Set(S.animals.map(a => a.name)), free = NAMES.filter(n => !used.has(n));
  [x, y] = spot(e, x, y);
  return { id: S.nid++, k, e: e.id, x, y, p: 0, name: pick(free.length ? free : NAMES), hu: S.stats.fed ? rnd(0, .25) : .66, h: 3, baby: baby ? 1 : 0, age: 0, wait: 1, joy: 2 };
}
const objAt = (gx, gy, w) => [Math.floor(gx - (w - 1) / 2), Math.floor(gy - (w - 1) / 2)];
function objErr(k, x, y, self) {
  const sh = SHOPS[k], w = sh ? sh.w : (BIG[k] || 1);
  for (let i = 0; i < w; i++) for (let j = 0; j < w; j++) {
    const a = x + i, b = y + j; if (!inMap(a, b)) return 'Tady už končí naše zoo.';
    if (!mine(a, b)) return 'Tady je ještě les. Nejdřív ho kup.';
    if (S.path[at(a, b)]) return 'Tady vede cesta. Postav to vedle ní.';
    if (occ[at(a, b)] && occ[at(a, b)] !== self) return 'Tady už něco stojí.';
    const e = eMap[at(a, b)]; if (e && !DECOR[k]?.inside) return 'Tohle do výběhu nepatří.';
    if (e !== eMap[at(x, y)]) return 'Tady překáží plot.';
  }
}
const BIG = {};                    // ozdoby větší než jedno políčko
// natočení: lavička má 4 směry (0 → +x, 1 → +y, 2 → −x, 3 → −y), ostatní věci 2 (zrcadlově)
const turns = k => k === 'lavicka' ? 4 : 2;
function autoRot(k, x, y, w) {               // čelem k cestě
  const p = (a, b) => { for (let i = 0; i < w; i++) if (pathOK(x + (a ? (a > 0 ? w : -1) : i), y + (b ? (b > 0 ? w : -1) : i))) return true; };
  if (k === 'lavicka') return p(1, 0) ? 0 : p(0, 1) ? 1 : p(-1, 0) ? 2 : p(0, -1) ? 3 : 0;
  return SHOPS[k] && !p(0, 1) && p(1, 0) ? 1 : 0;
}
const pathOK = (i, j) => inMap(i, j) && S.path[at(i, j)];
let sel = null;                              // vybraná věc: jde otočit, přesunout, zbourat
function turn(o) { o.rot = ((o.rot || 0) + 1) % turns(o.k); o.pop = .5; sfx('tap'); save(); }
function ctxBar() {
  const c = $('#ctx'), o = sel; c.hidden = !o; if (!o) return;
  c.innerHTML = `<b>${(SHOPS[o.k] || DECOR[o.k]).name}</b><button class="b" data-c="rot">${icon('i_rot', 24, 1)}Otočit</button><button class="b" data-c="move">${icon('i_move', 24, 1)}Přesunout</button><button class="b" data-c="del" aria-label="Zbourat">${icon('i_dozer', 30, 1)}</button>`;
}
function select(o) { sel = o; ctxBar(); if (o) $('#tip').hidden = true; }
function moveObj(o, gx, gy) {
  const [x, y] = objAt(gx, gy, o.w), er = objErr(o.k, x, y, o); if (er) { toast(er); sfx('no'); return; }
  pushUndo(0); o.x = x; o.y = y; if (o.k === 'lavicka' || SHOPS[o.k]) o.rot = autoRot(o.k, x, y, o.w); o.pop = 1; rebuild(); puff(x + o.w / 2, y + o.w / 2, 5); sfx('build'); setTool(null); select(o);
}
function moveAnimalTo(a, e, x, y) {
  if (e && e.id === a.e) { toast('Tady už bydlí. Vyber jiný výběh.'); return; }
  const er = animalErr(a.k, e); if (er) { toast(er); sfx('no'); return; }
  pushUndo(0); puff(a.x, a.y, 6); a.e = e.id; [a.x, a.y] = spot(e, x, y); a.tx = null; a.wait = 1; a.joy = 2; S.stats.moved++;
  puff(a.x, a.y, 6); hearts(a.x, a.y, 3); sfx('animal', a.k); toast(`${a.name} má nový domov!`); setTool(null); quest();
}
function addObj(k, gx, gy) {
  const d = SHOPS[k] || DECOR[k], w = SHOPS[k] ? d.w : (BIG[k] || 1), [x, y] = objAt(gx, gy, w);
  const er = objErr(k, x, y); if (er) { toast(er); sfx('no'); return; }
  if (poor(d.price)) return;
  pushUndo(d.price);
  const o = { id: S.nid++, k, x, y, w, p: d.price, rot: tool?.rot ?? autoRot(k, x, y, w), pop: 1 }; S.objs.push(o); rebuild(); select(o);
  for (let i = 0; i < 3 * w; i++) puff(x + rnd(0, w), y + rnd(0, w), 1);
  pay(d.price, ...iso(x + w / 2, y + w / 2)); sfx('build');
  if (d.vet) toast('Veterina je otevřená. Nemocná zvířata se teď uzdraví sama.');
  else if (SHOPS[k] && !touchesPath(o)) toast('Ještě sem natáhni cestu, ať sem lidé dojdou.');
}
const priceOf = o => o.free ? 0 : o.p ?? (SHOPS[o.k] || DECOR[o.k]).price;
function dropObj(o) { const c = priceOf(o); pushUndo(-c); S.objs = S.objs.filter(b => b !== o); rebuild(); pay(-c, ...iso(o.x + o.w / 2, o.y + o.w / 2)); puff(o.x + o.w / 2, o.y + o.w / 2, 6); sfx('undo'); select(null); }
function demolish(px, py, gx, gy) {
  const i = Math.floor(gx), j = Math.floor(gy);
  const a = hitAnimal(px, py), o = hitObj(px, py) || (inMap(i, j) && occ[at(i, j)]);
  if (a?.out) return catchIt(a);
  if (a) { const c = a.p || 0; pushUndo(-c); S.animals = S.animals.filter(b => b !== a); pay(-c, ...iso(a.x, a.y)); puff(a.x, a.y, 6); sfx('undo'); return; }
  if (o) return dropObj(o);
  if (!inMap(i, j)) return;
  if (S.path[at(i, j)]) {
    if (i === GATE && j === N - 1) return toast('Tenhle kousek musí zůstat. Je u brány!');
    pushUndo(-2); S.path[at(i, j)] = 0; rebuild(); paintTiles(i, j, i, j); pay(-2, ...iso(i + .5, j + .5)); sfx('undo'); return;
  }
  if (eMap[at(i, j)]) dropEncl(eMap[at(i, j)]);
}
function dropEncl(e) {
  const inn = S.animals.filter(b => b.e === e.id), go = () => {
    let c = e.c; for (const b of inn) c += b.p || 0; const bx = boxOf(e), m = midOf(e);
    pushUndo(-c); S.encl = S.encl.filter(b => b !== e); S.animals = S.animals.filter(b => b.e !== e.id); S.poops = S.poops.filter(p => p.e !== e.id);
    rebuild(); paintTiles(...bx); pay(-c, ...iso(...m)); sfx('undo');
  };
  if (inn.length) ask('Zbourat celý výběh?', `Bydlí tu ${inn.length} ${plural(inn.length, 'zvíře', 'zvířata', 'zvířat')}. Odstěhují se a mince dostaneš zpátky.`, 'Zbourat', go); else go();
}

/* ================= simulace ================= */
let tick = 0, spawnT = 0, quizT = 25;
function sim(dt) {
  S.tod += dt / DAY; if (S.tod >= 1) { S.tod -= 1; newDay(); }
  confetti(dt);
  for (const a of S.animals) moveAnimal(a, dt);
  for (const v of S.visitors) moveVisitor(v, dt);
  S.visitors = S.visitors.filter(v => !v.gone);
  if ((spawnT -= dt) < 0) { spawnT = S.party > 0 ? .5 : rnd(1.2, 3); if (S.visitors.length < wantVisitors()) spawnVisitor(); }
  for (const p of pickups) { p.t += dt; if (p.t > 9) take(p); }
  pickups = pickups.filter(p => !p.done);
  if ((tick += dt) > 1) { tick -= 1; second(); }
  for (const f of flies) { f.t += dt; f.x += Math.cos(f.d) * dt * .8; f.y += Math.sin(f.d) * dt * .8; if (Math.random() < dt) f.d += rnd(-1.4, 1.4); if (f.x < 0 || f.y < 0 || f.x > N || f.y > N) f.d += Math.PI; }
}
function second() {
  for (const a of S.animals) {
    const e = enc(a.e), feeder = S.objs.some(o => o.e === a.e && o.k === 'krmelec');
    if (a.out) continue;
    a.hu = Math.min(1, a.hu + (feeder ? .0022 : .0075)); if (feeder && a.hu > .55) a.hu = .1;
    a.h = mood(a);
    if (a.baby && ++a.age > 200) { a.baby = 0; hearts(a.x, a.y, 5); toast(`${a.name} už vyrostl${/a$/.test(a.name) ? 'a' : ''}!`); }
    if (Math.random() < .009 && S.poops.length < 10 && !S.poops.some(p => p.e === a.e)) S.poops.push({ x: a.x, y: a.y, e: a.e });
    if (!a.baby && a.h >= 4 && !S.animals.some(b => b.e === a.e && b.k === a.k && b.baby)) {
      const grown = S.animals.filter(b => b.e === a.e && b.k === a.k && !b.baby && b.h >= 4);
      if (grown[0] === a && grown.length > 1 && load(e) + ANIMALS[a.k].tiles * .5 <= area(e)) {
        e.bt = e.bt || {}; e.bt[a.k] = (e.bt[a.k] || 0) + 1;
        if (e.bt[a.k] > 80 + S.stats.babies * 25) { e.bt[a.k] = 0; birth(a, e); }
      }
    }
  }
  illness(); escapes();
  if ((quizT -= 1) < 0 && S.done.length >= 2 && !S.visitors.some(v => v.quiz)) {
    const c = S.visitors.filter(v => [0, 1, 6, 7].includes(v.who) && !v.leave && v.y < N); if (c.length) { pick(c).quiz = 1; quizT = curQ()?.id === 'kviz' ? 12 : 70; }
  }
  const need = LEVELS[S.level] ?? LEVELS[LEVELS.length - 1] + (S.level - LEVELS.length + 1) * 1000;
  if (S.hearts >= need && $('#card').hidden && !drag) levelUp();
  quest(); hud();
}
function birth(a, e) {
  const b = mkAnimal(a.k, e, a.x + .4, a.y + .3, 1); b.hu = 0; S.animals.push(b); S.stats.babies++; undo = []; $('#undo').disabled = true;
  hearts(b.x, b.y, 10); sfx('level'); focusOn(b.x, b.y);
  card(`<div class="pop">${icon(a.k + 'b3', 150, 4)}</div><h2>Narodilo se mládě!</h2><p>${ANIMALS[a.k].name} ${esc(a.name)} má miminko. Jak se bude jmenovat?</p>
    <div class="namer"><input id="nm" maxlength="14" value="${esc(b.name)}" aria-label="Jméno mláděte"><button class="b" id="dice">Jiné</button></div><button class="b go" id="ok">Vítej v zoo!</button>`, 'happy');
  $('#dice').onclick = () => { $('#nm').value = pick(NAMES); sfx('tap'); };
  $('#ok').onclick = () => { b.name = $('#nm').value.trim() || b.name; closeCard(); };
}
const blocked = (e, x, y) => { const o = occ[at(Math.floor(x), Math.floor(y))]; return o && o.e === e.id; };
function moveAnimal(a, dt) {
  const e = enc(a.e), A = ANIMALS[a.k]; if (!e) return;
  a.joy = Math.max(0, (a.joy || 0) - dt); a.st = a.st || 0;
  if (a.out) return runOut(a, dt);
  const sleepy = night() > .8;
  if (a.tx == null) {
    a.wait -= dt * (sleepy ? .25 : 1);
    let best = -1;
    if (a.wait < 0) for (let k = 0; k < 10; k++) {
      const [p, q] = pick(tilesOf(e)), x = p + Math.random(), y = q + Math.random(), d = Math.hypot(x - a.x, y - a.y);
      let ok = d > .6 && d < 4.5 && okSpot(e, x, y); for (let t = .15; ok && t <= 1.01; t += .1) { const X = a.x + (x - a.x) * t, Y = a.y + (y - a.y) * t; if (!inE(e, X, Y) || blocked(e, X, Y)) ok = false; }
      if (!ok) continue; let far = 3; for (const b of S.animals) if (b !== a && b.e === a.e) far = Math.min(far, Math.hypot((b.tx ?? b.x) - x, (b.ty ?? b.y) - y));
      if (far > best) { best = far; a.tx = x; a.ty = y; }
    }
    if (a.wait < 0 && a.tx == null) a.wait = 1;
    return;
  }
  const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy), v = A.speed * (a.sick ? .35 : .7) * dt;
  if (Math.abs(dx - dy) > .05) a.f = dx - dy > 0 ? 1 : 0;
  if (d < v) { a.x = a.tx; a.y = a.ty; a.tx = null; a.wait = rnd(1.5, 6); if (Math.random() < .2 && a.h > 3) a.joy = 1.6; return; }
  a.x += dx / d * v; a.y += dy / d * v; a.st += v * 3.4;
}
function spawnVisitor() {
  const side = Math.random() < .5 ? -1 : 1, who = Math.floor(Math.random() * 8);
  S.visitors.push({ who, x: GATE + .5 + side * rnd(9, 13), y: N + 1.5, ox: rnd(-.2, .2), oy: rnd(-.2, .2), way: [[GATE + .5, N + 1.5], [GATE + .5, N + .3], [GATE + .5, N - .5]], sp: rnd(.85, 1.2), st: 0, seen: {}, been: {}, steps: 0, pause: 0, bal: -1 });
  if (Math.random() < .22) giveJunk(S.visitors.at(-1), pick([0, 1, 3]), 14, 34);      // někdo si nese svačinu
}
function moveVisitor(v, dt) {
  if (v.say && (v.sayT -= dt) < 0) v.say = null;
  if (v.run > 0) v.run -= dt; carry(v, dt);
  if (v.pause > 0) {
    v.pause -= dt;
    if (v.pause <= 0 && v.act) { v.act(); v.act = null; }
    return;
  }
  if (!v.way.length) { choose(v); if (!v.way.length) return; }
  const [tx, ty] = v.way[0], dx = tx - v.x, dy = ty - v.y, d = Math.hypot(dx, dy), s = v.sp * (v.run > 0 ? 1.9 : 1) * dt;
  if (Math.abs(dx - dy) > .02) v.f = dx - dy > 0 ? 1 : 0;
  v.st += s * 4.2;
  if (d <= s) {
    v.x = tx; v.y = ty; v.way.shift();
    if (v.leave === 2 && !v.way.length) v.gone = 1;
    else if (v.y < N && !v.leave) arrive(v);
    if (v.y === N + .3 && !v.leave && !v.paid) { v.paid = 1; drop(v, 3, 'vstup'); }
  } else { v.x += dx / d * s; v.y += dy / d * s; }
}
const face = (v, x, y) => { v.f = (x - v.x) - (y - v.y) > 0 ? 1 : 0; };
function arrive(v) {
  const i = Math.floor(v.x), j = Math.floor(v.y);
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
    const x = i + a, y = j + b; if (!inMap(x, y)) continue;
    const e = eMap[at(x, y)], o = occ[at(x, y)];
    if (e && !v.seen[e.id]) {
      const zoo = S.animals.filter(n => n.e === e.id && !n.out); if (!zoo.length) continue;
      v.seen[e.id] = 1; face(v, x + .5, y + .5); v.pause = rnd(2, 3.6);
      const best = zoo.reduce((m, n) => ANIMALS[n.k].like * n.h > ANIMALS[m.k].like * m.h ? n : m), val = best.h < 3 ? 0 : 1 + Math.round(ANIMALS[best.k].like * best.h / 14);
      if (Math.random() < .35) speak(v, pick([`Jé, ${ANIMALS[best.k].name.toLowerCase()}!`, best.h > 3 ? `${best.name} je tak krásn${/a$/.test(best.name) ? 'á' : 'ý'}!` : best.sick ? 'Není nemocné?' : best.hu > .7 ? 'Myslím, že má hlad.' : 'Vypadá trochu smutně.']));
      v.act = () => { v.emo = best.h > 2 ? 'heart' : null; v.emoT = 1.6; S.stats.seen++; const h = best.h >= 5 ? 2 : best.h > 2 ? 1 : 0; S.hearts += h; if (h) hearts(v.x, v.y, h); if (val) drop(v, val, 'zvirata'); };
      return;
    }
    if (o && SHOPS[o.k]?.earn && Math.abs(a) + Math.abs(b) === 1 && !v.seen['o' + o.k] && Math.random() < .65) {
      const s = SHOPS[o.k]; v.seen['o' + o.k] = 1; face(v, x + .5, y + .5); v.pause = o.k === 'kolotoc' ? 4 : 2; o.busy = 3;
      if (Math.random() < .4) speak(v, s.say);
      v.act = () => { drop(v, s.earn, 'stanky'); if (s.junk != null) giveJunk(v, s.junk, 5, 13); if (o.k === 'balonky') v.bal = Math.floor(Math.random() * 4); S.hearts++; hearts(v.x, v.y, 1); };
      return;
    }
  }
}
function choose(v) {
  const i = Math.floor(v.x), j = Math.floor(v.y), c = at(i, j);
  if (i === GATE && j >= N - 1 && (v.leave || v.steps > 40)) { const s = Math.random() < .5 ? -1 : 1; v.leave = 2; v.way = [[GATE + .5, N + .3], [GATE + .5, N + 1.5], [GATE + .5 + s * 11, N + 1.5]]; return; }
  v.steps++; v.been[c] = (v.been[c] || 0) + 1;
  if (v.steps > 34 + v.sp * 20) v.leave = 1;
  let n = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [i + a, j + b]).filter(([a, b]) => inMap(a, b) && S.path[at(a, b)]);
  if (!n.length || dist[c] < 0) { v.leave = 2; v.way = [[GATE + .5, N + 1.5], [GATE + 9, N + 1.5]]; return; }
  if (v.leave) n.sort((a, b) => dist[at(...a)] - dist[at(...b)]);
  else { n = n.map(p => [p, (v.been[at(...p)] || 0) + Math.random() * .9]).sort((a, b) => a[1] - b[1]).map(p => p[0]); if (Math.random() < .03) speak(v, pick(S.litter.length > 7 ? SAY.dirty : S.animals.length ? (S.objs.some(o => o.k === 'zmrzlina') ? SAY.hi : [...SAY.hi, ...SAY.hungry]) : SAY.empty)); }
  v.way = [[n[0][0] + .5, n[0][1] + .5]];
}
const speak = (v, t) => { v.say = t; v.sayT = 3.2; };
const drop = (v, n, c) => pickups.push({ c, x: v.x + rnd(-.25, .25), y: v.y + rnd(-.2, .3), n, t: 0 });
function take(p) { if (p.done) return; p.done = 1; earn(p.n, p.c); const [X, Y] = iso(p.x, p.y); floatTxt(X, Y - 26, '+' + p.n, '#ffe14a'); sfx('coin'); hud(); }

/* ---------- efekty ---------- */
const puff = (x, y, n) => { for (let k = 0; k < n; k++) { const [X, Y] = iso(x, y); fx.push({ t: 0, l: .5, X: X + rnd(-12, 12), Y: Y + rnd(-5, 5), vx: rnd(-14, 14), vy: rnd(-16, -4), c: pick(['#fff4d6', '#e9d5a4', '#ffffff']), s: pick([2, 3, 4]) }); } };
const hearts = (x, y, n) => { for (let k = 0; k < n; k++) { const [X, Y] = iso(x, y); fx.push({ t: -k * .12, l: 1.3, X: X + rnd(-14, 14), Y: Y - 34, vx: rnd(-5, 5), vy: rnd(-26, -16), i: 'i_heart_s' }); } };
const floatTxt = (X, Y, s, c) => fx.push({ t: 0, l: 1.3, X, Y: Y - 12, vx: 0, vy: -20, txt: s, c });
const night = () => { const t = S.tod; return t < .62 ? 0 : t < .72 ? (t - .62) * 10 : t < .9 ? 1 : (1 - t) * 10; };

/* ================= kreslení ================= */
const cv = $('#world'), ctx = cv.getContext('2d');
const cam = { x: 0, y: 0 }; let Z = 2, W = 0, H = 0, dpr = 1;
let statics = [];
const DY = { };                                        // doladění výšky jednotlivých spritů
function buildStatics() {
  statics = [];
  for (const o of S.objs) statics.push({ d: o.x + o.y + o.w, o });
  for (const e of S.encl) {                  // plot stojí jen na okraji výběhu
    const f = BIOMES[e.b].fence, m = (i, j) => enclAt(i, j) === e;
    for (const [i, j] of tilesOf(e)) {
      if (!m(i, j - 1)) statics.push({ d: i + .5 + j - .4, f: f + 'x', x: i, y: j });
      if (!m(i, j + 1)) statics.push({ d: i + .9 + j + 1, f: f + 'x', x: i, y: j + 1 });
      if (!m(i - 1, j)) statics.push({ d: j + .5 + i - .4, f: f + 'y', x: i, y: j });
      if (!m(i + 1, j)) statics.push({ d: j + .9 + i + 1, f: f + 'y', x: i + 1, y: j });
    }
  }
  for (let p = 0; p < 9; p++) if (!S.land[p]) {   // les, který jde koupit
    const X = (p % 3) * 8, Y = ((p / 3) | 0) * 8; statics.push({ d: X + Y + 9.2, sg: 1, x: X + 4.6, y: Y + 4.6 });
    for (let i = X; i < X + 8; i++) for (let j = Y; j < Y + 8; j++) if (!occ[at(i, j)] && hash(i, j, 77) < .5 && Math.hypot(i - X - 5, j - Y - 5) > 1.9) statics.push(tree(i, j));
  }
  statics.push({ d: GATE + N + .5, g: 1 });
  statics.push(...forest);
}
const TREES = ['dub', 'dub', 'dub2', 'dub2', 'dub2', 'tresen', 'ker'];
const tree = (i, j) => { const x = i + .3 + hash(i, j, 78) * .4, y = j + .3 + hash(i, j, 79) * .4; return { d: x + y, t: TREES[Math.floor(hash(i, j, 80) * TREES.length)], x, y, fl: hash(i, j, 81) > .5 }; };
const forest = [];
{ // les kolem zoo
  for (let i = -M; i < N + M; i++) for (let j = -M; j < N + M; j++) {
    if (i > -2 && j > -2 && i < N + 1 && j < N + 4) continue;
    if (j >= N && j <= N + 3) continue;
    if (hash(i, j, 77) > .5) continue;
    forest.push(tree(i, j));
  }
}
function resize() {
  dpr = window.devicePixelRatio || 1; const r = cv.getBoundingClientRect();
  W = cv.width = Math.max(1, Math.round(r.width * dpr)); H = cv.height = Math.max(1, Math.round(r.height * dpr)); ctx.imageSmoothingEnabled = false;
}
const fitZoom = () => { const css = Math.min(W, H * 1.4) / dpr; Z = Math.max(1, Math.round((css < 600 ? 1 : css < 1100 ? 1.6 : 2) * dpr)); };
const toWorld = (px, py) => [(px * dpr - W / 2) / Z + cam.x, (py * dpr - H / 2) / Z + cam.y];
function clampCam() { const L = N * 32 + 60; cam.x = clamp(cam.x, -L, L); cam.y = clamp(cam.y, -20, N * 32 + 90); }

let T = 0;
function draw() {
  const ox = Math.round(W / 2 - cam.x * Z), oy = Math.round(H / 2 - cam.y * Z);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#468f41'; ctx.fillRect(0, 0, W, H);
  ctx.setTransform(Z, 0, 0, Z, ox, oy);
  ctx.drawImage(ground, GX, GY);
  const x0 = -ox / Z, y0 = -oy / Z, x1 = x0 + W / Z, y1 = y0 + H / Z;
  const vis = (X, Y, m = 90) => X > x0 - m && X < x1 + m && Y > y0 - 30 && Y < y1 + m * 1.3;

  // odlesky na vodě
  for (const e of S.encl) if (e.b === 'wat') for (const [i, j] of tilesOf(e)) for (let k = 0; k < 2; k++) {
    const x = i + hash(i, j, k), y = j + hash(j, i, k + 5); if (!inWater(e, x, y) || shoreDist(e, x, y) < .95) continue;
    const p = (T * .35 + hash(i, j, k + 9)) % 1, w = Math.round(Math.sin(p * Math.PI) * 7); if (w < 2) continue;
    const [X, Y] = iso(x, y); ctx.fillStyle = '#d6f4fb'; ctx.fillRect(Math.round(X - w / 2), Math.round(Y + p * 3), w, 1);
  }
  drawTool();
  // vše, co stojí, seřazené odzadu dopředu
  const L = [];
  for (const s of statics) { const [X, Y] = s.o ? iso(s.o.x + s.o.w / 2, s.o.y + s.o.w / 2) : s.g ? iso(GATE + .5, N) : iso(s.x, s.y); if (vis(X, Y, 130)) { s.X = X; s.Y = Y; L.push(s); } }
  for (const a of S.animals) { const [X, Y] = iso(a.x, a.y); if (vis(X, Y)) L.push({ d: a.x + a.y, a, X, Y }); }
  for (const v of S.visitors) { const [X, Y] = iso(v.x + v.ox, v.y + v.oy); if (vis(X, Y)) L.push({ d: v.x + v.y + v.ox + v.oy, v, X, Y }); }
  for (const p of S.poops) { const [X, Y] = iso(p.x, p.y); if (vis(X, Y)) L.push({ d: p.x + p.y - .05, p, X, Y }); }
  for (const l of S.litter) { const [X, Y] = iso(l.x, l.y); if (vis(X, Y)) L.push({ d: l.x + l.y - .3, l, X, Y }); }
  L.sort((a, b) => a.d - b.d);
  for (const s of L) {
    if (s.f) { const c = FENCE[s.f]; ctx.drawImage(c, Math.round(s.X) - (s.f.endsWith('x') ? 3 : 35), Math.round(s.Y) - 21); }
    else if (s.l) blit(ctx, `i_j${s.l.t}_s`, s.X, s.Y + 4, s.l.x * 10 & 1);
    else if (s.sg) blit(ctx, 'cedule', s.X, s.Y + 8);
    else if (s.t) blit(ctx, s.t, s.X, s.Y + 6, s.fl);
    else if (s.g) blit(ctx, 'gate', s.X, s.Y + (DY.gate ?? 31));
    else if (s.o) drawObj(s.o, s.X, s.Y);
    else if (s.a) drawAnimal(s.a, s.X, s.Y);
    else if (s.v) drawVisitor(s.v, s.X, s.Y);
    else blit(ctx, 'i_poop_s', s.X, s.Y + 4);
  }
  for (const f of flies) { const [X, Y] = iso(f.x, f.y); if (vis(X, Y)) ctx.drawImage(TINY.fly[f.c][(T * 9 + f.c | 0) & 1], Math.round(X), Math.round(Y - 24 + Math.sin(f.t * 3) * 6)); }
  drawGhost();
  // noc a lampy
  const n = night();
  if (n > 0) {
    ctx.fillStyle = `rgba(22,26,92,${.46 * n})`; ctx.fillRect(x0 - 1, y0 - 1, W / Z + 2, H / Z + 2);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = n;
    for (const o of S.objs) if (DECOR[o.k]?.glow || SHOPS[o.k]) { const [X, Y] = iso(o.x + o.w / 2, o.y + o.w / 2); if (vis(X, Y)) ctx.drawImage(TINY.glow, X - 75, Y - 34); }
    const [X, Y] = iso(GATE + .5, N); ctx.drawImage(TINY.glow, X - 75, Y - 34);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  overlays(L);
}
function drawObj(o, X, Y) {
  let y = Y + (DY[o.k] ?? (o.w === 2 ? 27 : 8));
  if (o.pop > 0) { o.pop -= .04; y -= Math.round(Math.sin(Math.max(0, o.pop) * Math.PI) * 14); }
  if (o.busy > 0) { o.busy -= .016; if (!calm) y -= Math.floor(T * 6) & 1; }
  const [n, f] = lookOf(o.k, o.rot || 0); blit(ctx, n, X, y, f);
}
// jméno obrázku a zrcadlení podle natočení
const lookOf = (k, r) => k === 'lavicka' ? [['lavicka', 0], ['lavicka', 1], ['lavickaB', 1], ['lavickaB', 0]][r] : [k, r & 1];
function drawAnimal(a, X, Y) {
  const A = ANIMALS[a.k], e = enc(a.e); if (!e) return;
  const wet = inWater(e, a.x, a.y) && a.k !== 'plamenak', deep = inWater(e, a.x, a.y);
  let fr = 0, hop = 0;
  if (a.joy > 0) { fr = 3; hop = calm ? 0 : Math.round(Math.abs(Math.sin(a.joy * 8)) * 5); }
  else if (a.tx != null) { const s = Math.floor(a.st * 1.6) & 3; fr = [1, 0, 2, 0][s]; hop = s & 1 ? 1 : 0; }
  else if (night() > .8 && a.wait > 1) fr = 3;
  else hop = (T + a.id * .7) % 1.6 < .8 ? 0 : 0;
  const nm = a.k + (a.baby ? 'b' : '') + fr, s = ATLAS[nm]; if (!s) return;
  const y = Y + 7 - hop;
  if (wet) {
    const cut = Math.round(s[3] * .3); blit(ctx, nm, X, y, a.f, cut, a.sick);
    ctx.fillStyle = '#d6f4fb'; const w = Math.round(s[2] * .42), r = Math.floor(T * 2 + a.id) & 1;
    ctx.fillRect(Math.round(X) - w - r, Math.round(y), w * 2 + r * 2, 1); ctx.fillRect(Math.round(X) - w + 6, Math.round(y) + 2, w * 2 - 12, 1);
  } else {
    if (!deep) { const h = s[2] < 30 ? TINY.sh.s : s[2] < 56 ? TINY.sh.m : TINY.sh.l; ctx.drawImage(h, Math.round(X - h.width / 2), Math.round(Y + 6 - h.height / 2)); }
    blit(ctx, nm, X, y, a.f, 0, a.sick);
  }
}
function drawVisitor(v, X, Y) {
  const s = v.pause > 0 ? -1 : Math.floor(v.st) & 3, fr = s < 0 ? 0 : [1, 0, 2, 0][s];
  ctx.drawImage(TINY.sh.s, Math.round(X) - 9, Math.round(Y) - 1);
  blit(ctx, `v${v.who}_${fr}`, X, Y + 4 - (s & 1 && s > 0 ? 1 : 0), v.f);
  if (v.bal >= 0) ctx.drawImage(TINY.balloon[v.bal], Math.round(X) + (v.f ? 5 : -12), Math.round(Y) - 48 + Math.round(Math.sin(T * 2 + v.sp * 9)));
}
const topOf = a => { const s = ATLAS[a.k + (a.baby ? 'b0' : '0')]; return s ? s[3] : 40; };
function bubble(X, Y, ic, k = 0) { const b = calm ? 0 : Math.round(Math.sin(T * 4 + k) * 1.5); ctx.drawImage(TINY.bubble, Math.round(X) - 11, Math.round(Y) - 26 + b); const s = ATLAS[ic]; blit(ctx, ic, X, Y - 26 + b + 10 + (s ? s[3] / 2 : 0)); }
function overlays(L) {
  for (const s of L) {
    if (s.a) {
      const wet = inWater(enc(s.a.e), s.a.x, s.a.y) && s.a.k !== 'plamenak' ? .7 : 1, y = s.Y + 4 - topOf(s.a) * wet;
      if (s.a.out) bubble(s.X, y, 'i_excl_s', s.a.id); else if (s.a.sick) bubble(s.X, y, 'i_thermo_s', s.a.id);
      else if (s.a.hu >= .7) bubble(s.X, y, 'i_food_s', s.a.id);
      else if (night() > .8 && s.a.tx == null && s.a.wait > 1) for (let k = 0; k < 2; k++) { const p = (T * .5 + k * .5 + s.a.id * .3) % 1; ctx.globalAlpha = 1 - p; ctx.drawImage(TINY.z, Math.round(s.X + 6 + p * 9), Math.round(y - p * 16)); ctx.globalAlpha = 1; }
    }
    if (s.v) { if (s.v.quiz) bubble(s.X, s.Y - 40, 'i_quiz_s'); }
  }
  for (const p of pickups) {
    const [X, Y] = iso(p.x, p.y), h = p.t < .5 ? Math.sin(p.t / .5 * Math.PI) * 16 : calm ? 0 : Math.abs(Math.sin(p.t * 3)) * 2;
    if (p.t > 7.5 && (p.t * 8 & 1)) continue; blit(ctx, 'i_coin_s', X, Y + 4 - h);
  }
  ctx.textAlign = 'center';
  for (const f of fx) {
    if (f.t < 0) continue; const X = Math.round(f.X + f.vx * f.t), Y = Math.round(f.Y + f.vy * f.t);
    if (f.i) blit(ctx, f.i, X, Y); else if (f.txt) label(f.txt, X, Y, f.c, 13); else { ctx.fillStyle = f.c; const s = Math.max(1, Math.round(f.s * (1 - f.t / f.l))); ctx.fillRect(X, Y, s, s); }
  }
  for (const s of L) if (s.sg) { label(`Les: ${landPrice()}`, s.X, s.Y - 34, '#ffe14a', 12); }
  for (const s of L) if (s.v?.say && !s.v.quiz) sayBox(s.v.say, s.X, s.Y - 51);
}
// popisky se kreslí ostře v rozlišení displeje
function label(t, X, Y, col, px) {
  const m = ctx.getTransform(), x = X * m.a + m.e, y = Y * m.d + m.f; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  const f = Math.max(px * Z * .8, 17 * dpr); ctx.font = `700 ${f}px "Jersey 20",monospace`; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = f * .26; ctx.strokeStyle = '#3a2412'; ctx.strokeText(t, x, y); ctx.fillStyle = col; ctx.fillText(t, x, y); ctx.restore();
}
function sayBox(t, X, Y) {
  const m = ctx.getTransform(), x = X * m.a + m.e, y = Y * m.d + m.f, f = 14 * dpr, p = Math.round(2 * dpr); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = `700 ${f}px Nunito,sans-serif`; const w = Math.round(ctx.measureText(t).width + f * 1.3), h = Math.round(f * 1.9), l = Math.round(x - w / 2), u = Math.round(y - h);
  ctx.fillStyle = '#4a2c1a'; ctx.fillRect(l, u - p, w, h + 2 * p); ctx.fillRect(l - p, u, w + 2 * p, h); ctx.fillRect(Math.round(x) - 3 * p, u + h, 6 * p, 3 * p);
  ctx.fillStyle = '#fff'; ctx.fillRect(l, u, w, h); ctx.fillRect(Math.round(x) - 2 * p, u + h, 4 * p, 2 * p);
  ctx.fillStyle = '#3a2412'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, x, u + h / 2 + p / 2); ctx.restore();
}
const mark = (c, i, j) => { const [X, Y] = iso(i, j); ctx.drawImage(c, X - 32, Y); };
function drawTool() {
  if (sel) for (let i = 0; i < sel.w; i++) for (let j = 0; j < sel.w; j++) mark(TINY.good, sel.x + i, sel.y + j);
  if (!tool) return; const who = tool.t === 'animal' ? tool.k : tool.t === 'move' ? tool.a.k : 0;
  if (tool.k === 'kos') for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (S.path[at(i, j)] && binNear(i + .5, j + .5)) mark(TINY.good, i, j);   // kam už koše dosáhnou
  if (who) { ctx.globalAlpha = calm ? .8 : .65 + Math.sin(T * 5) * .25; for (const e of S.encl) if (e.b === ANIMALS[who].biome && !(tool.a && tool.a.e === e.id)) for (const [i, j] of tilesOf(e)) mark(TINY.good, i, j); ctx.globalAlpha = 1; }
  if (tool.t === 'path' || tool.t === 'encl' || tool.t === 'obj' || tool.t === 'moveobj') for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (freeTile(i, j)) mark(TINY.grid, i, j);
  if (drag && tool.t === 'encl') { const r = rectOf(drag), bad = rectErr(r, tool.k) || r.w * r.h * BIOMES[tool.k].cost > S.coins; for (let i = 0; i < r.w; i++) for (let j = 0; j < r.h; j++) if (inMap(r.x + i, r.y + j)) mark(bad ? TINY.bad : TINY.ok, r.x + i, r.y + j); }
  else if (drag && tool.t === 'path') for (const [i, j] of drag.tiles) mark(freeTile(i, j) ? TINY.ok : TINY.bad, i, j);
  else if (hover && inMap(Math.floor(hover[0]), Math.floor(hover[1]))) {
    const i = Math.floor(hover[0]), j = Math.floor(hover[1]);
    if (tool.t === 'path' || tool.t === 'encl') mark(freeTile(i, j) ? TINY.ok : TINY.bad, i, j);
    if (tool.t === 'del') mark(TINY.bad, i, j);
    if (tool.t === 'obj' || tool.t === 'moveobj') { const k = tool.o?.k || tool.k, w = SHOPS[k]?.w || BIG[k] || 1, [x, y] = objAt(hover[0], hover[1], w), er = objErr(k, x, y, tool.o); for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) if (inMap(x + a, y + b)) mark(er ? TINY.bad : TINY.ok, x + a, y + b); }
  }
}
function drawGhost() {
  if (drag && tool?.t === 'encl') { const r = rectOf(drag), c = r.w * r.h * BIOMES[tool.k].cost, [X, Y] = iso(r.x + r.w / 2, r.y + r.h / 2); label(`${r.w} × ${r.h}`, X, Y - 3, '#fff', 15); label(coinsTxt(c), X, Y + 13, c > S.coins ? '#ff9a8a' : '#ffe14a', 13); }
  if (!hover || !tool || drag) return; ctx.globalAlpha = .75; const [X, Y] = iso(...hover);
  if (tool.t === 'animal' || tool.t === 'move') blit(ctx, (tool.a ? tool.a.k + (tool.a.baby ? 'b' : '') : tool.k) + '0', X, Y + 7);
  if (tool.t === 'obj' || tool.t === 'moveobj') { const k = tool.o?.k || tool.k, w = SHOPS[k]?.w || BIG[k] || 1, [x, y] = objAt(hover[0], hover[1], w), [A, B] = iso(x + w / 2, y + w / 2), [n, f] = lookOf(k, tool.rot ?? autoRot(k, x, y, w)); blit(ctx, n, A, B + (DY[k] ?? (w === 2 ? 27 : 8)), f); }
  ctx.globalAlpha = 1;
}

/* ================= ovládání ================= */
const ptr = new Map(); let pan = null, pinch = null, keys = {};
const overSprite = (nm, X, Y, px, py, pad = 3) => { const s = ATLAS[nm]; return s && px > X - s[4] - pad && px < X + s[2] - s[4] + pad && py > Y - s[3] - pad && py < Y + pad; };
function hitAnimal(px, py) { let r = null; for (const a of S.animals) { const [X, Y] = iso(a.x, a.y); if (overSprite(a.k + (a.baby ? 'b0' : '0'), X, Y + 7, px, py) && (!r || a.x + a.y > r.x + r.y)) r = a; } return r; }
function hitObj(px, py) { let r = null; for (const o of S.objs) { const [X, Y] = iso(o.x + o.w / 2, o.y + o.w / 2); if (overSprite(o.k, X, Y + (DY[o.k] ?? (o.w === 2 ? 27 : 8)), px, py, 0) && (!r || o.x + o.y > r.x + r.y)) r = o; } return r; }
const near = (X, Y, px, py, r) => Math.hypot(X - px, Y - py) < Math.max(r, 20 * dpr / Z);
function sweep(px, py) { let n = 0; for (const p of pickups) { const [X, Y] = iso(p.x, p.y); if (!p.done && near(X, Y - 6, px, py, 13)) { take(p); n++; } } return n; }
function tapWorld(px, py) {
  const was = sel; select(null);
  if (sweep(px, py)) return;
  const hitA = (a, y = 10) => { const [X, Y] = iso(a.x, a.y); return near(X, Y - topOf(a) - y, px, py, 16) || overSprite(a.k + (a.baby ? 'b0' : '0'), X, Y + 7, px, py, 8); };
  for (const a of S.animals) if (a.out && hitA(a)) return catchIt(a);
  for (const v of S.visitors) if (v.quiz) { const [X, Y] = iso(v.x, v.y); if (near(X, Y - 55, px, py, 16) || overSprite(`v${v.who}_0`, X, Y, px, py)) return quiz(v); }
  for (const a of S.animals) if (a.sick) { const [X, Y] = iso(a.x, a.y); if (near(X, Y - topOf(a) - 10, px, py, 16)) return heal(a); }
  for (const a of S.animals) if (a.hu >= .7 && !a.sick && hitA(a)) return feed(a);
  if (pickLitter(px, py)) return quest();
  for (const p of S.poops) { const [X, Y] = iso(p.x, p.y); if (near(X, Y - 4, px, py, 12)) { S.poops = S.poops.filter(q => q !== p); S.stats.poop++; earn(2, 'odmeny'); floatTxt(X, Y - 10, '+2', '#ffe14a'); puff(p.x, p.y, 7); sfx('sweep'); hud(); quest(); return; } }
  const a = hitAnimal(px, py); if (a) { a.joy = 1.5; sfx('animal', a.k); return animalCard(a); }
  for (const v of S.visitors) { const [X, Y] = iso(v.x + v.ox, v.y + v.oy); if (overSprite(`v${v.who}_0`, X, Y + 4, px, py)) { speak(v, pick(S.animals.length ? SAY.hi : SAY.empty)); sfx('tap'); return; } }
  const [gx, gy] = unIso(px, py), i = Math.floor(gx), j = Math.floor(gy); if (inMap(i, j) && !mine(i, j)) return askLand(parcel(i, j));
  const o = hitObj(px, py) || (inMap(i, j) && occ[at(i, j)]); if (o) { if (o !== was) { sfx('tap'); select(o); } return; }
  if (inMap(i, j) && eMap[at(i, j)] && !was) { sfx('tap'); enclCard(eMap[at(i, j)]); }
}
function feed(a) { a.hu = 0; a.joy = 2; S.stats.fed++; hearts(a.x, a.y, 4); S.hearts++; sfx('eat'); hud(); quest(); }
function act(px, py) {
  const [gx, gy] = unIso(px, py), i = Math.floor(gx), j = Math.floor(gy);
  if (!tool) return tapWorld(px, py);
  if (tool.t === 'animal') return addAnimal(tool.k, inMap(i, j) ? eMap[at(i, j)] : null, gx, gy);
  if (inMap(i, j) && !mine(i, j)) return askLand(parcel(i, j));
  if (tool.t === 'obj') return addObj(tool.k, gx, gy);
  if (tool.t === 'moveobj') return moveObj(tool.o, gx, gy);
  if (tool.t === 'move') return moveAnimalTo(tool.a, inMap(i, j) ? eMap[at(i, j)] : null, gx, gy);
  if (tool.t === 'del') return demolish(px, py, gx, gy);
}
function line(a, b) { const r = [], n = Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])); let [x, y] = a; r.push([x, y]); while (x !== b[0]) { x += Math.sign(b[0] - x); r.push([x, y]); } while (y !== b[1]) { y += Math.sign(b[1] - y); r.push([x, y]); } return n ? r : r; }
cv.addEventListener('pointerdown', e => {
  if (!playing) return; cv.setPointerCapture(e.pointerId); cv.focus({ preventScroll: true });
  ptr.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; drag = null; pan = null; return; }
  const [px, py] = toWorld(e.offsetX, e.offsetY), g = unIso(px, py).map(Math.floor);
  if (e.button || keys[' '] || !tool || (tool.t !== 'path' && tool.t !== 'encl')) pan = { x: e.offsetX, y: e.offsetY, cx: cam.x, cy: cam.y, moved: 0, btn: e.button };
  else if (tool.t === 'path') drag = { a: g, b: g, tiles: [g] };
  else if (tool.t === 'encl') drag = { a: g.map(v => clamp(v, 0, N - 1)), b: g.map(v => clamp(v, 0, N - 1)) };
});
cv.addEventListener('pointermove', e => {
  if (!playing) return; const [px, py] = toWorld(e.offsetX, e.offsetY);
  if (e.pointerType === 'mouse') hover = unIso(px, py);
  if (ptr.has(e.pointerId)) ptr.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (pinch && ptr.size === 2) {
    const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    cam.x -= (m[0] - pinch.m[0]) * dpr / Z; cam.y -= (m[1] - pinch.m[1]) * dpr / Z; pinch.m = m; clampCam();
    if (d / pinch.d > 1.28) { zoom(1, m); pinch.d = d; } else if (d / pinch.d < .78) { zoom(-1, m); pinch.d = d; }
    return;
  }
  if (!tool && (e.pointerType === 'mouse' || pan)) { sweep(px, py); if (S.litter.length) pickLitter(px, py); }
  if (pan) {
    const dx = e.offsetX - pan.x, dy = e.offsetY - pan.y; if (Math.hypot(dx, dy) > 8) pan.moved = 1;
    if (pan.moved) { cam.x = pan.cx - dx * dpr / Z; cam.y = pan.cy - dy * dpr / Z; clampCam(); }
  } else if (drag) {
    const g = unIso(px, py).map(Math.floor);
    if (tool.t === 'encl') drag.b = g.map(v => clamp(v, 0, N - 1));
    else { const l = drag.tiles[drag.tiles.length - 1]; for (const p of line(l, g)) if (inMap(...p) && !drag.tiles.some(q => q[0] === p[0] && q[1] === p[1])) drag.tiles.push(p); }
  }
});
function up(e) {
  if (!ptr.delete(e.pointerId)) return;
  if (pinch) { if (!ptr.size) pinch = null; return; }
  const [px, py] = toWorld(e.offsetX, e.offsetY);
  if (pan) { const p = pan; pan = null; if (!p.moved && !p.btn && e.type === 'pointerup') act(px, py); }
  else if (drag) { const d = drag, t = tool; drag = null; if (e.type !== 'pointerup' || !t) return; if (t.t === 'path') layPath(d.tiles); else buildEncl(rectOf(d), t.k); }
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('pointerleave', () => { hover = null; });
cv.addEventListener('contextmenu', e => e.preventDefault());
let wheel = 0;
cv.addEventListener('wheel', e => { e.preventDefault(); if (!playing) return; wheel += e.deltaY; if (Math.abs(wheel) > 45) { zoom(wheel < 0 ? 1 : -1, [e.offsetX, e.offsetY]); wheel = 0; } }, { passive: false });
function zoom(d, p) {
  const nz = clamp(Z + d, Math.max(1, Math.round(.7 * dpr)), Math.round(4 * dpr)); if (nz === Z) return;
  p = p || [W / dpr / 2, H / dpr / 2]; const [x, y] = toWorld(...p); Z = nz; const [a, b] = toWorld(...p); cam.x += x - a; cam.y += y - b; clampCam();
}
const focusOn = (x, y) => { [cam.x, cam.y] = iso(x, y); clampCam(); };
addEventListener('keydown', e => {
  if (e.target.matches?.('input')) return; keys[e.key.toLowerCase()] = 1; if (!playing || !$('#card').hidden) { if (e.key === 'Escape' && playing && $('#card').dataset.x) closeCard(); return; }
  if (e.key.startsWith('Arrow') || e.key === ' ' && e.target === cv) e.preventDefault();
  if (e.key === 'Escape') { setTool(null); openTab(null); }
  if (e.key === '+' || e.key === '=') zoom(1); if (e.key === '-') zoom(-1);
  if (e.key.toLowerCase() === 'z') doUndo();
  if (e.key.toLowerCase() === 'r') { if (tool?.t === 'obj' && hover) { const w = SHOPS[tool.k]?.w || 1; tool.rot = ((tool.rot ?? autoRot(tool.k, ...objAt(...hover, w), w)) + 1) % turns(tool.k); } else if (sel) turn(sel); }
  if (/^[1-6]$/.test(e.key)) openTab(TABS[e.key - 1][0]);
});
addEventListener('keyup', e => { delete keys[e.key.toLowerCase()]; }); addEventListener('blur', () => { keys = {}; });

/* ================= panely ================= */
const TABS = [['cesta', 'Cesta', 'i_path'], ['vybeh', 'Výběh', 'i_fence'], ['zvirata', 'Zvířata', 'i_paw'], ['obchody', 'Stánky', 'i_shop'], ['ozdoby', 'Ozdoby', 'i_tree'], ['bourat', 'Zbourat', 'i_dozer']];
const BICON = {};
function biomeIcon(b) {
  if (BICON[b]) return BICON[b]; const sp = pathAt, se = enclAt, c = mk(64, 32), g = c.getContext('2d'), im = g.createImageData(64, 32);
  pathAt = () => 0; const e = { icon: 1, b }, sl = landAt; landAt = () => true; enclAt = () => e;
  for (let y = 0; y < 32; y++) { const half = y < 16 ? (y + 1) * 2 : (32 - y) * 2; for (let x = 32 - half; x < 32 + half; x++) im.data.set([...shade(x - 32, y), 255], (y * 64 + x) * 4); }
  g.putImageData(im, 0, 0); pathAt = sp; enclAt = se; landAt = sl;
  return BICON[b] = `<img class="ti" src="${c.toDataURL()}" width="64" height="32" alt="">`;
}
function openTab(t) {
  tab = t === tab ? null : t; const tr = $('#tray');
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === tab));
  tr.hidden = true; tr.innerHTML = ''; if (!tab) return setTool(null);
  if (tab === 'cesta') { setTool({ t: 'path' }); return tip('Táhni po trávě a polož cestu. Jedna dlaždice stojí 2 mince.'); }
  if (tab === 'bourat') { setTool({ t: 'del' }); return tip('Klepni na to, co chceš zbourat. Mince dostaneš zpátky.'); }
  setTool(null);
  const it = (k, name, price, lvl, ic, sub) => `<button data-k="${k}" ${lvl > S.level ? `class="lock" aria-label="${name}, od úrovně ${lvl}"` : ''}><span class="pic">${ic}</span><b>${name}</b><small>${lvl > S.level ? `Úroveň ${lvl}` : `${icon('i_coin_s', 14)}${price}${sub || ''}`}</small></button>`;
  const by = o => Object.entries(o).sort((a, b) => a[1].level - b[1].level);
  tr.innerHTML = tab === 'vybeh' ? by(BIOMES).map(([k, b]) => it(k, b.name, b.cost, b.level, biomeIcon(k), ' za políčko')).join('')
    : tab === 'zvirata' ? by(ANIMALS).map(([k, a]) => it(k, a.name, a.price, a.level, icon(k + '0', 66, 1.5), `<em>${biomeIcon(a.biome)}</em>`)).join('')
    : (tab === 'obchody' ? it('slavnost', 'Slavnost', partyPrice(), 3, icon('i_rocket', 66, 1.5)) : '') + by(tab === 'obchody' ? SHOPS : DECOR).map(([k, a]) => it(k, a.name, a.price, a.level, icon(k, 66, 1.5))).join('');
  tr.className = tab === 'vybeh' ? 'wide' : ''; tr.hidden = false; tr.scrollLeft = 0;
}
$('#tray').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k;
  const d = k === 'slavnost' ? { name: 'Slavnost', level: 3 } : BIOMES[k] || ANIMALS[k] || SHOPS[k] || DECOR[k];
  if (d.level > S.level) { toast(`${d.name} se odemkne na úrovni ${d.level}. Sbírej srdíčka!`); sfx('no'); return; }
  if (k === 'slavnost') { party(); return; }
  const t = tab === 'vybeh' ? 'encl' : tab === 'zvirata' ? 'animal' : 'obj'; sfx('tap');
  if (tool?.k === k) return setTool(null); setTool({ t, k });
  if (t === 'encl') tip('Táhni po trávě. Vedle stejného výběhu ho můžeš zvětšit.');
  if (t === 'animal') tip(S.encl.some(x => x.b === d.biome) ? `Klepni do svítícího výběhu a pusť tam ${d.acc}.` : `Nejdřív postav výběh: ${BIOMES[d.biome].name}.`);
  if (t === 'obj') tip(d.info ? d.info + ' Klepni na trávu.' : k === 'kos' ? 'Klepni vedle cesty. Svítí cesta, kam už koše dosáhnou.' : SHOPS[k] || k === 'lavicka' ? 'Klepni na trávu vedle cesty.' : d.inside ? 'Klepni na trávu nebo do výběhu.' : 'Klepni na trávu.');
};
function setTool(t) { tool = t; drag = null; select(null); cv.style.cursor = t ? 'crosshair' : 'grab'; document.querySelectorAll('#tray button').forEach(b => b.setAttribute('aria-pressed', !!t && b.dataset.k === t.k)); if (!t) $('#tip').hidden = true; }
function tip(s) { $('#tip').textContent = s; $('#tip').hidden = false; }
let toastT; function toast(s) { const t = $('#toast'); t.textContent = s; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3600); }
function hud() {
  $('#coins').textContent = S.coins; $('#people').textContent = S.visitors.length; $('#lvl').textContent = S.level;
  const a = LEVELS[S.level - 1] ?? LEVELS.at(-1) + (S.level - LEVELS.length) * 1000, b = LEVELS[S.level] ?? a + 1000;
  $('#lv .pb i').style.width = clamp((S.hearts - a) / (b - a) * 100, 0, 100) + '%'; $('#lv').title = `Do další úrovně chybí ${Math.max(0, b - S.hearts)} srdíček`;
  alerts();
  $('#need').textContent = `${Math.max(0, S.hearts - a)}/${b - a}`;
}
let qKey = '';
function quest(force) {
  const q = curQ(), el = $('#quest'); if (!q) { if (qKey !== 'end') { qKey = 'end'; el.classList.remove('done'); document.querySelectorAll('#tabs .hint').forEach(b => b.classList.remove('hint')); el.innerHTML = `<span class="ema">${icon('ema1', 76, 1)}</span><div><b>Máš zoo jako z pohádky!</b><p>Splněno všech ${QUESTS.length} úkolů. Stav, jak se ti líbí.</p></div>`; } return; }
  const n = Math.min(q.n, q.get(S)), k = `${q.id}:${n}`; if (k === qKey && !force) return; const done = n >= q.n; qKey = k;
  el.innerHTML = `<span class="ema">${icon(done ? 'ema1' : 'ema0', 76, 1)}</span><div><p>${q.t}</p><b>${q.s}</b>${done ? `<button class="b go" id="claim">Hotovo! ${icon('i_coin_s', 18)} ${q.coins}</button>` : `<div class="pb"><i style="width:${n / q.n * 100}%"></i><span>${n} / ${q.n}</span></div>`}</div>`;
  el.classList.toggle('done', done); if (done && !force) sfx('quest');
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('hint', !done && b.dataset.t === q.tab));
  if (done) $('#claim').onclick = () => { earn(q.coins, 'odmeny'); S.done.push(q.id); for (let i = 0; i < 12; i++) fx.push({ t: -i * .05, l: 1.2, X: cam.x + rnd(-90, 90), Y: cam.y - 20, vx: rnd(-30, 30), vy: rnd(-60, -20), i: 'i_coin_s' }); sfx('level'); if (curQ()?.id === 'kviz') quizT = 3; if (curQ()?.id === 'lek') illT = 6; hud(); quest(true); save(); };
}
/* ---------- karty ---------- */
let after = null;
function card(html, cls = '', closable = false) {
  const c = $('#card'); c.className = cls; c.dataset.x = closable ? '1' : ''; c.innerHTML = `<div class="box" role="dialog" aria-modal="true">${closable ? '<button class="x" aria-label="Zavřít">×</button>' : ''}${html}</div>`; c.hidden = false;
  if (closable) { c.querySelector('.x').onclick = closeCard; c.onclick = e => { if (e.target === c) closeCard(); }; } else c.onclick = null;
  (c.querySelector('.go') || c.querySelector('button'))?.focus({ preventScroll: true });
}
function closeCard() { $('#card').hidden = true; $('#card').innerHTML = ''; if (after) { const f = after; after = null; f(); } if (S) { quest(true); save(); } }
function ask(h, p, yes, f, no = 'Nechat', g = null, cls = 'red') { card(`<h2>${h}</h2><p>${p}</p><div class="row"><button class="b" id="no">${no}</button><button class="b ${cls}" id="yes">${yes}</button></div>`, '', true); $('#no').onclick = () => { closeCard(); g?.(); }; $('#yes').onclick = () => { closeCard(); f(); }; }
function animalCard(a) {
  const A = ANIMALS[a.k];
  const body = () => `<div class="who"><div class="pop b-${A.biome}">${icon(a.k + (a.baby ? 'b' : '') + (a.h > 3 ? 3 : 0), 130, 3)}</div><div><h2>${A.name}${a.baby ? ' (mládě)' : ''}</h2>
    <label class="namer">Jméno <input id="nm" maxlength="14" value="${esc(a.name)}"></label><div class="hh" aria-label="Spokojenost ${a.h} z 5">${NEEDS.map((_, i) => `<span class="${i < a.h ? '' : 'off'}">${icon('i_heart_s', 26, 2)}</span>`).join('')}</div></div></div>
    <ul class="needs">${a.sick ? '<li>Je nemocné a může nakazit ostatní. Dej mu lék!</li>' : ''}${NEEDS.map(d => { const ok = d[3](a); return `<li class="${ok ? 'ok' : ''}">${ok ? d[1] : d[2]}</li>`; }).join('')}</ul>
    <p class="fact"><b>Věděl jsi?</b> ${pick(A.facts)} <span>Jí: ${A.food}.</span></p><div class="row">${a.sick ? `<button class="b go" id="heal">${icon('i_pill', 26, 1)}Lék ${hasVet() ? 'zdarma' : 'za ' + PILL}</button>` : ''}<button class="b ${a.sick ? '' : 'go'}" id="feed">${icon('i_food_s', 22, 2)}Nakrmit</button><button class="b" id="mov">${icon('i_move', 24, 1)}Přestěhovat</button></div>`;
  a.h = mood(a); card(body(), 'animal', true);
  const name = () => { const n = $('#nm')?.value.trim(); if (n) a.name = n; }; $('#nm').oninput = name;
  if (a.sick) $('#heal').onclick = () => { closeCard(); heal(a); };
  $('#mov').onclick = () => {
    closeCard(); openTab(null); const to = S.encl.filter(e => e.id !== a.e && !animalErr(a.k, e));
    if (!to.length) { toast(`Není kam. Postav další výběh: ${BIOMES[A.biome].name}.`); sfx('no'); return; }
    setTool({ t: 'move', a }); tip(`Klepni do svítícího výběhu. Tam se ${a.name} přestěhuje.`);
  };
  $('#feed').onclick = () => { closeCard(); if (a.hu < .15) { a.joy = 1.5; toast(`${a.name} už má plné bříško.`); } else feed(a); };
}
function enclCard(e) {
  const inn = S.animals.filter(a => a.e === e.id), n = area(e), used = load(e), join = canJoin(e, besides(tilesOf(e), e.b, e));
  card(`<div class="who"><div class="pop b-${e.b}">${biomeIcon(e.b)}</div><div><h2>${BIOMES[e.b].name}</h2><p>${n} ${plural(n, 'políčko', 'políčka', 'políček')}</p></div></div>
    <div class="bars"><div class="bar ${used > n ? 'red' : ''}"><span>Obsazeno</span><i><u style="width:${Math.min(100, used / n * 100)}%"></u></i><b>${Math.round(used)} / ${n}</b></div></div>
    <div class="herd">${inn.map(a => `<button data-id="${a.id}" aria-label="${esc(a.name)}">${icon(a.k + (a.baby ? 'b' : '') + (a.h > 3 ? 3 : 0), 54, 1)}<b>${esc(a.name)}</b></button>`).join('') || '<p>Zatím tu nikdo nebydlí.</p>'}</div>
    <div class="row"><button class="b go" id="grow">${icon('i_grow', 26, 1)}Zvětšit</button>${join.length ? '<button class="b" id="join">Spojit s vedlejším</button>' : ''}</div>`, '', true);
  $('#grow').onclick = () => { closeCard(); tab = null; openTab('vybeh'); setTool({ t: 'encl', k: e.b }); tip('Táhni po trávě hned vedle plotu. Stačí i úzký pruh.'); };
  if (join.length) $('#join').onclick = () => { closeCard(); pushUndo(0); fuse(e, join); toast('Hotovo, je z toho jeden velký výběh!'); sfx('build'); quest(); };
  document.querySelector('.herd').onclick = ev => { const b = ev.target.closest('button'); if (b) animalCard(S.animals.find(a => a.id === +b.dataset.id)); };
}
function quiz(v) {
  const left = QUIZ.filter((_, i) => !(S.asked || []).includes(i)), q = pick(left.length ? left : QUIZ), i = QUIZ.indexOf(q); S.asked = left.length ? [...(S.asked || []), i] : [i];
  const op = [2, 3, 4].map(k => q[k]).sort(() => Math.random() - .5); v.pause = 1; v.act = null;
  card(`<div class="qz"><span>${icon(`v${v.who}_0`, 100, 2)}</span><span>${icon(q[0] ? q[0] + '0' : 'i_quiz', 100, 2)}</span></div><h2>${q[1]}</h2><div class="opts">${op.map(o => `<button class="b">${o}</button>`).join('')}</div><p id="res" role="status"></p>`, 'quiz', true);
  sfx('quest');
  $('.opts').onclick = e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return; const ok = b.textContent === q[2]; v.quiz = 0;
    document.querySelectorAll('.opts button').forEach(x => { x.disabled = true; if (x.textContent === q[2]) x.classList.add('right'); }); if (!ok) b.classList.add('wrong');
    if (ok) { S.stats.quiz++; earn(15, 'odmeny'); S.hearts += 2; sfx('level'); } else { earn(3, 'odmeny'); sfx('no'); }
    $('#res').innerHTML = `${ok ? 'Správně! Dostáváš 15 mincí a 2 srdíčka.' : `Skoro! Správně je: <b>${q[2]}</b>. Za snahu máš 3 mince.`} <button class="b go" id="ok">Dál</button>`; $('#ok').onclick = closeCard; $('#ok').focus(); hud();
  };
}
function levelUp() {
  S.level++; earn(50, 'odmeny'); const all = [...Object.entries(BIOMES).map(([k, d]) => [k, d, biomeIcon(k)]), ...[ANIMALS, SHOPS, DECOR].flatMap((o, n) => Object.entries(o).map(([k, d]) => [k, d, icon(n ? k : k + '3', 76, 1.5)]))].filter(x => x[1].level === S.level);
  sfx('level'); hud();
  card(`<div class="pop">${icon('i_star', 96, 3)}<strong>${S.level}</strong></div><h2>Úroveň ${S.level}!</h2><p>Dostáváš 50 mincí.${all.length ? ' A máš nové věci:' : ' Tvoje zoo je čím dál slavnější!'}</p><div class="news">${all.map(x => `<div>${x[2]}<b>${x[1].name}</b></div>`).join('')}</div><button class="b go" id="ok">Super!</button>`, 'happy');
  $('#ok').onclick = () => { closeCard(); if (tab) { const t = tab; tab = null; openTab(t); } };
}
function book(k) {
  if (!k) {
    const n = Object.keys(ANIMALS).filter(a => S.album[a]).length;
    card(`<h2>Kniha zvířat</h2><p>Máš ${n} z 12 druhů.</p><div class="album">${Object.entries(ANIMALS).map(([a, d]) => `<button data-a="${a}" class="${S.album[a] ? '' : 'dark'} b-${d.biome}">${icon(a + '0', 72, 1.5)}<b>${S.album[a] ? d.name : '???'}</b></button>`).join('')}</div>`, 'wide', true);
    document.querySelector('.album').onclick = e => { const b = e.target.closest('button'); if (b) { sfx('tap'); S.album[b.dataset.a] ? book(b.dataset.a) : toast(`Tohle zvíře ještě nemáš. Žije tady: ${BIOMES[ANIMALS[b.dataset.a].biome].name}.`); } };
    return;
  }
  const A = ANIMALS[k], n = S.animals.filter(a => a.k === k).length;
  card(`<div class="pop b-${A.biome}">${icon(k + '3', 150, 3)}</div><h2>${A.name}</h2><ul class="needs">${A.facts.map(f => `<li class="ok">${f}</li>`).join('')}<li class="ok">Jí: ${A.food}.</li><li class="ok">V tvé zoo: ${n}. Jeden potřebuje ${A.tiles} ${plural(A.tiles, 'políčko', 'políčka', 'políček')}.</li></ul><button class="b go" id="ok">Zpátky do knihy</button>`, '', true); $('#ok').onclick = () => book();
}

/* ================= zvuk ================= */
let ac = null, mute = false, music = null;
try { mute = localStorage.getItem('zoo-mute') === '1'; } catch {}
function audio() { if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); tune(); } if (ac.state === 'suspended') ac.resume().catch(() => {}); }
function beep(f, t, d, type = 'square', v = .05, to) { if (!ac || mute) return; const o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, s); if (to) o.frequency.exponentialRampToValueAtTime(to, s + d); g.gain.setValueAtTime(v, s); g.gain.exponentialRampToValueAtTime(.0008, s + d); o.connect(g).connect(ac.destination); o.start(s); o.stop(s + d + .02); }
const VOICE = { zebra: [520, 760], opice: [900, 1300], lev: [170, 70], tucnak: [420, 300], plamenak: [600, 480], panda: [330, 420], zirafa: [240, 280], tygr: [210, 80], hroch: [130, 90], slon: [380, 820], krokodyl: [110, 60], medved: [180, 95] };
function sfx(n, k) {
  if (n === 'alarm') return [0, .18, .36, .54].forEach((t, i) => beep(i & 1 ? 660 : 880, t, .16, 'square', .05));
  if (n === 'coin') { beep(988, 0, .07); beep(1319, .06, .16); } else if (n === 'tap') beep(620, 0, .05, 'triangle', .08);
  else if (n === 'path') { beep(260, 0, .06, 'triangle', .12); beep(330, .05, .06, 'triangle', .12); } else if (n === 'build') [196, 262, 330, 392].forEach((f, i) => beep(f, i * .06, .1, 'triangle', .12));
  else if (n === 'no') { beep(220, 0, .1, 'square', .04); beep(175, .1, .16, 'square', .04); } else if (n === 'undo') beep(500, 0, .18, 'triangle', .1, 200);
  else if (n === 'eat') [0, .1, .2].forEach(t => beep(300, t, .07, 'square', .05, 180)); else if (n === 'sweep') [0, .09, .18].forEach(t => beep(1400, t, .07, 'triangle', .06, 700));
  else if (n === 'quest') [659, 784, 1047].forEach((f, i) => beep(f, i * .09, .16, 'triangle', .09)); else if (n === 'level') [523, 659, 784, 1047, 784, 1047].forEach((f, i) => beep(f, i * .1, .18, 'square', .045));
  else if (n === 'animal') { const [a, b] = VOICE[k]; beep(a, 0, .22, a < 250 ? 'sawtooth' : 'square', .06, b); beep(b, .22, .16, a < 250 ? 'sawtooth' : 'square', .05, a); }
}
function tune() { // tichá melodie, pořád trochu jiná
  const sc = [262, 294, 330, 392, 440, 523, 587, 659], ch = [[0, 2, 3], [4, 0, 2], [1, 3, 5], [3, 1, 6]]; let i = 0, m = 4;
  music = setInterval(() => { if (mute || document.hidden || !playing) return; const c = ch[(i >> 3) & 3], b = i & 7; if (!(b & 3)) beep(sc[c[0]] / 2, 0, .5, 'triangle', .035); if (b & 1 ? Math.random() < .35 : Math.random() < .75) { m = clamp(m + pick([-1, 1, 0, 2, -2]), 0, 7); beep(sc[b === 0 ? c[1] : m], 0, .28, 'triangle', .022); } i++; }, 260);
}
addEventListener('pointerdown', audio, { capture: true });
function setMute(v) { mute = v; $('#snd').setAttribute('aria-pressed', !v); $('#snd').setAttribute('aria-label', v ? 'Zapnout zvuk' : 'Vypnout zvuk'); try { localStorage.setItem('zoo-mute', v ? '1' : '0'); } catch {} }

/* ================= ukládání ================= */
const KEY = i => 'pixel-zoo-v1-' + i, slots = [null, null, null]; let cloud = null, cloudT = 0, busy = {}, hold = {};   // hold = na téhle pozici je v účtu jiná, starší hra; nepřepisovat
const pack = () => { const { visitors, ...s } = S; return { ...s, v: 2, objs: s.objs.map(({ pop, busy, e, ...o }) => o), at: Date.now() }; };
function save() { if (!S || !playing) return; const d = pack(); S.at = d.at; slots[slot] = d; try { localStorage.setItem(KEY(slot), JSON.stringify(d)); } catch {} if (Date.now() - cloudT > 25000) push(); }
async function push() { const i = slot, d = slots[i]; if (!cloud || !d || busy[i] || hold[i]) return; cloudT = Date.now(); busy[i] = 1; try { await cloud.doc(i).set({ json: JSON.stringify({ ...d, linked: 1 }), at: d.at }); if (S && slot === i) S.linked = 1; } catch {} busy[i] = 0; }
function readLocal() { for (let i = 0; i < 3; i++) try { const s = JSON.parse(localStorage.getItem(KEY(i))); if (s?.v) slots[i] = s; } catch {} }
async function linkCloud() {
  if (!self.claude?.use) return;
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); if (!db || !user) return; const id = await user.id(); if (!id) return;
    const c = { doc: i => db.doc(`data/users/${id}/zoo${i}`) };
    await Promise.all([0, 1, 2].map(async i => { const s = await c.doc(i).get(); if (!s.exists) return; const d = s.data(); if (playing && slot === i) { if (!slots[i]?.linked) hold[i] = 1; return; } if ((d.at || 0) > (slots[i]?.at || 0)) { const z = JSON.parse(d.json); if (z?.v) slots[i] = z; } }));
    cloud = c; if (!playing && ($('#card').hidden || slots[slot])) title();
  } catch {}
}
setInterval(save, 8000); document.addEventListener('visibilitychange', () => { if (document.hidden && playing) { cloudT = 0; save(); } });

/* ================= titulní obrazovka ================= */
const DEF = ['Moje zoo', 'Super zoo', 'Tajná zoo'];
function title() {
  playing = false; S = null; document.body.classList.remove('play'); $('#card').hidden = true;
  $('#slots').innerHTML = slots.map((s, i) => `<button class="slot" data-i="${i}">${s ? `<span>${icon((s.animals[0]?.k || 'lev') + '3', 60, 1)}</span><b>${esc(s.name)}</b><small>Úroveň ${s.level}, ${s.animals.length} ${plural(s.animals.length, 'zvíře', 'zvířata', 'zvířat')}</small>` : `<span class="plus">+</span><b>Nová zoo</b><small>Začít od začátku</small>`}</button>`).join('');
}
$('#slots').onclick = e => {
  const b = e.target.closest('.slot'); if (!b) return; slot = +b.dataset.i; sfx('tap');
  if (slots[slot]) return start(JSON.parse(JSON.stringify(slots[slot])));
  card(`<div class="pop">${icon('ema1', 150, 2)}</div><h2>Jak se bude jmenovat tvoje zoo?</h2><div class="namer"><input id="nm" maxlength="18" value="${DEF[slot]}" aria-label="Název zoo"></div><button class="b go" id="ok">Otevřít zoo</button>`, 'happy', true);
  const go = () => start(newGame($('#nm').value.trim() || DEF[slot])); $('#ok').onclick = go; $('#nm').onkeydown = e => { if (e.key === 'Enter') go(); }; $('#nm').select();
};
function menu() {
  card(`<h2>${esc(S.name)}</h2><p>Hra se ukládá sama.</p><div class="col"><button class="b go" id="ok">Hrát dál</button><button class="b" id="home">Jiná zoo</button><button class="b red" id="wipe">Smazat tuhle zoo</button></div>
  <p class="help"><b>Myš:</b> táhni a posouváš mapu, kolečkem přibližuješ. <b>Prsty:</b> dvěma prsty posouváš i přibližuješ. <b>Mince</b> sebereš klepnutím nebo přejetím.</p>`, '', true);
  $('#ok').onclick = closeCard; $('#home').onclick = () => { cloudT = 0; save(); title(); };
  $('#wipe').onclick = () => ask('Opravdu smazat?', `Zoo „${esc(S.name)}“ zmizí a nepůjde vrátit.`, 'Smazat', () => { const i = slot; playing = false; slots[i] = null; try { localStorage.removeItem(KEY(i)); } catch {} cloud?.doc(i).delete().catch(() => {}); title(); });
}
$('#tabs').innerHTML = TABS.map(([k, n]) => `<button data-t="${k}" aria-pressed="false"><span></span>${n}</button>`).join('');
$('#tabs').onclick = e => { const b = e.target.closest('button'); if (b) { sfx('tap'); openTab(b.dataset.t); } };
$('#undo').onclick = doUndo; $('#purse').onclick = () => { sfx('tap'); purse(); };
$('#alerts').onclick = e => { const b = e.target.closest('button'); if (!b) return; const p = alerts.go[+b.dataset.i]?.(); if (p) { sfx('tap'); openTab(null); focusOn(p.x, p.y); } };
$('#ctx').onclick = e => { const b = e.target.closest('button'), o = sel; if (!b || !o) return; const c = b.dataset.c; if (c === 'rot') turn(o); if (c === 'del') { sfx('tap'); dropObj(o); } if (c === 'move') { sfx('tap'); openTab(null); setTool({ t: 'moveobj', o }); tip('Klepni, kam to chceš dát.'); } }; $('#book').onclick = () => { sfx('tap'); book(); }; $('#snd').onclick = () => { setMute(!mute); sfx('tap'); }; $('#menu').onclick = () => { sfx('tap'); menu(); };
$('#zin').onclick = () => zoom(1); $('#zout').onclick = () => zoom(-1);

/* ================= start ================= */
let last = 0;
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; if (!playing || !S) return; T += dt;
  const k = (keys.arrowleft || keys.a ? -1 : 0) + (keys.arrowright || keys.d ? 1 : 0), l = (keys.arrowup || keys.w ? -1 : 0) + (keys.arrowdown || keys.s ? 1 : 0);
  if ((k || l) && $('#card').hidden) { cam.x += k * dt * 420; cam.y += l * dt * 300; clampCam(); }
  if ($('#card').hidden) sim(dt);
  for (const f of fx) f.t += dt; fx = fx.filter(f => f.t < f.l);
  draw();
}
(async () => {
  resize(); const seen = new ResizeObserver(resize); seen.observe(cv);
  buildFences(); buildTiny(); for (let i = 0; i < 6; i++) flies.push({ x: rnd(0, N), y: rnd(0, N), d: rnd(0, 6), t: rnd(0, 9), c: i % 4 });
  try { await loadAtlas(); } catch { $('#slots').textContent = 'Obrázky se nenačetly. Zkus stránku otevřít znovu.'; return; }
  document.documentElement.style.setProperty('--atlas', 'url(art/atlas.png)');
  document.querySelectorAll('#tabs button').forEach((b, i) => { b.firstChild.innerHTML = icon(TABS[i][2], 42, 1); });
  document.querySelectorAll('[data-ic]').forEach(b => { const [n, z] = b.dataset.ic.split(':'); b.innerHTML = icon(n, +z, 1); });
  setMute(mute); readLocal(); const link = linkCloud();
  if (self.claude?.use) await Promise.race([link, new Promise(r => setTimeout(r, 4000))]);   // nejdřív zkus najít uložené hry v účtu
  if (!playing) title();
  const boot = d => { if (d?.save) { slot = d.slot; start(d.save); } };
  const hot = self.claude?.hot; hot?.snapshot?.(() => playing ? { slot, save: pack() } : {}); hot?.ready ? hot.ready(boot) : boot(hot?.data);
  requestAnimationFrame(frame);
})();

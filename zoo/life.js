// Život v zoo: peníze a dny, pozemky, odpadky, nemoci, útěky, slavnost.
const DAY = 260;                                   // jeden den ve hře v sekundách
const fem = n => /a$/.test(n) ? 'a' : '';

/* ---------- pokladna ---------- */
const earn = (n, kind) => { S.coins += n; S.today[kind] = (S.today[kind] || 0) + n; };
const eats = k => 1 + ANIMALS[k].like * 2;         // kolik mincí stojí krmivo pro jedno zvíře na den
function dayCost() {
  const food = Math.round(S.animals.reduce((n, a) => n + eats(a.k) * (a.baby ? .5 : 1), 0));
  return { food, care: S.objs.reduce((n, o) => n + (SHOPS[o.k]?.care || 0), 0) };
}
const incomeOf = d => ['vstup', 'zvirata', 'stanky', 'odmeny'].reduce((n, k) => n + (d?.[k] || 0), 0);
function newDay() {
  const c = dayCost(), t = Math.min(S.coins, c.food + c.care), won = incomeOf(S.today);
  S.coins -= t; S.today.ucet = t; S.last = S.today; S.today = {}; S.day++;
  if (!t && !won) return;
  $('#day').innerHTML = `${icon('i_purse', 44, 2)}<div><b>Den ${S.day}</b><span>Včera zoo vydělala ${won}. Krmivo stálo ${c.food} a údržba ${c.care}.</span></div>`;
  $('#day').hidden = false; clearTimeout(newDay.t); newDay.t = setTimeout(() => { $('#day').hidden = true; }, 9000); sfx('coin'); hud();
}
function purse() {
  const c = dayCost(), t = S.today, y = S.last, top = Math.max(1, t.vstup || 0, t.zvirata || 0, t.stanky || 0, t.odmeny || 0, t.stavby || 0, c.food, c.care);
  const row = (n, v, red) => `<div class="bar ${red ? 'red' : ''}"><span>${n}</span><i><u style="width:${v / top * 100}%"></u></i><b>${v}</b></div>`;
  card(`<h2>Pokladna, den ${S.day}</h2><div class="bars"><h3>Dnes přišlo</h3>${row('Vstupné', t.vstup || 0)}${row('Dívání na zvířata', t.zvirata || 0)}${row('Stánky', t.stanky || 0)}${row('Odměny', t.odmeny || 0)}
    <h3>Dnes odešlo</h3>${row('Nákupy', Math.max(0, t.stavby || 0), 1)}<h3>Ráno zaplatíš</h3>${row('Krmivo', c.food, 1)}${row('Údržba stánků', c.care, 1)}</div>
    <p>${y ? `Včera přišlo ${incomeOf(y)} a účet byl ${y.ucet || 0}. ` : ''}Spokojená zvířata a čisté cesty přilákají víc lidí.</p><button class="b go" id="ok">Zavřít</button>`, '', true);
  $('#ok').onclick = closeCard;
}

/* ---------- pozemky: zoo je 3 × 3 kusy, na začátku patří hráči jen dolní řada ---------- */
const LAND = [250, 450, 700, 1000, 1400, 1900];
const parcel = (i, j) => (i >> 3) + (j >> 3) * 3;
const mine = (i, j) => !!S.land[parcel(i, j)];
const landPrice = () => LAND[Math.min(LAND.length - 1, S.land.filter(Boolean).length - 3)];
function askLand(p) {
  const x = p % 3, y = (p / 3) | 0;
  if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => x + a >= 0 && x + a < 3 && y + b >= 0 && y + b < 3 && S.land[x + a + (y + b) * 3])) return toast('Nejdřív kup les, který je blíž.');
  const n = landPrice();
  ask('Koupit tenhle kus lesa?', `Stojí ${coinsTxt(n)}. Stromy zmizí a zoo bude větší.`, `Koupit za ${n}`, () => {
    if (poor(n)) return; S.land[p] = 1; S.stats.land++; undo = []; $('#undo').disabled = true; pay(n, ...iso(x * 8 + 4, y * 8 + 4));
    for (let k = 0; k < 40; k++) puff(x * 8 + rnd(0, 8), y * 8 + rnd(0, 8), 2);
    rebuild(); paintTiles(x * 8, y * 8, x * 8 + 7, y * 8 + 7); sfx('level'); save();
  }, 'Teď ne', null, 'go');
}

/* ---------- odpadky ---------- */
const BIN_R = 3.6;                                 // kam až koš dosáhne
const bins = () => S.objs.filter(o => o.k === 'kos');
const binNear = (x, y) => bins().find(o => Math.hypot(o.x + .5 - x, o.y + .5 - y) <= BIN_R);
function carry(v, dt) {                            // návštěvník nese odpadek a hledá koš
  if (v.junk == null || v.y > N) return;
  const b = binNear(v.x, v.y);
  if (b) { v.junk = null; b.pop = .6; S.stats.binned++; if (Math.random() < .25) speak(v, 'Patří to do koše!'); return; }
  if ((v.junkT -= dt) < 0) { if (S.litter.length < 45) S.litter.push({ x: v.x + rnd(-.32, .32), y: v.y + rnd(-.32, .32), t: v.junk, a: 0 }); v.junk = null; }
}
const giveJunk = (v, t, a, b) => { if (v.junk == null) { v.junk = t; v.junkT = rnd(a, b); } };
function pickLitter(px, py) {
  let n = 0;
  for (const l of S.litter) { const [X, Y] = iso(l.x, l.y); if (near(X, Y - 3, px, py, 11)) { l.gone = 1; n++; S.stats.litter++; earn(1, 'odmeny'); puff(l.x, l.y, 4); floatTxt(X, Y - 4, '+1', '#ffe14a'); if (S.stats.litter % 5 === 0) { S.hearts++; hearts(l.x, l.y, 1); } } }
  if (n) { S.litter = S.litter.filter(l => !l.gone); sfx('sweep'); hud(); }
  return n;
}

/* ---------- nemoci ---------- */
const hasVet = () => S.objs.some(o => o.k === 'veterina');
const PILL = 20;
let illT = 60;
function illness() {
  const vet = hasVet(), open = S.done.length >= 9 && S.animals.length > 2, want = curQ()?.id === 'lek' && !S.animals.some(a => a.sick);
  if ((illT -= 1) < 0 && open) {
    for (const a of S.animals) {
      if (a.sick || a.out || a.im > 0) continue;
      const p = .0004 * (a.h < 3 ? 3 : a.h < 5 ? 1.6 : 1) * (1 + S.litter.length * .04) * (vet ? .5 : 1);
      if (want || Math.random() < p) { fallIll(a, 0); illT = 70; break; }
    }
  }
  for (const a of S.animals) {
    if (a.im > 0) a.im--;
    if (!a.sick) continue; a.sick++;
    if (vet && a.sick > 40) { cure(a); toast(`Veterinářka pomohla. ${a.name} je zase fit!`); continue; }
    if (!a.out) for (const b of S.animals) if (b.e === a.e && b !== a && !b.sick && !b.out && !(b.im > 0) && a.sick > 25 && Math.random() < .007) { fallIll(b, 1); break; }
  }
}
function fallIll(a, caught) { a.sick = 1; toast(caught ? `${a.name} se nakazil${fem(a.name)}! Rychle lék, nebo ostatní přestěhuj.` : `${a.name} onemocněl${fem(a.name)}! Dej ${/a$/.test(a.name) ? 'jí' : 'mu'} lék, než nakazí ostatní.`); sfx('no'); }
function cure(a) { a.sick = 0; a.im = 150; a.joy = 2; S.stats.healed++; S.hearts += 2; hearts(a.x, a.y, 5); fx.push({ t: 0, l: 1, X: iso(a.x, a.y)[0], Y: iso(a.x, a.y)[1] - 30, vx: 0, vy: -14, i: 'i_pill' }); sfx('quest'); hud(); quest(); }
function heal(a) {
  const n = hasVet() ? 0 : PILL;
  if (S.coins >= n) { if (n) pay(n, ...iso(a.x, a.y)); } else toast('Nemáš dost mincí, tak ti lék dala Ema.');
  cure(a);
}

/* ---------- útěky ---------- */
const free2go = (x, y) => { const i = Math.floor(x), j = Math.floor(y); return inMap(i, j) && mine(i, j) && !occ[at(i, j)] && !eMap[at(i, j)]; };
const runaway = () => S.animals.find(a => a.out);
function escapes() {
  const r = runaway();
  if (r) { if (++r.out.t > 150) { goHome(r); toast(`${r.name} je zpátky. Tentokrát pomohla Ema.`); } return; }
  if (S.animals.length < 4 || S.done.length < 14) return;
  if (curQ()?.id === 'chyt') S.escT = Math.min(S.escT, 12);
  if ((S.escT -= 1) > 0) return;
  S.escT = Math.round(rnd(330, 560));
  const c = S.animals.filter(a => !a.baby && !a.sick), sad = c.filter(a => a.h < 5), a = pick(sad.length ? sad : c); if (!a) return;
  if (a.h >= 5 && curQ()?.id !== 'chyt' && Math.random() < .6) return;             // spokojeným se utíkat nechce
  const edge = tilesOf(enc(a.e)).flatMap(([i, j]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([p, q]) => [i + p + .5, j + q + .5])).filter(p => free2go(...p));
  if (!edge.length) return;
  puff(a.x, a.y, 6); [a.x, a.y] = pick(edge); a.tx = null; a.wait = .4; a.out = { t: 0, hit: 0 }; puff(a.x, a.y, 8);
  toast(`Pozor! ${a.name} utekl${fem(a.name)} z výběhu! Chyť ${ANIMALS[a.k].acc}!`); sfx('alarm'); hud();
}
function runOut(a, dt) {                           // pohyb zvířete, které je venku
  if (!free2go(a.x, a.y)) { for (let k = 0; k < 60; k++) { const x = a.x + rnd(-3, 3), y = a.y + rnd(-3, 3); if (free2go(x, y)) { a.x = x; a.y = y; break; } } }
  if (a.tx == null) {
    a.wait -= dt; if (a.wait > 0) return; let best = 0;
    for (let k = 0; k < 14; k++) {
      const d = rnd(1.2, 4.5), w = rnd(0, 6.3), x = a.x + Math.cos(w) * d, y = a.y + Math.sin(w) * d; if (d < best) continue;
      let ok = true; for (let t = .1; ok && t <= 1.01; t += .1) ok = free2go(a.x + (x - a.x) * t, a.y + (y - a.y) * t);
      if (ok) { best = d; a.tx = x; a.ty = y; }
    }
    if (a.tx == null) a.wait = .5; return;
  }
  const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy), v = (a.out.scared > 0 ? 2.6 : 1.15) * dt; a.out.scared = (a.out.scared || 0) - dt;
  if (Math.abs(dx - dy) > .05) a.f = dx - dy > 0 ? 1 : 0;
  if (d < v) { a.x = a.tx; a.y = a.ty; a.tx = null; a.wait = rnd(.3, 1.6); } else { a.x += dx / d * v; a.y += dy / d * v; a.st = (a.st || 0) + v * 3; }
  for (const w of S.visitors) if (w.fear !== a.id && Math.hypot(w.x - a.x, w.y - a.y) < 2.4) { w.fear = a.id; w.run = 3; if (Math.random() < .6) speak(w, pick([`Pomoc, ${ANIMALS[a.k].name.toLowerCase()}!`, 'Utíkej!', 'Kde je ošetřovatelka?'])); }
}
function goHome(a) { const e = enc(a.e), [x, y] = spot(e, ...pick(tilesOf(e)).map(v => v + .5)); delete a.out; puff(a.x, a.y, 6); a.x = x; a.y = y; a.tx = null; a.wait = 1; a.joy = 1.5; puff(x, y, 6); hud(); }
function catchIt(a) {
  const [X, Y] = iso(a.x, a.y); a.out.hit++; fx.push({ t: 0, l: .6, X: X + 8, Y: Y + 4, vx: 0, vy: -10, i: 'i_net' });
  if (a.out.hit < (S.stats.caught ? 3 : 2)) { a.out.scared = 1.6; a.tx = null; a.wait = 0; puff(a.x, a.y, 8); toast(pick(['Těsně vedle! Zkus to znovu.', 'Skoro! Ještě jednou.', 'Vyklouzl' + (/a$/.test(ANIMALS[a.k].name) ? 'a' : 'o') + ' ti! Rychle znovu.'].slice(0, 2))); sfx('no'); return; }
  S.stats.caught++; S.hearts += 3; earn(20, 'odmeny'); hearts(a.x, a.y, 8); goHome(a); sfx('level'); toast(`Chyceno! ${a.name} je zpátky doma. ${a.h < 5 ? 'Mrkni, co ' + (/a$/.test(a.name) ? 'jí' : 'mu') + ' chybí, ať zase neuteče.' : ''}`); quest();
}

/* ---------- slavnost ---------- */
const partyPrice = () => 60 + S.level * 30;
function party() {
  const n = partyPrice(); if (S.party > 0) return toast('Slavnost ještě běží!'); if (poor(n)) return;
  pay(n, cam.x, cam.y); S.party = 60; sfx('level'); toast('Slavnost začíná! Minutu přijde mnohem víc lidí.');
}
function confetti(dt) {
  if (!(S.party > 0)) return; S.party -= dt; if (calm || Math.random() > dt * 26) return;
  fx.push({ t: 0, l: 2.4, X: cam.x + rnd(-W, W) / Z / 2, Y: cam.y - H / Z / 2, vx: rnd(-8, 8), vy: rnd(50, 95), c: pick(['#e4574b', '#ffd23f', '#58b84a', '#3d8fe0', '#ff9bd0']), s: 4 });
}

/* ---------- upozornění pod úkolem ---------- */
let alKey = '';
function alerts() {
  const out = runaway(), sick = S.animals.filter(a => a.sick), hun = S.animals.filter(a => a.hu >= .7 && !a.out), L = [];
  if (out) L.push(['i_excl', `Utekl${fem(out.name)}: ${esc(out.name)}`, () => out, 1]);
  if (sick.length) L.push(['i_thermo', `Nemocní: ${sick.length}`, () => sick[0], 1]);
  if (hun.length) L.push(['i_food', `Hladoví: ${hun.length}`, () => hun[0]]);
  if (S.litter.length > 3) L.push(['i_j0', `Odpadky: ${S.litter.length}`, () => S.litter[0]]);
  const k = L.map(l => l[1]).join(); alerts.go = L.map(l => l[2]); if (k === alKey) return; alKey = k;
  $('#alerts').innerHTML = L.map((l, i) => `<button data-i="${i}" class="${l[3] ? 'hot' : ''}">${icon(l[0], 24, 1)}${l[1]}</button>`).join('');
}

/* ---------- převod starších uložených her ---------- */
const OLD = { zebra: 80, opice: 60, lev: 150, tucnak: 70, plamenak: 90, panda: 180, zirafa: 220, tygr: 260, hroch: 240, slon: 350, krokodyl: 260, medved: 300, zmrzlina: 120, parek: 140, wc: 90, balonky: 90, suvenyry: 200, kolotoc: 350, houpacka: 60, slonkere: 70, skluzavka: 90, kasna: 120, socha: 250, sav: 5, jun: 5, ice: 6, wat: 7 };
const OLDQ = ['cesta', 'vybeh', 'zvire', 'par', 'krmeni', 'zelen', 'zmrzlina', 'hovinka', 'druhy2', 'lavicka', 'kviz', 'tucnaci', 'spokojene', 'lide', 'mlade', 'druhy6', 'kolotoc', 'druhy9', 'druhy12'];
function migrate(s) {
  if (s.v >= 2) return s;
  for (const e of s.encl) { e.r = [[e.x, e.y, e.w, e.h]]; e.c = e.w * e.h * OLD[e.b]; delete e.x; delete e.y; delete e.w; delete e.h; }
  for (const a of s.animals) a.p = a.baby ? 0 : OLD[a.k];
  for (const o of s.objs) if (!o.free) o.p = OLD[o.k] ?? DECOR[o.k].price;
  Object.assign(s, { v: 2, litter: [], land: Array(9).fill(1), day: 1, today: {}, last: null, escT: 200, party: 0, done: OLDQ.slice(0, s.q), turn: 1 });
  s.stats = { litter: 0, binned: 0, healed: 0, caught: 0, land: 0, merge: 0, moved: 0, ...s.stats }; delete s.q;
  return s;
}

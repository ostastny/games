// Grafika: atlas spritů, půda počítaná pixel po pixelu, ploty a malé kreslené obrázky.
const TW = 64, TH = 32;           // velikost jednoho izometrického políčka v pixelech
const N = 24, M = 7;              // N×N stavební plocha, M = okraj lesa kolem
const GATE = 12;                  // sloupec, kudy vede brána
const iso = (x, y) => [(x - y) * 32, (x + y) * 16];
const unIso = (X, Y) => [X / 64 + Y / 32, Y / 32 - X / 64];

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const hash = (a, b, s = 0) => {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(s, 982451653);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const vnoise = (x, y, s) => {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const a = hash(i, j, s), b = hash(i + 1, j, s), c = hash(i, j + 1, s), d = hash(i + 1, j + 1, s);
  const p = u * u * (3 - 2 * u), q = v * v * (3 - 2 * v);
  return (a + (b - a) * p) * (1 - q) + (c + (d - c) * p) * q;
};
const hex = s => { const n = parseInt(s.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };

/* ---------- atlas ---------- */
let atlasImg, atlasFlip, sickImg, sickFlip;
function loadAtlas() {
  return new Promise((ok, bad) => {
    atlasImg = new Image();
    atlasImg.onload = () => {
      atlasFlip = mk(atlasImg.width, atlasImg.height);
      const c = atlasFlip.getContext('2d');
      c.translate(atlasImg.width, 0); c.scale(-1, 1); c.drawImage(atlasImg, 0, 0);
      const green = src => { const g = mk(src.width, src.height), q = g.getContext('2d'); q.drawImage(src, 0, 0); q.globalCompositeOperation = 'source-atop'; q.fillStyle = 'rgba(110,196,60,.42)'; q.fillRect(0, 0, g.width, g.height); return g; };
      sickImg = green(atlasImg); sickFlip = green(atlasFlip);   // nemocná zvířata jsou nazelenalá
      ok();
    };
    atlasImg.onerror = bad;
    atlasImg.src = 'art/atlas.png';
  });
}
// kotva spritu: střed dole (ax, ay)
function blit(c, name, X, Y, flip, cut = 0, sick = 0) {
  const s = ATLAS[name]; if (!s) return;
  const [sx, sy, w, h, ax, ay] = s;
  if (flip) c.drawImage(sick ? sickFlip : atlasFlip, atlasImg.width - sx - w, sy, w, h - cut, Math.round(X) - (w - ax), Math.round(Y) - ay + cut, w, h - cut);
  else c.drawImage(sick ? sickImg : atlasImg, sx, sy, w, h - cut, Math.round(X) - ax, Math.round(Y) - ay + cut, w, h - cut);
}
// ikona pro HTML: <i> s pozadím z atlasu, vejde se do boxu
function icon(name, box = 40, up = 3) {
  const s = ATLAS[name]; if (!s) return '';
  const [x, y, w, h] = s;
  let k = Math.min(box / w, box / h, up);
  k = k >= 1 ? Math.floor(k * 2) / 2 : Math.max(.25, Math.floor(k * 8) / 8);
  return `<i class="ic" style="width:${w * k}px;height:${h * k}px;background-size:${ATLAS_W * k}px ${ATLAS_H * k}px;background-position:${-x * k}px ${-y * k}px"></i>`;
}

/* ---------- půda ---------- */
const C = {};
for (const [k, list] of Object.entries({
  g: ['#7cc750', '#74bf4b', '#68b145', '#92d762', '#569c3c'],
  o: ['#4d9a45', '#468f41', '#3c803b', '#5aa84d', '#326f35'],
  p: ['#ecd2a0', '#e4c791', '#f3ddb1', '#c9a771', '#a98658'],
  r: ['#b9b3ad', '#aca69f', '#c6c1ba', '#8f8983', '#f4efe2'],
  sav: ['#e6c561', '#dcb953', '#f0d47a', '#c79d40', '#a8b04a'],
  jun: ['#3f9a4c', '#378d46', '#2c7a3e', '#58b356', '#246635'],
  ice: ['#eef8ff', '#e2f1fc', '#ffffff', '#c6e0f3', '#a9cde8'],
  sand: ['#f0dc9f', '#e6cf8c', '#f8e9b8', '#cfb36c', '#b99a55'],
  wat: ['#4fb9e8', '#3fa7dc', '#79d3f2', '#2f8fc9', '#d6f4fb'],
})) C[k] = list.map(hex);
const FLOW = ['#ffffff', '#ffd84a', '#ff8fb5', '#b99cff'].map(hex);

const GW = (N + 2 * M) * TW, GH = (N + 2 * M) * TH, GX = -GW / 2, GY = -2 * M * 16;
const ground = mk(GW, GH), gctx = ground.getContext('2d', { willReadFrequently: false });

let pathAt = () => 0, enclAt = () => null, landAt = () => true;   // doplní hra
function kindAt(i, j) {
  if (i >= 0 && j >= 0 && i < N && j < N) {
    if (!landAt(i, j)) return 'o';
    if (pathAt(i, j)) return 'p';
    const e = enclAt(i, j); return e ? e.b : 'g';
  }
  if (j === N + 1 || j === N + 2) return 'r';
  if (i === GATE && j === N) return 'p';
  return 'o';
}
function shoreDist(e, x, y) {           // vzdálenost od okraje výběhu (výběh může mít jakýkoli tvar)
  let a, b, d; const R = 1.45;
  if (e.icon) { a = Math.min(x + .35, 1.35 - x); b = Math.min(y + .35, 1.35 - y); } else {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, m = (p, q) => enclAt(i + p, j + q) === e; if (!m(0, 0)) return -1;
    const far = (p, q, s) => m(p, q) ? (m(2 * p, 2 * q) ? s + 2 : s + 1) : s;
    a = Math.min(far(-1, 0, u), far(1, 0, 1 - u)); b = Math.min(far(0, -1, v), far(0, 1, 1 - v)); d = 3;
    for (const p of [-1, 1]) for (const q of [-1, 1]) if (!m(p, q) && m(p, 0) && m(0, q)) d = Math.min(d, Math.hypot(p < 0 ? u : 1 - u, q < 0 ? v : 1 - v));
  }
  const r = a < R && b < R ? R - Math.hypot(R - a, R - b) : Math.min(a, b);   // zaoblené rohy
  return Math.min(r, d ?? 9) + (vnoise(x * 2.3, y * 2.3, 9) - .5) * .4;
}
const inWater = (e, x, y) => e.b === 'wat' && shoreDist(e, x, y) > .72;

function tuft(X, Y, seed, dens) {       // malý trs trávy: 0 nic, 1 tmavá, 2 světlá
  const cx = Math.floor(X / 11), cy = Math.floor(Y / 7), h = hash(cx, cy, seed);
  if (h > dens) return 0;
  const ox = Math.floor(hash(cx, cy, seed + 1) * 6) + 1, oy = Math.floor(hash(cx, cy, seed + 2) * 3) + 1;
  const x = X - cx * 11 - ox, y = Y - cy * 7 - oy;
  if ((x === 0 && (y === 0 || y === 1)) || (x === 2 && (y === 0 || y === 1)) || (x === 1 && (y === 1 || y === 2))) return x === 0 && y === 0 ? 2 : 1;
  return 0;
}
function shade(X, Y) {
  const gx = (X + .5) / 64 + (Y + .5) / 32, gy = (Y + .5) / 32 - (X + .5) / 64;
  const i = Math.floor(gx), j = Math.floor(gy), u = gx - i, v = gy - j, k = kindAt(i, j), r = hash(X, Y);
  if (k === 'g' || k === 'o') {
    const p = C[k], t = tuft(X, Y, 3, k === 'g' ? .3 : .55);
    if (t) return t === 2 ? p[3] : p[4];
    if (k === 'g') {
      const cx = Math.floor(X / 23), cy = Math.floor(Y / 15);
      if (hash(cx, cy, 21) < .10) {
        const x = X - cx * 23 - 8, y = Y - cy * 15 - 6, d = Math.abs(x) + Math.abs(y);
        if (d === 0) return FLOW[1];
        if (d === 1) return FLOW[Math.floor(hash(cx, cy, 22) * 4)];
      }
    }
    const n = vnoise(gx * .9, gy * .9, 5) + (r - .5) * .16;
    return n > .66 ? p[2] : (((i + j) & 1) ? p[0] : p[1]);
  }
  if (k === 'p') {
    const p = C.p, B = .07;
    if ((u < B && kindAt(i - 1, j) !== 'p') || (v < B && kindAt(i, j - 1) !== 'p')) return p[2];
    if ((u > 1 - B && kindAt(i + 1, j) !== 'p') || (v > 1 - B && kindAt(i, j + 1) !== 'p')) return p[4];
    const row = Math.floor(gy * 3), a = gx * 2 + (row & 1) * .5, col = Math.floor(a), fu = a - col, fv = gy * 3 - row;
    if (fu < .07 || fv < .11) return p[3];
    const h = hash(col, row, 7);
    if (r > .975) return p[3];
    return h < .3 ? p[1] : h > .8 ? p[2] : p[0];
  }
  if (k === 'r') {
    const p = C.r;
    if (j === N + 1 && v < .1) return p[4];
    if (j === N + 2 && v > .9) return p[3];
    if ((j === N + 2 && v < .06) || (j === N + 1 && v > .94)) return Math.floor(gx * 2) & 1 ? p[4] : p[0];
    return r > .93 ? p[1] : r < .04 ? p[2] : p[0];
  }
  const e = enclAt(i, j);
  if (k === 'wat') {
    const d = shoreDist(e, gx, gy);
    if (d < .5) { const p = C.sand; return r > .94 ? p[3] : r < .06 ? p[2] : ((X + Y * 2) & 7) === 0 && r > .6 ? p[1] : p[0]; }
    if (d < .58) return C.sand[4];
    const p = C.wat;
    if (d < .68) return p[4];
    const wave = vnoise(X / 9, Y / 3.2, 13);
    if (wave > .78) return p[2];
    return d < 1.15 ? p[0] : wave < .25 ? p[3] : p[1];
  }
  const p = C[k], n = vnoise(gx * 1.3, gy * 1.3, 11) + (r - .5) * .2;
  if (k === 'ice') {
    const cx = Math.floor(X / 17), cy = Math.floor(Y / 11);
    if (hash(cx, cy, 31) < .16) { const x = X - cx * 17 - 6, y = Y - cy * 11 - 4; if (y === 0 && x >= 0 && x < 6 || y === 1 && x > 1 && x < 5) return p[y ? 4 : 3]; }
    return n > .68 ? p[3] : n < .3 ? p[2] : r > .97 ? p[4] : n > .5 ? p[1] : p[0];
  }
  const t = tuft(X, Y, k === 'sav' ? 41 : 43, k === 'sav' ? .34 : .6);
  if (t) return k === 'sav' ? (t === 2 ? p[2] : p[3]) : (t === 2 ? p[3] : p[4]);
  if (k === 'sav') return n > .72 ? p[4] : n > .52 ? p[1] : p[0];
  return n > .64 ? p[2] : n < .32 ? p[3] : n > .48 ? p[1] : p[0];
}
function paintRect(x0, y0, w, h) {
  x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); w = Math.min(GW - x0, w | 0); h = Math.min(GH - y0, h | 0);
  if (w <= 0 || h <= 0) return;
  const im = gctx.createImageData(w, h), d = im.data; let q = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = shade(x0 + x + GX, y0 + y + GY);
    d[q++] = c[0]; d[q++] = c[1]; d[q++] = c[2]; d[q++] = 255;
  }
  gctx.putImageData(im, x0, y0);
}
// překreslí políčka i0..i1 × j0..j1 (včetně sousedů kvůli okrajům)
function paintTiles(i0, j0, i1, j1) {
  i0--; j0--; i1 += 2; j1 += 2;
  const L = (i0 - j1) * 32, R = (i1 - j0) * 32, T = (i0 + j0) * 16, B = (i1 + j1) * 16;
  paintRect(L - GX, T - GY, R - L, B - T);
}
const paintAll = () => paintRect(0, 0, GW, GH);

/* ---------- ploty ---------- */
const FENCE = {};
function buildFences() {
  const st = {
    wood: { o: '#5a3417', a: '#c98a4b', b: '#a86b34', c: '#e2ab6b', h: 15, rails: [5, 11] },
    bamboo: { o: '#3c5a1f', a: '#9cc24a', b: '#7ba236', c: '#c5e07a', h: 16, poles: true },
    ice: { o: '#5b8fb8', a: '#cfe9fa', b: '#a5cfea', c: '#ffffff', h: 10, wall: true },
    stone: { o: '#5f5a57', a: '#b8b2ab', b: '#958f89', c: '#d8d3cc', h: 8, wall: true },
  };
  for (const [k, s] of Object.entries(st)) for (const dir of ['x', 'y']) {
    const w = 38, h = 16 + 22, c = mk(w, h), g = c.getContext('2d');
    const px = (x, y, col, ww = 1, hh = 1) => { g.fillStyle = col; g.fillRect(dir === 'x' ? x : w - x - ww, y, ww, hh); };
    const base = t => 21 + (t >> 1);     // země v bodě t (0..32)
    if (s.wall) {
      for (let t = 0; t <= 32; t++) {
        const y = base(t) - s.h, joint = t % 11 === 5, x = t + 3;
        px(x, y, s.o); px(x, y + 1, s.c, 1, 2); px(x, y + 3, s.a, 1, s.h - 5); px(x, y + s.h - 2, s.b, 1, 2); px(x, y + s.h, s.o);
        if (joint) px(x, y + 3, s.b, 1, s.h - 3);
      }
    } else if (s.poles) {
      for (let t = 0; t <= 30; t += 5) {
        const top = base(t) - s.h + (t % 10 ? 2 : 0), x = t + 1;
        px(x, top, s.o, 5, base(t) - top + 1); px(x + 1, top + 1, s.a, 3, base(t) - top - 1);
        px(x + 1, top + 1, s.c, 1, base(t) - top - 1); px(x + 1, top + 5, s.b, 3, 1);
      }
      for (let t = 0; t <= 32; t++) px(t + 3, base(t) - 6, '#7a4d22', 1, 2);
    } else {
      for (const r of s.rails) for (let t = 0; t <= 32; t++) {
        const y = base(t) - r - 1; px(t + 3, y - 1, s.o); px(t + 3, y, s.c); px(t + 3, y + 1, s.a); px(t + 3, y + 2, s.o);
      }
      for (const t of [0, 32]) {
        const top = base(t) - s.h; px(t, top, s.o, 6, s.h + 2); px(t + 1, top + 1, s.a, 4, s.h); px(t + 1, top + 1, s.c, 1, s.h); px(t + 4, top + 1, s.b, 1, s.h); px(t + 1, top + 1, s.c, 4, 1);
      }
    }
    FENCE[k + dir] = c;
  }
}

/* ---------- drobnosti ---------- */
const TINY = {};
function bitmap(rows, pal) {
  const c = mk(rows[0].length, rows.length), g = c.getContext('2d');
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) { g.fillStyle = pal[ch]; g.fillRect(x, y, 1, 1); } }));
  return c;
}
function diamond(fill, line) {
  const c = mk(64, 32), g = c.getContext('2d');
  for (let y = 0; y < 32; y++) {
    const half = y < 16 ? (y + 1) * 2 : (32 - y) * 2;
    if (fill) { g.fillStyle = fill; g.fillRect(32 - half, y, half * 2, 1); }
    if (line) { g.fillStyle = line; g.fillRect(32 - half, y, 2, 1); g.fillRect(30 + half, y, 2, 1); }
  }
  return c;
}
function buildTiny() {
  TINY.ok = diamond('rgba(255,255,255,.35)', '#ffffff');
  TINY.good = diamond('rgba(255,236,110,.34)', 'rgba(255,248,190,.95)');
  TINY.bad = diamond('rgba(232,49,49,.45)', '#ff5a4a');
  TINY.grid = diamond(null, 'rgba(255,255,255,.22)');
  const B = { k: '#4a2c1a', w: '#ffffff', s: '#e9e0cf' };
  TINY.bubble = bitmap([
    '..kkkkkkkkkkkkkkkkkk..', '.kwwwwwwwwwwwwwwwwwwk.', ...Array(15).fill('kwwwwwwwwwwwwwwwwwwwwk'), 'kswwwwwwwwwwwwwwwwwwsk',
    '.kssssssssssssssssssk.', '..kkkkkkkswwskkkkkkk..', '........kswwk.........', '.........kwk..........', '..........k...........'], B);
  const pal = { k: '#4a2c1a', w: '#fff7e6', s: '#e8c9a0', r: '#e4574b' };
  TINY.hand = bitmap(['....kk........', '...kwwk.......', '...kwwk.......', '...kwwk.......', '...kwwkkk.....', '...kwwkwwkkk..', '...kwwkwwkwwkk', '.kkkwwwwwwwwwk', 'kwwkwwwwwwwwwk', 'kwwwwwwwwwwwwk', '.kwwwwwwwwwwsk', '..kwwwwwwwwwsk', '..ksswwwwwwsk.', '...kssssssssk.', '...krrrrrrrk..', '...kkkkkkkkk..'], pal);
  const fl = c => [bitmap(['a.a', 'aka', 'a.a'], { a: c, k: '#3a2412' }), bitmap(['.a.', '.k.', '.a.'], { a: c, k: '#3a2412' })];
  TINY.fly = ['#ffe14a', '#ff9bd0', '#ffffff', '#8fd0ff'].map(fl);
  TINY.z = bitmap(['wwww', '..w.', '.w..', 'wwww'], { w: '#dfe9ff' });
  TINY.balloon = ['#e8413c', '#3d8fe0', '#f6c324', '#58b84a'].map(c => bitmap(
    ['..kkk..', '.kaaak.', 'kawaaak', 'kaaaaak', 'kaaaaak', '.kaaak.', '..kak..', '...k...', ...'34433344333443344'].map(n => typeof n === 'string' && n.length === 1 ? (n === '3' ? '...s...' : '..s....') : n), { k: '#4a2c1a', a: c, w: '#fff', s: '#fff7e6' }));
  // světlo lampy ve třech pixelových kruzích
  const L = 150, g = mk(L, L / 2), q = g.getContext('2d');
  for (const [r, a] of [[74, .10], [56, .13], [36, .17], [18, .2]]) {
    q.fillStyle = `rgba(255,214,120,${a})`;
    for (let y = -r / 2; y < r / 2; y++) { const w = Math.round(Math.sqrt(Math.max(0, 1 - (y / (r / 2)) ** 2)) * r / 2) * 2; q.fillRect(L / 2 - w, L / 4 + y, w * 2, 1); }
  }
  TINY.glow = g;
  const sh = (w, h) => { const c = mk(w, h), s = c.getContext('2d'); s.fillStyle = 'rgba(30,50,20,.28)'; for (let y = 0; y < h; y++) { const t = Math.round(Math.sqrt(1 - ((y + .5 - h / 2) / (h / 2)) ** 2) * w / 2); s.fillRect(w / 2 - t, y, t * 2, 1); } return c; };
  TINY.sh = { s: sh(18, 7), m: sh(34, 13), l: sh(48, 18) };
}

import { isUS, ymd, PRESETS, US_PRESETS, KNOWN, RANGES, loadStock, loadPair, loadRides, loadNames, resolveDates, spanDays } from './data.js';
import { EN, L, LOCALE, UP, DOWN, SDOWN, n } from './i18n.js';
import { drawCard, drawCrewCard } from './card.js';
import { puzzle, disguise, record, guess, marks, hint, NAME, TRIES } from './daily.js';
import { drawBackground } from './bg.js';
import { SCENES, autoMap } from './scenes.js';
import { placeItems, collide, drawItems, popText, drawFloats, JUMP_V, JUMP_G } from './game.js';
import { LINKS, drawTemple, drawStore, drawBoba, drawLanterns, drawGacha, drawParking, drawNoodle, drawGas, drawBillboard } from './taiwan.js';
import { createStreet, updateStreet, drawBackdrop, drawRoad } from './street.js';
import { predict } from './ai.js';
import { party, ticket, initParty, refreshLink, greeting, inviteURL, share, startRun, when, left, due, eject, rewind, yell, drawFlyers, placeTags, headline as crewHeadline, boardHTML, resultText, cardRows, reroll, esc } from './runaway.js';
import { ACHIEVEMENTS, store } from './achievements.js';
import { Sfx, Music } from './audio.js';
import { drawText, textWidth, carSprite } from './pixel.js';

const $ = (id) => document.getElementById(id);
const sfx = new Sfx();
const music = new Music(sfx);
music.useTracks({ up: new URL('music/bgm-up.mp4', import.meta.url).href, down: new URL('music/bgm-down.mp4', import.meta.url).href }); // 個股頁在 /2330/ 底下，路徑要以 app.js 為準
const PAX = ['🐻', '🐱', '🐸', '🧓', '🦖', '🐧'];

// ---- 世界座標（像素）----
const LH = 216;        // 世界高度
const GROUND = 192;    // 地面
const TOP = 36;        // 最高價軌道高度
const RANGE = 96;      // 最高到最低價的像素落差
const MPP = 0.5;       // 每像素幾公尺（物理用）
const LEADPX = 70, TAILPX = 90, PAD = 260;
const HORIZON = 30;
const G = 9.8;

const ui = { code: '2330', vs: '', range: '1y', start: '', end: '', pax: '🐻', map: 'auto', guess: 'skip', spd: 1, moon: false, mode: 'auto' };
const APP_ROOT = new URL(L('./', 'en/'), import.meta.url); // 頁面的根目錄；英文版的頁面都在 /en/ 底下
const CODE_RE = /^(\d[0-9A-Z]{3,5}|[A-Z]{1,5}(-[A-Z])?)$/; // 台股數字開頭，美股英文字母開頭
let NAMES = { ...KNOWN };

// 從網址讀初始設定：/2330/、?code=2330、?range=5y、?start=2020-01-01&end=2024-12-31
(function readURL() {
  const q = new URLSearchParams(location.search);
  const seg = decodeURIComponent(location.pathname.slice(APP_ROOT.pathname.length).split('/')[0] || '');
  const page = /^\d/.test(seg) || seg === seg.toUpperCase() ? seg : ''; // daily 這種小寫路徑不是美股代號
  const code = (document.documentElement.dataset.code || q.get('code') || page).toUpperCase().replace('.', '-');
  if (CODE_RE.test(code)) ui.code = code;
  const vs = (document.documentElement.dataset.vs || q.get('vs') || '').toUpperCase().replace('.', '-');
  if (CODE_RE.test(vs) && vs !== ui.code) ui.vs = vs;
  const r = q.get('range');
  if (r && (RANGES[r] || r === 'custom')) ui.range = r;
  const re = /^\d{4}-\d{2}-\d{2}$/;
  const ds = document.documentElement.dataset; // 經典名場面頁：固定期間
  if (re.test(ds.start || '') && re.test(ds.end || '')) { ui.range = 'custom'; ui.start = ds.start; ui.end = ds.end; }
  if (re.test(q.get('start') || '') && re.test(q.get('end') || '')) { ui.range = 'custom'; ui.start = q.get('start'); ui.end = q.get('end'); }
})();
const rangeKey = () => `${ui.code}|${ui.range}|${ui.range === 'custom' ? ui.start + '~' + ui.end : ''}${ui.vs ? '|vs' + ui.vs : ''}`;
const RIDE_PAGE = (() => { const d = document.documentElement.dataset; return d.ride ? `${d.code}|${d.start}|${d.end}` : ''; })();
function shareURL() {
  // 還停在名場面頁原本的設定 → 分享名場面網址
  if (RIDE_PAGE && !ui.vs && ui.range === 'custom' && `${ui.code}|${ui.start}|${ui.end}` === RIDE_PAGE) return new URL(`ride/${document.documentElement.dataset.ride}/`, APP_ROOT).href;
  const page = document.documentElement.dataset;
  if (page.pair && ui.range === '1y' && ui.code === page.code && ui.vs === page.vs) return new URL(`vs/${page.pair}/`, APP_ROOT).href;
  const u = new URL(`${ui.code}/`, APP_ROOT);
  if (ui.vs) u.searchParams.set('vs', ui.vs);
  if (ui.range === 'custom') { u.searchParams.set('start', ui.start); u.searchParams.set('end', ui.end); }
  else if (ui.range !== '1y') u.searchParams.set('range', ui.range);
  return u.href;
}
const FIRST_URL = shareURL();
const ENTRY_URL = location.href;
const ENTRY_TITLE = document.title;

function syncPreviewURL(data) {
  // 預設預覽 2330 不代表使用者點選了個股，保留首頁、分享參數及原本的標題。
  const share = shareURL();
  const original = share === FIRST_URL || (ui.mode === 'runaway' && 'runaway' in document.documentElement.dataset);
  const url = original ? ENTRY_URL : share;
  if (location.href !== url) {
    try { history.replaceState(history.state, '', url); } catch { /* file:// 之類 */ }
  }
  document.title = original ? ENTRY_TITLE : data.rival ? L(`${data.zhName} vs ${data.rival.name}：誰漲得多？｜股市雲霄飛車`, `${data.zhName} vs ${data.rival.name}: Which Did Better? | StockCoaster`)
    : `${!data.zhName || data.zhName === data.code ? data.code : L(`${data.zhName}（${data.code}）`, `${data.zhName} (${data.code})`)}${L('股價雲霄飛車｜StockCoaster', ' Stock Coaster | StockCoaster')}`;
}

// 語言切換：帶著目前選的股票和期間換到另一個語言
function syncLang() {
  if (location.href.startsWith(APP_ROOT.href)) $('btnLang').href = new URL(location.href.slice(APP_ROOT.href.length), new URL(L('en/', './'), import.meta.url)).href;
}
syncLang();

let mode = 'menu';
let track = null;
let ride = null;
let previewToken = 0;

// 失速列車頁：預設就是失速模式；拿著車票來的，連股票和期間一起套用
if ('runaway' in document.documentElement.dataset) {
  ui.mode = 'runaway';
  if (ticket?.crew) Object.assign(ui, { code: ticket.code, vs: ticket.vs, range: 'custom', start: ticket.start, end: ticket.end });
}

// ---------- 主題 ----------
const THEMES = {
  dark: {
    sky: { base: ['#141633', '#3d2f63'], up: ['#3a1030', '#b0464c'], down: ['#061d27', '#1d6656'], ai: ['#170a35', '#5d34a3'] },
    mtn: ['#2a2b55', '#1f2045'], far: '#191b38', farWin: '#3b3f7a',
    bld: [0.66, 0.35, 0.16], win: ['#ffd76a', '#ffb347', '#9fd3ff'], roof: '#1d2148',
    grass: '#2f7d4f', grass2: '#245f3d', dirt: '#2e2236', dirt2: '#3a2c44',
    support: '#6b6f8f', brace: '#4a4d6a', tie: '#2a2d42', flat: '#a7acc4',
    label: '#c9cdf0', labelShadow: '#0b0c1c', stars: true,
  },
  light: {
    sky: { base: ['#5bb8ff', '#d9f2ff'], up: ['#ff8f7a', '#ffe8c8'], down: ['#4fc7b0', '#e0fff4'], ai: ['#a890ff', '#f1eaff'] },
    mtn: ['#9cc4ea', '#b9d8f2'], far: '#c8dcf0', farWin: '#e9f3ff',
    bld: [0.6, 0.35, 0.78], win: ['#ffffff', '#cfe8ff', '#fff3c4'], roof: '#ffffff',
    grass: '#5cc463', grass2: '#46a84e', dirt: '#c99868', dirt2: '#b5845a',
    support: '#8a90a8', brace: '#a9aec4', tie: '#5b6078', flat: '#6b7088',
    label: '#2d3150', labelShadow: '#ffffff', stars: false,
  },
};
if (EN) for (const { sky: k } of Object.values(THEMES)) [k.up, k.down] = [k.down, k.up]; // 英文版綠漲紅跌
let theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
const TH = () => THEMES[theme];

// ---------- 畫布 ----------
const cv = $('scene');
const ctx = cv.getContext('2d');
let W = 384, Hc = 256, offY = 40;
function resize() {
  const long = ride?.run && ride.cars.length > 5; // 手機上車廂多：鏡頭拉遠一點，整列才塞得下
  const ps = Math.max(1, Math.min(innerHeight / (LH + 44), innerWidth / (innerWidth < innerHeight ? (long ? 200 : 150) : 250)));
  W = Math.ceil(innerWidth / ps);
  Hc = Math.ceil(innerHeight / ps);
  cv.width = W; cv.height = Hc;
  offY = Hc - LH;
  ctx.imageSmoothingEnabled = false;
}
resize();
addEventListener('resize', resize);

// ---------- 小工具 ----------
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgb = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const fmtP = (p) => {
  const us = track?.data.us && !masked(), n = us || p < 100 ? 2 : 1; // 美股報價到美分
  return (us ? '$' : EN && !masked() ? 'NT$' : '') + p.toLocaleString(LOCALE, { minimumFractionDigits: n, maximumFractionDigits: n });
};
const fmtPx = (p) => (p < 100 ? p.toFixed(2) : p < 1000 ? p.toFixed(1) : Math.round(p).toString());
const fmtPct = (r, d = 2) => `${r >= 0 ? '+' : ''}${(r * 100).toFixed(d)}%`;
const fmtDate = (t) => new Date(t * 1000).toLocaleDateString(LOCALE, { timeZone: 'Asia/Taipei', year: 'numeric', ...L({ month: '2-digit', day: '2-digit' }, { month: 'short', day: 'numeric' }) });
const cls = (r) => (r > 0 ? 'up' : r < 0 ? 'down' : '');
const tpe = (t) => new Date((t + 8 * 3600) * 1000);
function seeded(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

function pxLine(c, x0, y0, x1, y1) {
  x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let e = dx + dy;
  for (;;) {
    c.fillRect(x0, y0, 1, 1);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * e;
    if (e2 >= dy) { e += dy; x0 += sx; }
    if (e2 <= dx) { e += dx; y0 += sy; }
  }
}

const masked = () => !!track?.data.mystery && !track.data.revealed;
const dayText = (i) => (masked() ? L(`第 ${i + 1} 天`, `Day ${i + 1}`) : fmtDate(track.times[i]));

// ---------- 地圖 ----------
const sceneOf = () => SCENES[track?.map] || SCENES.taipei;
// 神秘股的自動配圖只看題號，免得看背景就猜到產業
const mapFor = (d) => (SCENES[ui.map] ? ui.map : ui.moon ? 'moon' : autoMap(d.mystery ? `#${d.mystery.n}` : d.code, d.us));
function remap() {
  if (!track || track.map === mapFor(track.data)) return;
  track.map = mapFor(track.data);
  track.canvas = renderWorld(track);
}

// ---------- 鋪軌道 ----------
function buildTrack(data) {
  const pts = data.points;
  const N = pts.length;
  const pred = predict(pts, HORIZON);
  const closes = pts.map((p) => p.c).concat(pred.path.slice(1));
  const T = closes.length;
  // 雙股 PK：對手從同一個高度出發，過了今天也照自己的 AI 推演往下走
  let rival = null;
  if (data.rival) {
    const rc = data.rival.closes, k = closes[0] / rc[0];
    const rp = predict(pts.map((p, i) => ({ t: p.t, c: rc[i] })), HORIZON);
    rival = { ...data.rival, norm: rc.concat(rp.path.slice(1)).map((c) => c * k), pax: [ui.pax, ui.moon ? '🚀' : ''].includes('🐸') ? '🐧' : '🐸' };
  }
  const every = rival ? closes.concat(rival.norm) : closes;
  const lo = Math.min(...every), hi = Math.max(...every);
  const yOf = (p) => TOP + (1 - (p - lo) / (hi - lo || 1)) * RANGE;
  const dx = clamp(Math.round(2600 / N), 6, 16); // 每個交易日的寬度：拉長一點，坡度才不會太陡
  const X0 = PAD + LEADPX;
  const Xend = X0 + (T - 1) * dx;
  const Xtoday = X0 + (N - 1) * dx;
  const worldW = Xend + TAILPX + PAD;
  const weekly = data.interval === '1wk';

  const times = pts.map((p) => p.t);
  let t = times[N - 1];
  for (let j = 0; j < HORIZON; j++) {
    do { t += weekly ? 7 * 86400 : 86400; } while (!weekly && [0, 6].includes(tpe(t).getUTCDay()));
    times.push(t);
  }

  // 每一像素欄的軌道高度（Catmull-Rom 平滑）
  const r = Math.max(2, Math.round(dx * 0.7));
  const railOf = (prices) => {
    const dayY = prices.map(yOf);
    const ys = new Float32Array(worldW);
    for (let x = 0; x < worldW; x++) {
      if (x <= X0) { ys[x] = dayY[0]; continue; }
      if (x >= Xend) { ys[x] = dayY[T - 1]; continue; }
      const u = (x - X0) / dx, i = Math.floor(u), f = u - i;
      const p0 = dayY[Math.max(0, i - 1)], p1 = dayY[i], p2 = dayY[Math.min(T - 1, i + 1)], p3 = dayY[Math.min(T - 1, i + 2)];
      ys[x] = 0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f);
    }
    // 平滑兩次（移動平均），把單日尖刺磨圓，避免太陡、車子抖動
    for (let pass = 0; pass < 2; pass++) {
      const src = ys.slice();
      for (let x = X0 + 1; x < Xend; x++) {
        let sum = 0, n = 0;
        for (let k = -r; k <= r; k++) { sum += src[clamp(x + k, X0, Xend)]; n++; }
        ys[x] = sum / n;
      }
    }
    return ys;
  };
  const ys = railOf(closes);
  if (rival) rival.ys = railOf(rival.norm);
  const S = new Float64Array(worldW);
  for (let x = 1; x < worldW; x++) S[x] = S[x - 1] + Math.hypot(1, ys[x] - ys[x - 1]) * MPP;

  track = {
    data, pred, N, T, closes, times, lo, hi, dx, X0, Xend, Xtoday, worldW, ys, S, weekly, yOf, rival,
    sStart: S[PAD + 24], sEnd: S[Xend], sStop: S[worldW - PAD - 20], map: mapFor(data),
  };
  track.canvas = renderWorld(track);
  return track;
}

function xAtS(s) {
  const S = track.S;
  let a = 0, b = S.length - 1;
  if (s <= 0) return 0;
  if (s >= S[b]) return b;
  while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= s) a = m; else b = m; }
  return a + (s - S[a]) / (S[b] - S[a] || 1);
}
function yAtX(x) {
  const ys = track.ys, i = clamp(Math.floor(x), 0, ys.length - 2), f = x - i;
  return ys[i] + (ys[i + 1] - ys[i]) * f;
}
const dayAtX = (x) => (x - track.X0) / track.dx;

// 靜態世界預先畫在一張長畫布上
function renderWorld(tr) {
  const scene = SCENES[tr.map];
  const th = { ...TH() };
  if (scene.ground) [th.grass, th.grass2, th.dirt, th.dirt2] = scene.ground[theme];
  const c = document.createElement('canvas');
  c.width = tr.worldW; c.height = LH;
  const g = c.getContext('2d');
  const { N, T, closes, dx, X0, Xtoday, Xend, worldW, ys, times, pred, yOf, weekly } = tr;
  const rnd = seeded(tr.data.code.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));
  const cUp = hex(UP), cDown = hex(DOWN), cFlat = hex(th.flat), cAI = hex('#b57bff');
  const chgOf = (d) => (d <= 0 ? 0 : closes[d] / closes[d - 1] - 1);

  // 成交量城市：每個交易日一棟樓
  const vols = tr.data.points.map((p) => p.v || 0);
  const maxV = Math.max(...vols) || 1;
  const iMaxV = vols.indexOf(maxV);
  const dark = theme === 'dark';
  let skip = 0, lastTop = null;
  const worldSpots = [];
  let billboardDone = false;
  for (let i = 0; i < N; i++) {
    const w = Math.max(3, dx - 1);
    const bx = X0 + i * dx - Math.floor(w / 2);
    const h = Math.round(8 + Math.sqrt(vols[i] / maxV) * 58);
    const top = GROUND - h;
    const r = chgOf(i);
    if (skip) { skip--; continue; }
    // 成交量最大那天是地標，其餘依地圖蓋房子或種樹
    if (i === iMaxV) { scene.peak(g, X0 + i * dx, GROUND, h + 22, dark); lastTop = null; continue; }
    if (scene.day) {
      const cx = X0 + i * dx;
      scene.day(g, { cx, bx, base: GROUND, w, h, tip: r >= 0 ? UP : DOWN, rnd, dark, last: lastTop });
      lastTop = [cx, top];
      if (!billboardDone && h > 44 && i > N * 0.15) { billboardDone = true; worldSpots.push(drawBillboard(g, cx - 18, top - 4)); }
      continue;
    }
    const kind = rnd();
    if (h < 26 && kind < 0.09 && i + 2 < N && i + 2 !== iMaxV && i + 1 !== iMaxV) {
      drawTemple(g, bx, GROUND, dx * 3 - 1);
      worldSpots.push({ x: bx - 3, y: GROUND - 23, w: dx * 3 + 6, h: 23, ...LINKS.temple });
      skip = 2; lastTop = null; continue;
    }
    if (h < 30 && kind < 0.2) { drawStore(g, bx, GROUND, w, Math.max(10, h)); lastTop = null; continue; }
    const [hh, ss, ll] = th.bld;
    g.fillStyle = `hsl(${(hh * 360 + (rnd() - 0.5) * 18) | 0} ${ss * 100}% ${((ll + (rnd() - 0.5) * 0.06) * 100).toFixed(1)}%)`;
    g.fillRect(bx, top, w, h);
    g.fillStyle = rgb(mix(hex(th.roof), r >= 0 ? cUp : cDown, theme === 'dark' ? 0.35 : 0.45));
    g.fillRect(bx, top, w, 1);
    for (let wy = top + 3; wy < GROUND - 3; wy += 3)
      for (let wx = bx + 1; wx < bx + w - 1; wx += 2)
        if (rnd() < 0.38) { g.fillStyle = th.win[(rnd() * th.win.length) | 0]; g.fillRect(wx, wy, 1, 1); }
    if (!billboardDone && h > 44 && i > N * 0.15 && w * 4 >= 30) {
      billboardDone = true;
      worldSpots.push(drawBillboard(g, bx + (w >> 1) - 18, top));
    } else if (rnd() < 0.08 && h > 40) { g.fillStyle = '#ff4757'; g.fillRect(bx + (w >> 1), top - 4, 1, 4); }
    else if (rnd() < 0.06 && w >= 5) drawBoba(g, bx + (w >> 1) - 2, top);
    if (lastTop && rnd() < 0.12) drawLanterns(g, lastTop[0], lastTop[1] + 2, bx + 1, top + 2);
    lastTop = [bx + w - 1, top];
  }

  // 支架（AI 段沒有——未來本來就沒有根據）
  const posts = [];
  for (let x = PAD + 8; x <= Xtoday; x += 14) posts.push(x);
  g.fillStyle = th.brace;
  for (let k = 0; k < posts.length - 1; k++) {
    const a = posts[k], b = posts[k + 1];
    const top = Math.max(ys[a], ys[b]) + 6;
    for (let y = top; y < GROUND - 4; y += 14) {
      pxLine(g, a, y, b, Math.min(GROUND - 1, y + 14));
      pxLine(g, b, y, a, Math.min(GROUND - 1, y + 14));
    }
  }
  g.fillStyle = th.support;
  for (const x of posts) g.fillRect(x, Math.round(ys[x]) + 3, 2, GROUND - Math.round(ys[x]) - 3);

  // AI 機率布幕（p10~p90，網點）
  g.fillStyle = 'rgba(181,123,255,.55)';
  for (let x = Xtoday; x <= Xend; x++) {
    const j = (x - Xtoday) / dx, i = Math.floor(j), f = j - i;
    const at = (arr) => arr[Math.min(i, HORIZON)] + (arr[Math.min(i + 1, HORIZON)] - arr[Math.min(i, HORIZON)]) * f;
    const y1 = clamp(Math.round(yOf(at(pred.bands.p90))), 4, GROUND - 2), y2 = clamp(Math.round(yOf(at(pred.bands.p10))), 4, GROUND - 2);
    for (let y = y1; y <= y2; y++) if (((x + y) & 1) === 0) g.fillRect(x, y, 1, 1);
  }

  // PK 對手的路線：藍色虛線
  if (tr.rival) {
    let p = Math.round(tr.rival.ys[X0]);
    for (let x = X0; x <= Xend; x++) {
      const y = Math.round(tr.rival.ys[x]);
      g.fillStyle = x > Xtoday ? 'rgba(56,182,255,.45)' : dark ? '#4cc9ff' : '#0a7fd1';
      if (x % 6 < 4) g.fillRect(x, Math.min(p, y), 1, Math.abs(p - y) + 2);
      p = y;
    }
  }

  // 軌道：紅漲綠跌、AI 段紫色
  let prev = Math.round(ys[PAD]);
  for (let x = PAD; x < worldW - PAD; x++) {
    const y = Math.round(ys[x]);
    let col;
    if (x > Xtoday && x <= Xend) col = cAI;
    else if (x <= X0 || x > Xend) col = cFlat;
    else {
      const d = clamp(Math.ceil((x - X0) / dx), 0, N - 1);
      const r = chgOf(d);
      col = mix(cFlat, r >= 0 ? cUp : cDown, clamp(Math.abs(r) / (weekly ? 0.05 : 0.025), 0.25, 1));
    }
    const a = Math.min(prev, y), b = Math.max(prev, y);
    g.fillStyle = rgb(col);
    g.fillRect(x, a, 1, b - a + 2);
    g.fillStyle = rgb(mix(col, [255, 255, 255], 0.45));
    g.fillRect(x, y, 1, 1);
    if (x % 3 === 0) { g.fillStyle = th.tie; g.fillRect(x, y + 2, 1, 2); }
    prev = y;
  }

  // 地面：人行道、馬路、日期尺
  g.fillStyle = th.dirt; g.fillRect(0, GROUND, worldW, LH - GROUND);
  g.fillStyle = th.dirt2;
  for (let y = GROUND + 14; y < LH; y += 3) for (let x = (y * 7) % 5; x < worldW; x += 5) g.fillRect(x, y, 1, 1);
  g.fillStyle = th.grass; g.fillRect(0, GROUND, worldW, 2);
  if (scene.road !== false) {
    g.fillStyle = dark ? '#2c2f40' : '#6d7385'; g.fillRect(0, GROUND + 2, worldW, 10);
    g.fillStyle = dark ? '#d8c070' : '#ffffff';
    for (let x = 0; x < worldW; x += 8) g.fillRect(x, GROUND + 7, 4, 1);
    g.fillStyle = dark ? '#555a70' : '#b7bccb'; g.fillRect(0, GROUND + 12, worldW, 1);
  } else for (let x = 12; x < worldW; x += 34 + (x % 23)) { // 月球坑洞
    g.fillStyle = th.dirt2; g.fillRect(x, GROUND + 5 + (x % 4), 11, 3);
    g.fillStyle = th.grass2; g.fillRect(x + 1, GROUND + 4 + (x % 4), 9, 1);
  }
  g.fillStyle = th.grass2;
  for (let x = 0; x < worldW; x += 3) g.fillRect(x, GROUND - ((x * 13) % 7 === 0 ? 1 : 0), 1, 2);
  // 彩蛋：扭蛋機、停車場（可以點）
  tr.spots = [drawGacha(g, PAD + 34, GROUND), drawGacha(g, Xend + 64, GROUND), ...worldSpots];
  for (let x = X0 + 520; x < Xtoday; x += 1100) tr.spots.push(drawParking(g, x, GROUND));
  for (let x = X0 + 260; x < Xtoday; x += 900) tr.spots.push(drawNoodle(g, x, GROUND));
  tr.spots.push(drawGas(g, Math.round(X0 + (Xtoday - X0) * 0.55), GROUND));
  let lastKey = '', lastLabelX = -999;
  for (let i = 0; i < T; i++) {
    const d = tpe(times[i]);
    const key = tr.data.mystery ? Math.floor(i / 20) : weekly ? `${d.getUTCFullYear()}-${Math.floor(d.getUTCMonth() / 3)}` : `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
    if (key === lastKey) continue;
    lastKey = key;
    const x = X0 + i * dx;
    const col = i >= N ? '#b57bff' : th.label;
    g.fillStyle = col;
    g.fillRect(x, GROUND + 13, 1, 2);
    const txt = tr.data.mystery ? `D${i + 1}` : `${String(d.getUTCFullYear()).slice(2)}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    if (x - lastLabelX > textWidth(txt) + 6) { drawText(g, txt, x + 2, GROUND + 15, col); lastLabelX = x; }
  }

  // 起點站
  const sy = Math.round(ys[PAD + 20]);
  g.fillStyle = th.support;
  g.fillRect(PAD, sy + 3, X0 - PAD - 4, 3);
  for (const x of [PAD + 2, X0 - 10]) g.fillRect(x, sy - 22, 2, 22);
  g.fillStyle = '#ffb020'; g.fillRect(PAD - 2, sy - 24, X0 - PAD - 4, 3);
  g.fillStyle = '#e83b4e'; for (let x = PAD; x < X0 - 8; x += 6) g.fillRect(x, sy - 21, 3, 2);
  drawText(g, 'START', PAD + 14, sy - 32, th.label, 1, th.labelShadow);

  // 終點旗
  const gx = Xend + 46, gy = Math.round(ys[gx]);
  g.fillStyle = th.support; g.fillRect(gx, gy - 26, 1, 26);
  for (let r = 0; r < 4; r++) for (let q = 0; q < 6; q++) { g.fillStyle = (r + q) % 2 ? '#111' : '#fff'; g.fillRect(gx + 1 + q * 2, gy - 26 + r * 2, 2, 2); }
  drawText(g, 'GOAL', gx - 6, gy - 34, th.label, 1, th.labelShadow);

  // NOW 拱門
  const ny = Math.round(ys[Xtoday]);
  g.fillStyle = '#b57bff';
  g.fillRect(Xtoday - 6, ny - 18, 1, 22); g.fillRect(Xtoday + 6, ny - 18, 1, 22);
  g.fillRect(Xtoday - 6, ny - 19, 13, 2);
  g.fillStyle = '#e3d0ff'; g.fillRect(Xtoday - 5, ny - 18, 11, 1);
  drawText(g, 'NOW', Xtoday - 5, ny - 27, '#b57bff', 1, th.labelShadow);
  drawText(g, 'AI', Xtoday + 12, ny - 27, '#b57bff', 1, th.labelShadow);

  // HI / LO 旗子
  const real = closes.slice(0, N);
  const iMax = real.indexOf(Math.max(...real)), iMin = real.indexOf(Math.min(...real));
  const flag = (i, color, txt) => {
    const x = X0 + i * dx, y = Math.round(ys[x]);
    g.fillStyle = th.support; g.fillRect(x, y - 14, 1, 12);
    g.fillStyle = color; g.fillRect(x + 1, y - 14, 6, 4);
    const tw = textWidth(txt);
    drawText(g, txt, clamp(x - tw / 2, PAD, worldW - PAD - tw), y - 22, color, 1, th.labelShadow);
  };
  flag(iMax, UP, `HI ${fmtPx(real[iMax])}`);
  if (iMin !== iMax) flag(iMin, DOWN, `LO ${fmtPx(real[iMin])}`);
  return c;
}

// ---------- 天空、背景 ----------
const sky = { top: hex(THEMES[theme].sky.base[0]), bot: hex(THEMES[theme].sky.base[1]) };

const bgSpots = {};
function drawSky(dt, camX, time) {
  const th = TH();
  let key = 'base';
  if (mode === 'ride' && ride && ride.day > 0) {
    if (ride.inFuture) key = 'ai';
    else {
      const d = Math.min(ride.day, track.N - 1), back = Math.max(0, d - 10);
      const r = track.closes[d] / track.closes[back] - 1;
      key = Math.abs(r) < 0.02 ? 'base' : r > 0 ? 'up' : 'down';
    }
  }
  music.setMood(key === 'base' ? 'calm' : key);
  const k = Math.min(1, dt * 1.2);
  const scene = sceneOf(), tone = key === 'base' && scene.sky ? scene.sky[theme] : th.sky[key];
  sky.top = mix(sky.top, hex(tone[0]), k);
  sky.bot = mix(sky.bot, hex(tone[1]), k);
  let ticker = 'STOCKCOASTER  TW STOCKS';
  if (track) {
    const d = clamp(ride ? ride.day : track.N - 1, 0, track.T - 1);
    const p = track.closes[d], r = d > 0 ? p / track.closes[d - 1] - 1 : 0;
    ticker = `${track.data.code}  ${fmtPx(p)}  ${r >= 0 ? '+' : ''}${(r * 100).toFixed(2)}%`;
  }
  bgSpots.blimp = drawBackground(ctx, { W, offY, GROUND, camX, time, dt, theme, top: sky.top, bot: sky.bot, ticker, scene });
}

// ---------- 粒子：煙火、金幣、雨、速度線 ----------
const parts = [];
function firework(wx, wy) {
  const hue = Math.random() < 0.6 ? Math.random() * 40 : Math.random() * 360;
  for (let i = 0; i < 70; i++) {
    const a = Math.random() * Math.PI * 2, sp = 20 + Math.random() * 45;
    parts.push({ x: wx, y: wy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 1.2 + Math.random() * 0.6, col: `hsl(${(hue + Math.random() * 30) | 0} 100% ${(55 + Math.random() * 20) | 0}%)`, g: 30 });
  }
}
function coins(wx, wy) {
  for (let i = 0; i < 6; i++) parts.push({ x: wx, y: wy, vx: (Math.random() - 0.5) * 40, vy: -50 - Math.random() * 30, life: 0, max: 1.2, col: '#ffd23f', g: 120, coin: true });
}
function updateParts(dt, camX) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life += dt;
    p.vy += p.g * dt; p.vx *= 0.99;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.life > p.max) { parts.splice(i, 1); continue; }
    const sx = Math.round(p.x - camX), sy = Math.round(p.y + offY);
    if (p.coin) {
      const w = Math.abs(Math.sin(p.life * 12)) > 0.5 ? 3 : 1;
      ctx.fillStyle = '#b37a00'; ctx.fillRect(sx - (w >> 1), sy, w, 4);
      ctx.fillStyle = p.col; ctx.fillRect(sx - (w >> 1), sy, w, 3);
    } else if (p.life < p.max * 0.8 || Math.random() < 0.5) {
      ctx.fillStyle = p.col;
      const sz = p.life < 0.3 ? 2 : 1;
      ctx.fillRect(sx, sy, sz, sz);
    }
  }
}
const drops = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random() }));
let rainAmt = 0;
function drawRain(dt, strength) {
  rainAmt += (strength - rainAmt) * Math.min(1, dt * 1.5);
  if (rainAmt < 0.03) return;
  ctx.fillStyle = theme === 'dark' ? 'rgba(160,190,255,.7)' : 'rgba(60,110,200,.55)';
  const n = Math.floor(drops.length * rainAmt);
  for (let i = 0; i < n; i++) {
    const d = drops[i];
    d.y += dt * 1.4; d.x -= dt * 0.12;
    if (d.y > 1) { d.y -= 1; d.x = Math.random(); }
    if (d.x < 0) d.x += 1;
    ctx.fillRect((d.x * W) | 0, (d.y * Hc) | 0, 1, 3);
  }
}
function speedLines(v) {
  if (v < 20 || ride.paused) return;
  ctx.fillStyle = theme === 'dark' ? 'rgba(255,255,255,.35)' : 'rgba(40,60,120,.22)';
  const n = Math.floor((v - 20) / 3);
  for (let i = 0; i < n; i++) ctx.fillRect((Math.random() * W) | 0, (Math.random() * (offY + GROUND)) | 0, 8 + ((Math.random() * 18) | 0), 1);
}

// ---------- 列車 ----------
const carAng = Array(12).fill(0);
const carGap = () => (ride?.run && ride.cars.length > 6 ? 8 : 9.5); // 每節車廂隔幾公尺
// 長列車發車時，後面幾節還在月台外面：補一段鐵軌
function drawSiding(camX) {
  const y = Math.round(track.ys[260] + offY), end = PAD - camX;
  ctx.fillStyle = TH().support;
  for (let x = end - 8; x > -14; x -= 14) ctx.fillRect(x, y + 3, 2, offY + GROUND - y - 3);
  ctx.fillStyle = TH().flat;
  ctx.fillRect(0, y, Math.max(0, end), 2);
}
function drawTrain(camX) {
  const s = ride ? ride.s : track.sStart;
  const me = ui.moon ? '🚀' : ui.pax;
  const cars = ride ? ride.cars : [me, me, me];
  if (track.rival && !ride?.outro) { // PK 對手：同一天、自己的高度
    const x = xAtS(s), xi = clamp(Math.round(x), 6, track.worldW - 7), g = track.rival.ys;
    const px = Math.round(x - camX), py = Math.round(g[xi] + offY);
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.translate(px, py);
    ctx.rotate(Math.atan2(g[xi + 6] - g[xi - 6], 12));
    ctx.drawImage(carSprite(track.rival.pax, true), -7, -15);
    ctx.restore();
    if (Math.abs(g[xi] - track.ys[xi]) > 18) drawText(ctx, track.rival.code, px - (textWidth(track.rival.code) >> 1), py + 5, theme === 'dark' ? '#4cc9ff' : '#0a6ab0', 1, TH().labelShadow);
  }
  const run = ride?.run, gap = carGap();
  if (run && camX < PAD) drawSiding(camX);
  for (let k = cars.length - 1; k >= 0; k--) {
    const pax = run ? (run.gone.has(k) ? '' : cars[k]) : k === 0 ? me : cars[k];
    const x = xAtS(Math.max(0, s - k * gap));
    const xi = Math.round(x);
    const ang = Math.atan2(track.ys[Math.min(xi + 6, track.worldW - 1)] - track.ys[Math.max(xi - 6, 0)], 12);
    carAng[k] += (ang - carAng[k]) * 0.25; // 角度緩動，不會一格一格抖
    const q = carAng[k];
    const jh = ride ? Math.round(ride.jumpH) : 0;
    if (ride && ride.inv > 0 && Math.floor(ride.inv * 10) % 2) continue; // 受傷閃爍
    const off = outroOffset(k);
    const px = Math.round(x - camX + (off ? off.dx : 0)), py = Math.round(yAtX(x) + offY + (off ? off.dy : 0)) - jh;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(q + (off ? off.rot : 0));
    ctx.drawImage(carSprite(pax, k === 0), -7, -15);
    ctx.restore();
    if (run) run.pos[k] = { x: px, y: py };
    else if (k === 0) drawBubble(px, py - 27);
  }
}
function drawBubble(x, y) {
  if (!ride || !ride.bubble) return;
  const txt = ride.bubble;
  const w = textWidth(txt) + 4;
  ctx.fillStyle = '#111';
  ctx.fillRect(x - (w >> 1) - 1, y - 1, w + 2, 9);
  ctx.fillStyle = '#fff';
  ctx.fillRect(x - (w >> 1), y, w, 7);
  ctx.fillRect(x - 1, y + 7, 2, 2);
  const col = txt === '$' ? '#d18a00' : txt === '?' ? '#8a4dff' : txt.includes('!') ? '#e83b4e' : '#333';
  drawText(ctx, txt, x - (w >> 1) + 2, y + 1, col);
}

// ---------- 小地圖 ----------
const mm = $('minimap'), mctx = mm.getContext('2d');
function drawMinimap() {
  const Wm = mm.width, Hm = mm.height;
  mctx.clearRect(0, 0, Wm, Hm);
  const { closes, N, T, lo, hi } = track;
  const y = (p) => Math.round(2 + (1 - (p - lo) / (hi - lo || 1)) * (Hm - 5));
  if (track.rival) {
    mctx.fillStyle = theme === 'dark' ? '#4cc9ff' : '#0a7fd1';
    for (let x = 0; x < Wm; x++) mctx.fillRect(x, y(track.rival.norm[Math.min(T - 1, Math.round((x / (Wm - 1)) * (T - 1)))]), 1, 1);
  }
  let py = y(closes[0]);
  for (let x = 0; x < Wm; x++) {
    const i = Math.min(T - 1, Math.round((x / (Wm - 1)) * (T - 1)));
    const yy = y(closes[i]);
    const r = i > 0 ? closes[i] - closes[i - 1] : 0;
    mctx.fillStyle = i >= N ? '#b57bff' : r >= 0 ? UP : DOWN;
    mctx.fillRect(x, Math.min(py, yy), 1, Math.abs(py - yy) + 1);
    py = yy;
  }
  const d = clamp(dayAtX(xAtS(ride.s)), 0, T - 1);
  const cx = Math.round((d / (T - 1)) * (Wm - 1));
  mctx.fillStyle = theme === 'dark' ? 'rgba(255,255,255,.8)' : 'rgba(0,0,0,.6)';
  mctx.fillRect(cx, 0, 1, Hm);
  mctx.fillStyle = '#ffb020';
  mctx.fillRect(cx - 1, y(closes[Math.round(d)]) - 1, 3, 3);
  if (mmHover >= 0 && mode === 'ride') { // 滑過時顯示日期
    const hx = Math.round((mmHover / (T - 1)) * (Wm - 1));
    mctx.fillStyle = 'rgba(255,176,32,.55)';
    mctx.fillRect(hx, 0, 1, Hm);
    const label = mmHover >= N ? 'AI' : masked() ? `D${mmHover + 1}` : (() => { const t = new Date(track.times[mmHover] * 1000 + 8 * 3600e3); return `${t.getUTCFullYear()}/${t.getUTCMonth() + 1}/${t.getUTCDate()}`; })();
    const tw = textWidth(label) + 3, lx = clamp(hx + 3, 0, Wm - tw);
    mctx.fillStyle = 'rgba(20,22,51,.85)';
    mctx.fillRect(lx, 0, tw, 7);
    drawText(mctx, label, lx + 2, 1, '#ffffff');
  }
}

// ---------- 選單 ----------
function spriteURL(p) {
  const c = document.createElement('canvas');
  c.width = 14; c.height = 15;
  c.getContext('2d').drawImage(carSprite(p, true), 0, 0);
  return c.toDataURL();
}
// 輸入框可以填代號，也可以填名稱（台積電、輝達、AAPL、brk.b 都行）
function toCode(v) {
  v = v.trim();
  const code = v.toUpperCase().split(/\s/)[0].replace('.', '-');
  if (NAMES[code]) return code;
  const all = Object.entries(NAMES), hit = all.find(([, n]) => n === v) || all.find(([, n]) => n.toUpperCase() === v.toUpperCase()) || (v.length > 1 && all.find(([, n]) => n.startsWith(v)));
  return hit ? hit[0] : code;
}
const isPreset = (code) => PRESETS.concat(US_PRESETS).some((p) => p.code === code);
let market = '', rideList = [];
// 台股、美股各有自己的熱門、PK、名場面清單；跟著目前選的股票走
function setMarket(m) {
  if (market === m) return;
  market = m;
  [...$('marketSeg').children].forEach((b) => b.classList.toggle('on', b.dataset.v === m));
  $('codeInput').placeholder = m === 'us' ? L('輸入代號或名稱，例如 AMD、好市多', 'Ticker or name, e.g. AMD, Costco') : L('輸入代號或名稱，例如 2603、00878', 'Ticker or name, e.g. 2603, MediaTek');
  renderPresets(); renderDuels(); renderRides();
}
function renderPresets() {
  const chips = $('presetChips');
  chips.innerHTML = '';
  (market === 'us' ? US_PRESETS : PRESETS).forEach((p) => {
    const b = document.createElement('button');
    b.className = 'chip' + (p.code === ui.code ? ' on' : '');
    b.innerHTML = `${p.name} <small>${p.code}${p.tag ? ' · ' + p.tag : ''}</small>`;
    b.onclick = () => {
      if ([...$('rideChips').children].some((x) => x.classList.contains('on'))) { // 從名場面切回一般路線：期間回到 1 年
        ui.range = '1y';
        [...$('rangeSeg').children].forEach((x) => x.classList.toggle('on', x.dataset.v === '1y'));
        $('dateRow').classList.add('hidden');
      }
      ui.code = p.code; $('codeInput').value = '';
      if (ui.vs === ui.code) setVs('');
      syncChips(); preview();
    };
    b.dataset.code = p.code;
    chips.appendChild(b);
  });
}
// 經典名場面：一鍵套用代號 + 固定期間
function renderRides() {
  const box = $('rideChips');
  box.innerHTML = '';
  rideList.filter((r) => isUS(r.code) === (market === 'us')).forEach((r) => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.dataset.ride = `${r.code}|${r.start}|${r.end}`;
    b.textContent = `${r.emoji} ${r.short}`;
    b.title = `${r.code}　${r.start} → ${r.end}`;
    b.onclick = () => { pickPeriod(r); preview(); };
    box.appendChild(b);
  });
}
// 雙股 PK：快速組合
function renderDuels() {
  $('duelChips').innerHTML = '';
  (market === 'us' ? US_DUELS : DUELS).forEach(([a, b, label]) => {
    const el = document.createElement('button');
    el.className = 'chip';
    el.dataset.duel = `${a}|${b}`;
    el.textContent = label;
    el.onclick = () => {
      if (el.classList.contains('on')) setVs('');
      else { ui.code = a; $('codeInput').value = isPreset(a) ? '' : a; setVs(b); }
      syncChips(); preview();
    };
    $('duelChips').appendChild(el);
  });
}
function buildMenu() {
  setMarket(isUS(ui.code) || isUS(ui.vs || '') ? 'us' : 'tw'); // 台美 PK 收在美股清單
  seg('marketSeg', (m) => { // 切市場：直接換到那邊的第一檔，期間回到 1 年
    if (m === market) return;
    setMarket(m);
    $('presetChips').firstElementChild.click();
  });
  loadRides().then((list) => { rideList = list; renderRides(); syncChips(); }).catch(() => {});
  const dl = $('codeList');
  const fill = () => {
    dl.innerHTML = '';
    Object.entries(NAMES).forEach(([c, n]) => { const o = document.createElement('option'); o.value = c; o.label = n; dl.appendChild(o); });
  };
  fill();
  loadNames().then((j) => { NAMES = { ...j, ...KNOWN }; fill(); });
  $('codeInput').addEventListener('change', (e) => {
    if (!e.target.value.trim()) return;
    const code = toCode(e.target.value);
    if (!CODE_RE.test(code)) { $('menuMsg').textContent = L(`😵 找不到「${e.target.value.trim()}」，改填代號試試，例如 2330、NVDA`, `😵 No match for "${e.target.value.trim()}". Try a ticker such as 2330 or NVDA`); return; }
    ui.code = code;
    e.target.value = code;
    if (ui.vs === ui.code) setVs('');
    syncChips(); preview();
  });
  $('vsInput').addEventListener('change', (e) => {
    const v = e.target.value.trim() && toCode(e.target.value);
    if (v && !CODE_RE.test(v)) { $('menuMsg').textContent = L(`😵 找不到「${e.target.value.trim()}」，改填代號試試，例如 0056、NVDA`, `😵 No match for "${e.target.value.trim()}". Try a ticker such as 0056 or NVDA`); return; }
    if (v && v === ui.code) { $('menuMsg').textContent = L('😵 自己跟自己比沒有輸贏，換一檔當對手', '😵 A stock cannot race itself. Pick another rival'); e.target.value = ui.vs; return; }
    setVs(v); syncChips(); preview();
  });
  $('vsClear').onclick = () => { setVs(''); syncChips(); preview(); };
  setVs(ui.vs);
  const pax = $('paxSeg');
  PAX.forEach((p) => {
    const b = document.createElement('button');
    b.dataset.v = p;
    b.innerHTML = `<img src="${spriteURL(p)}" alt="${p}">`;
    if (p === ui.pax) b.classList.add('on');
    pax.appendChild(b);
  });
  seg('paxSeg', (v) => { ui.pax = v; drawLogo(); });
  try { const m = localStorage.getItem('stockcoaster.map'); if (SCENES[m]) ui.map = m; } catch { /* 無痕模式 */ }
  for (const [k, ico, name] of [['auto', '🎲', L('自動', 'Auto')], ...Object.entries(SCENES).map(([k, s]) => [k, s.ico, L(...s.name)])]) {
    const b = document.createElement('button');
    b.dataset.v = k; b.type = 'button';
    b.textContent = `${ico} ${name}`;
    b.classList.toggle('on', k === ui.map);
    $('mapSeg').appendChild(b);
  }
  seg('mapSeg', (v) => {
    ui.map = v;
    try { localStorage.setItem('stockcoaster.map', v); } catch { /* 無痕模式 */ }
    remap();
  });
  seg('rangeSeg', (v) => {
    ui.range = v;
    $('dateRow').classList.toggle('hidden', v !== 'custom');
    syncChips();
    if (v !== 'custom') return preview();
    if (!ui.start) { const d = resolveDates({ range: '1y' }); ui.start = d.start; ui.end = d.end; }
    $('dateStart').value = ui.start; $('dateEnd').value = ui.end;
  });
  const today = resolveDates({ range: '1y' }).end;
  $('dateStart').max = today; $('dateEnd').max = today;
  $('dateApply').onclick = () => {
    const a = $('dateStart').value, b = $('dateEnd').value;
    if (!a || !b || a >= b) { $('menuMsg').textContent = L('😵 開始日期要早於結束日期', '😵 The start date must come before the end date'); return; }
    if (spanDays(a, b) < 14) { $('menuMsg').textContent = L('😵 期間太短，至少選兩週', '😵 Too short. Pick at least two weeks'); return; }
    ui.start = a; ui.end = b; syncChips(); preview();
  };
  // 套用網址帶進來的設定
  [...$('rangeSeg').children].forEach((b) => b.classList.toggle('on', b.dataset.v === ui.range));
  if (ui.range === 'custom') { $('dateRow').classList.remove('hidden'); $('dateStart').value = ui.start; $('dateEnd').value = ui.end; }
  if (!isPreset(ui.code)) $('codeInput').value = ui.code;
  seg('guessSeg', (v) => (ui.guess = v));
  seg('modeSeg', (v) => { setMode(v); if (v === 'runaway') $('runCard').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  initParty({ trip, toast, stock: () => (!track || track.key !== rangeKey() ? `${NAMES[ui.code] || ''} ${ui.code}`.trim() : track.rival ? `${track.data.zhName} vs ${track.rival.name}` : track.data.displayName), pax: () => ui.pax, sprite: spriteURL });
  if (ticket === 'bad') $('crewMsg').textContent = L('😵 這張車票壞掉了，可能連結沒複製完整。請朋友重傳一次，或自己開一班', '😵 This ticket is broken, maybe the link was cut off. Ask for it again, or start your own train');
  $('runCard').onclick = () => setMode(ui.mode === 'runaway' ? 'auto' : 'runaway');
  setMode(ui.mode);
  $('btnGo').onclick = startRide;
}
function setMode(m) {
  ui.mode = m;
  const run = m === 'runaway';
  [...$('modeSeg').children].forEach((b) => b.classList.toggle('on', b.dataset.v === m));
  $('crewBox').classList.toggle('hidden', !run);
  $('runCard').classList.toggle('on', run);
  $('runCard').setAttribute('aria-expanded', run);
  $('runCard').querySelector('.d-go').textContent = run ? L('收起', 'Close') : L('揪團', 'Invite');
  $('btnGo').textContent = run ? L('🚨 失速發車！', '🚨 Let it run!') : L('發車！', 'Ride!');
}
// 拿著車票來的人：標題寫是誰揪的；換成別檔股票就還原
const heads = ['#menu h1', '#menu .sub'].map((q) => document.querySelector(q)), headText = heads.map((h) => h.textContent);
function greet() {
  const hi = onTicket() && greeting();
  heads.forEach((h, i) => { h.textContent = hi ? [hi.title, hi.sub][i] : headText[i]; });
}
function pickPeriod(r) {
  setVs('');
  ui.code = r.code; ui.range = 'custom'; ui.start = r.start; ui.end = r.end;
  $('codeInput').value = isPreset(r.code) ? '' : r.code;
  [...$('rangeSeg').children].forEach((x) => x.classList.toggle('on', x.dataset.v === 'custom'));
  $('dateRow').classList.remove('hidden'); $('dateStart').value = r.start; $('dateEnd').value = r.end;
  syncChips();
}
function drawLogo() {
  const c = $('logoSprite').getContext('2d');
  c.clearRect(0, 0, 14, 15);
  c.drawImage(carSprite(ui.moon ? '🚀' : ui.pax, true), 0, 0);
}
function seg(id, fn) {
  $(id).addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    [...$(id).children].forEach((x) => x.classList.toggle('on', x === b));
    fn(b.dataset.v);
  });
}
// 選單上的快速 PK 組合（完整清單在 /vs/）
const DUELS = [['0050', '0056', '0050 vs 0056'], ['2330', '2317', L('台積電 vs 鴻海', 'TSMC vs Foxconn')], ['2603', '2609', L('長榮 vs 陽明', 'Evergreen vs Yang Ming')], ['00878', '00919', '00878 vs 00919']];
const US_DUELS = [['NVDA', 'AMD', L('輝達 vs 超微', 'NVIDIA vs AMD')], ['SPY', 'QQQ', 'SPY vs QQQ'], ['0050', 'VOO', '0050 vs VOO'], ['2330', 'TSM', L('台積電 vs ADR', 'TSMC vs its ADR')], ['2330', 'NVDA', L('台積電 vs 輝達', 'TSMC vs NVIDIA')], ['KO', 'PEP', L('可口可樂 vs 百事', 'Coke vs Pepsi')]];
function setVs(code) {
  ui.vs = code;
  $('vsInput').value = code;
  $('vsClear').classList.toggle('hidden', !code);
}
function syncChips() {
  const both = $('duelChips').querySelector(`[data-duel="${ui.code}|${ui.vs}"]`); // 台美 PK 收在美股清單，選了不要跳回台股
  if (!both) setMarket(isUS(ui.code) ? 'us' : 'tw');
  [...$('duelChips').children].forEach((b) => b.classList.toggle('on', b.dataset.duel === `${ui.code}|${ui.vs}`));
  const rk = ui.range === 'custom' ? `${ui.code}|${ui.start}|${ui.end}` : '';
  const onRide = [...$('rideChips').children].some((b) => b.dataset.ride === rk);
  [...$('presetChips').children].forEach((b) => b.classList.toggle('on', !onRide && b.dataset.code === ui.code));
  [...$('rideChips').children].forEach((b) => b.classList.toggle('on', b.dataset.ride === rk));
  for (const id of ['presetChips', 'duelChips', 'rideChips']) { // 手機版是橫向捲動的一排：把選到的那顆捲進來
    const box = $(id), on = box.querySelector('.on');
    if (on && box.scrollWidth > box.clientWidth) box.scrollLeft = on.offsetLeft - box.offsetLeft - 24;
  }
}

async function preview() {
  const tok = ++previewToken;
  $('menuMsg').textContent = L(`正在鋪 ${ui.code}${ui.vs ? ' 和 ' + ui.vs : ''} 的軌道…`, `Laying track for ${ui.code}${ui.vs ? ' and ' + ui.vs : ''}…`);
  try {
    const q = { range: ui.range, start: ui.start, end: ui.end };
    const d = await (ui.vs ? loadPair(ui.code, ui.vs, q) : loadStock(ui.code, q));
    if (tok !== previewToken) return null;
    buildTrack(d);
    track.key = rangeKey();
    syncPreviewURL(d);
    syncLang();
    refreshLink();
    greet();
    const r = d.points[d.points.length - 1].c / d.points[0].c - 1;
    const len = L(`${d.points.length} ${d.interval === '1wk' ? '週' : '個交易日'}`, n(d.points.length, d.interval === '1wk' ? 'week' : 'trading day'));
    const old = d.stale ? L(`　⏳ 資料源忙線，先用 ${d.stale} 的資料`, ` ⏳ Source is busy, showing data up to ${d.stale}`) : d.simulated ? L('　⚠️ 本機連不到資料源，這是模擬軌道', ' ⚠️ No data source, this track is simulated') : '';
    if (d.rival) {
      $('menuMsg').innerHTML = L(`⚔️ ${d.zhName} vs ${d.rival.name}：${len}，含股利一起算${d.fx ? '，各用自己的幣別' : ''}。發車後揭曉${d.rival.late ? `（${d.rival.late}比較晚上市，從 ${fmtDate(d.points[0].t)} 開始比）` : ''}`,
        `⚔️ ${d.zhName} vs ${d.rival.name}: ${len}, dividends included${d.fx ? ', each in its own currency' : ''}. Ride to find out who wins${d.rival.late ? ` (${d.rival.late} listed later, so the race starts ${fmtDate(d.points[0].t)})` : ''}`) + old;
    } else $('menuMsg').innerHTML = `${d.displayName}${L('：', ': ')}${len}${L('，期間', ',')} <span class="${cls(r)}">${fmtPct(r)}</span>${old}`;
    return track;
  } catch (e) {
    if (tok === previewToken) $('menuMsg').textContent = '😵 ' + e.message;
    return null;
  }
}

// ---------- 成就 / 提示 ----------
function toast(ico, title, sub) {
  const t = document.createElement('div');
  t.className = 'toast glass';
  t.innerHTML = `<span class="gicon">${ico}</span><div><b>${title}</b><small>${sub}</small></div>`;
  $('toasts').appendChild(t);
  while ($('toasts').children.length > 3) $('toasts').firstElementChild.remove();
  setTimeout(() => t.remove(), 4000);
}
function unlock(id) {
  const a = store.unlock(id);
  if (!a) return;
  ride?.newAch.push(a);
  sfx.chime();
  if (!document.body.classList.contains('summary-open')) toast(a.ico, L(`成就解鎖：${a.name}`, `Achievement: ${a.name}`), a.desc); // 結算面板開著時不跳，免得蓋住內容
  renderAch();
}
function renderAch() {
  $('achCount').textContent = `${store.count()}/${ACHIEVEMENTS.length}`;
  $('achGrid').innerHTML = ACHIEVEMENTS.map((a) => {
    const got = store.has(a.id);
    return `<div class="ach ${got ? 'got' : ''}"><span class="gicon">${a.ico}</span><div><b>${got || !/^[？?]/.test(a.desc) ? a.name : L('？？？', '???')}</b><small>${a.desc}</small></div></div>`;
  }).join('');
}
$('btnAch').onclick = (e) => {
  e.stopPropagation();
  const open = $('achPanel').classList.toggle('hidden') === false;
  if (open) $('oracleMini').classList.add('collapsed'); // 面板互斥，避免疊在一起
};
// 點面板外面就收起來
document.addEventListener('pointerdown', (e) => {
  if (!$('achPanel').classList.contains('hidden') && !e.target.closest('#achPanel, #btnAch')) $('achPanel').classList.add('hidden');
  if (!$('oracleMini').classList.contains('collapsed') && !e.target.closest('#oracleMini')) $('oracleMini').classList.add('collapsed');
});
$('achClose').onclick = () => $('achPanel').classList.add('hidden');
$('btnSound').onclick = () => {
  sfx.init();
  const on = sfx.toggle();
  $('btnSound').querySelector('use').setAttribute('href', on ? '#i-sound' : '#i-mute');
};
function applyTheme(t) {
  theme = t;
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('stockcoaster.theme', t); } catch { /* 隱私模式 */ }
  $('btnTheme').querySelector('use').setAttribute('href', t === 'light' ? '#i-moon' : '#i-sun');
  if (track) track.canvas = renderWorld(track);
}
$('btnTheme').onclick = () => applyTheme(theme === 'light' ? 'dark' : 'light');

// ---------- 搭乘 ----------
async function startRide() {
  sfx.init();
  $('btnGo').disabled = true;
  $('loading').classList.remove('hidden');
  $('loadingText').textContent = L(`正在鋪 ${ui.code} 的軌道…`, `Laying track for ${ui.code}…`);
  const need = !track || track.key !== rangeKey();
  const tr = need ? await preview() : track;
  $('loading').classList.add('hidden');
  $('btnGo').disabled = false;
  if (tr) beginRide();
}
// ---------- 每日神秘股 ----------
function renderDaily() {
  const p = puzzle(), s = record(p);
  $('dailyTitle').textContent = L(`每日神秘股 #${p.n}`, `Daily Mystery Stock #${p.n}`);
  $('dailySub').textContent = s.win ? L(`${marks(s)} 猜中了！連續 ${s.streak} 天，明天換新題`, `${marks(s)} Solved! ${s.streak}-day streak. New puzzle tomorrow`)
    : s.win === false ? L(`答案是${p.name}，明天再來`, `It was ${p.name}. Try again tomorrow`)
      : s.wrong.length ? L(`已猜錯 ${s.wrong.length} 次，還有 ${TRIES - s.wrong.length} 次機會`, `${s.wrong.length} wrong so far, ${TRIES - s.wrong.length} left`) : L('遮住名字的真實走勢，坐完猜是哪一檔', 'A real chart with the name hidden. Ride it, then guess the stock');
  $('dailyGo').textContent = s.win !== null ? L('看答案', 'See it') : s.wrong.length ? L('繼續猜', 'Go on') : L('開始猜', 'Play');
}
async function startDaily() {
  const p = puzzle();
  if (record(p).win !== null) { pickPeriod(p); return startRide(); } // 今天玩過了：直接坐沒遮名字的版本
  sfx.init();
  $('loading').classList.remove('hidden');
  $('loadingText').textContent = L('正在把名字遮起來…', 'Hiding the name…');
  previewToken++; // 選單上還沒載完的預覽作廢，免得蓋掉題目
  try {
    buildTrack(disguise(await loadStock(p.code, { range: 'custom', start: p.start, end: p.end }), p));
    track.key = 'daily';
    try { history.replaceState(history.state, '', new URL('daily/', APP_ROOT)); } catch { /* file:// 之類 */ }
    beginRide();
  } catch (e) { $('menuMsg').textContent = '😵 ' + e.message; }
  $('loading').classList.add('hidden');
}
function openGuess(final) {
  if (mode !== 'ride') return;
  mode = 'guess';
  sfx.silence();
  $('gpBack').classList.toggle('hidden', final);
  renderGuess();
  $('guessPanel').classList.remove('hidden');
  $('gpList').querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
}
function closeGuess() {
  if (mode !== 'guess' || $('gpBack').classList.contains('hidden')) return;
  $('guessPanel').classList.add('hidden');
  mode = 'ride';
}
function renderGuess() {
  const p = track.data.mystery, s = record(p);
  $('gpHint').textContent = hint(p, s);
  $('gpList').innerHTML = p.options.map((c) => `<button type="button" data-code="${c}" ${s.wrong.includes(c) ? 'disabled' : ''}>${s.wrong.includes(c) ? '❌ ' : ''}${NAME[c]} <small>${c}</small></button>`).join('');
}
$('dailyCard').onclick = startDaily;
$('gpBack').onclick = closeGuess;
$('gpList').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b || mode !== 'guess') return;
  const s = guess(track.data.mystery, b.dataset.code);
  if (s.win === null) { sfx.blip?.(300, 140, 0.25, 'square', 0.06); return renderGuess(); }
  track.data = { ...track.data, ...track.data.real, revealed: true };
  $('guessPanel').classList.add('hidden');
  $('hudName').textContent = track.data.displayName;
  mode = 'ending';
  startOutro(s.win ? 'fly' : 'fall');
  say(s.win ? L(`🎉 猜中了！就是${track.data.zhName}`, `🎉 You got it! It is ${track.data.zhName}`) : L(`🫠 答案是${track.data.zhName}`, `🫠 It was ${track.data.zhName}`), 2600, true);
  if (s.win) { unlock('detective'); if (s.streak >= 7) unlock('detective7'); }
  renderDaily();
};

function startMusic() { sfx.init(); music.start(); }

const onTicket = () => !!ticket?.crew && ui.range === 'custom' && ['code', 'vs', 'start', 'end'].every((k) => ui[k] === ticket[k]);
// 揪團連結要寫死起訖日，朋友哪天打開都是同一段路、同一個結局
function trip() {
  if (!track || track.key !== rangeKey()) return null;
  if (onTicket()) return { code: ticket.code, vs: ticket.vs, start: ticket.start, end: ticket.end }; // 照車票，不管資料源今天更新到哪天
  const { start, end } = track.data, last = ymd(new Date((track.times[track.N - 1] + 8 * 3600) * 1000));
  const short = spanDays(start, last) < 14 || (track.weekly && spanDays(start, last) <= 3 * 366); // 截到最後交易日會變太短，或從週線變成日線：保留原本的結束日
  return { code: track.data.code, vs: track.rival?.code || '', start, end: short ? end : last };
}
const limitGap = (chg) => !track.weekly && !track.data.us && Math.abs(chg) > 0.105; // 超過漲跌幅限制 → 除權息、減資等缺口，不算漲跌停

function beginRide() {
  const run = ui.mode === 'runaway' && !track.data.mystery ? startRun(track.closes.slice(0, track.N), limitGap, track.weekly) : null;
  ride = {
    run,
    s: track.sStart, v: 6, day: -99, paused: false, pauses: 0, t: 0,
    runMax: track.closes[0], maxDD: 0, highs: 0, screams: 0, topV: 0, maxG: 1, minG: 1,
    bestDay: 0, worstDay: 0, g: 1, scream: 0, lastSay: 0, inFuture: false, newAch: [], lastBoom: 0,
    bubble: null,
    cars: run ? run.cars : Array(3).fill(ui.moon ? '🚀' : ui.pax),
    // 遊戲模式
    game: ui.mode === 'game' && !track.data.mystery, items: ui.mode === 'game' && !track.data.mystery ? placeItems(track) : [],
    score: 0, hearts: 3, combo: 0, maxCombo: 0, lastCoin: -9, coins: 0, hits: 0, jumpH: 0, jumpV: 0, jumps: 2, inv: 0,
  };
  mode = 'ride';
  resize();
  music.setRate(1);
  $('alarm').classList.add('hidden');
  $('crewCard').classList.toggle('hidden', !run);
  document.body.classList.toggle('runaway', !!run);
  if (run) updateCrewHUD();
  clearInterval(endTimer);
  $('endChoice').classList.add('hidden');
  $('guessPanel').classList.add('hidden');
  fallen.length = 0;
  startMusic();
  music.setMood('calm');
  $('menu').classList.add('hidden');
  $('summary').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('btnHome').classList.remove('hidden');
  setPauseBtn(false);
  $('hudName').textContent = track.data.displayName + (track.rival ? L('・還原價', ' · adjusted') : '');
  renderOracle();
  if (new Date().getHours() < 5) unlock('night');
  if (store.addPax(ui.pax) >= PAX.length) unlock('allpax');
  if (store.addMap(track.map) >= Object.keys(SCENES).length) unlock('allmaps');
  $('scoreCard').classList.toggle('hidden', !ride.game);
  updateScoreHUD();
  $('vsCard').classList.toggle('hidden', !track.rival && !masked());
  if (masked()) {
    $('vsCard').innerHTML = `<button type="button" id="btnGuess">🕵️ ${L('我猜出來了', 'I know it')}</button>`;
    $('btnGuess').onclick = () => openGuess(false);
    return say(L('🕵️ 名字和日期都遮起來了，起點當作 100。看走勢猜猜是哪一檔！', '🕵️ Name and dates are hidden, and the start is set to 100. Which stock is it?'), 4500, true);
  }
  if (run) {
    if (track.rival) ride.lead = 0;
    return say(run.solo ? L('🚨 你和四個路人上車了，看誰撐到最後。點畫面可以幫忙尖叫', '🚨 You and four strangers are on board. Who lasts longest? Tap to scream') : L(`🚨 ${run.people[0].n}的失速列車，第 ${run.round} 班發車！點畫面可以一起尖叫`, `🚨 ${run.people[0].n}'s runaway train, run ${run.round}! Tap to scream together`), 4200, true);
  }
  if (track.rival) { ride.lead = 0; unlock('duel'); say(L(`⚔️ ${track.data.zhName} vs ${track.rival.name}，同一天出發！藍色虛線是對手的路線${ride.game ? '。點畫面跳躍，吃金幣、躲炸彈' : ''}`,
    `⚔️ ${track.data.zhName} vs ${track.rival.name}, leaving on the same day! The blue dashed line is the rival${ride.game ? '. Tap to jump, grab coins, dodge bombs' : ''}`), 3600, true); }
  else if (ride.game) say(L('🎮 點畫面／空白鍵跳躍（可二段跳）：吃 🪙 金幣和 🧧 紅包，跳過 💣 利空炸彈！', '🎮 Tap or press space to jump (twice for a double jump). Grab 🪙 coins and 🧧 red envelopes, clear the 💣 bad-news bombs!'), 4500, true);
  else say(L(`🎢 ${track.data.displayName}，${fmtDate(track.times[0])} 出發！點下方小地圖可以跳到任一天`, `🎢 ${track.data.displayName} departs ${fmtDate(track.times[0])}! Tap the minimap to jump to any day`), 3200, true);
}

// ---------- 失速列車 ----------
const rush = () => (ride.run?.snapped ? 1 + 1.4 * clamp((ride.s - track.sStart) / (track.sEnd - track.sStart), 0, 1) : 1); // 煞車壞掉以後越跑越快
function updateCrewHUD() {
  const { run } = ride;
  $('crewCard').textContent = L(`👥 車上剩 ${left(run)}／${run.people.length} 人`, `👥 ${left(run)} of ${run.people.length} on board`);
}
function runStep() {
  const { run } = ride, x = xAtS(ride.s), day = dayAtX(x), name = (k) => run.people[k].n;
  if (!run.snapped && day > Math.min(track.N * 0.04, (run.out[0]?.day ?? 99) - 3)) {
    run.snapped = true;
    $('alarm').classList.remove('hidden');
    sfx.siren();
    yell(run); yell(run);
    say(L('💥 喀！煞車把手斷了……司機：「沒差，反正也沒在用」', '💥 Snap! The brake handle came off. Driver: "Never used it anyway"'), 3600, true);
  }
  if (run.snapped) {
    music.setRate(1 + 0.3 * (rush() - 1));
    if (Math.random() < 0.5) parts.push({ x: x - 4 - Math.random() * 10, y: yAtX(x) + 1, vx: -30 - Math.random() * 40, vy: -20 - Math.random() * 30, life: 0, max: 0.4, col: Math.random() < 0.5 ? '#ffd23f' : '#ff8a1f', g: 140 });
  }
  for (const f of due(run, day)) {
    eject(run, f);
    run.slow = 0.9;
    updateCrewHUD();
    sfx.scream(1.2); sfx.hop();
    yell(run); if (run.people.length > 5) yell(run);
    const why = when(run, f, dayText);
    say(f === run.out.at(-1) ? L(`🏆 ${name(f.who)}也飛了，只剩${run.stay.map(name).join('、')}還在車上！`, `🏆 ${name(f.who)} is gone too. ${run.stay.map(name).join(', ')} still on board!`)
      : f.who === 0 ? L(`🪂 司機${name(0)}被甩飛了！現在這班車沒人在開（${why}）`, `🪂 ${name(0)} was driving, and just flew off! (${why})`)
        : f.who === run.payer && run.pay ? L(`🪂 ${name(f.who)}第一個被甩飛！${run.pay.ico} ${run.pay.name}（${why}）`, `🪂 ${name(f.who)} flies off first and ${run.pay.name} ${run.pay.ico} (${why})`)
          : L(`🪂 ${name(f.who)}被甩飛了！${why}`, `🪂 There goes ${name(f.who)}! (${why})`), 3200, true);
  }
}

function updateScoreHUD() {
  if (!ride || !ride.game) return;
  $('hudHearts').textContent = '❤️'.repeat(ride.hearts) + '🖤'.repeat(Math.max(0, 3 - ride.hearts));
  $('hudScore').textContent = ride.score.toLocaleString();
  const mult = comboMult();
  $('hudCombo').textContent = ride.combo >= 2 ? L(`${ride.combo} 連擊 ×${mult}`, `${ride.combo} combo ×${mult}`) : '';
}
const comboMult = () => Math.min(5, 1 + Math.floor(ride.combo / 5));

function jump() {
  if (mode !== 'ride' || !ride || !ride.game || ride.paused || ride.jumps <= 0) return;
  ride.jumpV = ride.jumps === 2 ? JUMP_V : JUMP_V * 0.8;
  ride.jumps--;
  sfx.jump?.();
}

function gameStep(dt) {
  // 跳躍
  if (ride.jumpH > 0 || ride.jumpV > 0) {
    ride.jumpV -= JUMP_G * dt;
    ride.jumpH += ride.jumpV * dt;
    if (ride.jumpH <= 0) { ride.jumpH = 0; ride.jumpV = 0; ride.jumps = 2; }
  }
  ride.inv = Math.max(0, ride.inv - dt);
  const x = xAtS(ride.s), railY = yAtX(x);
  for (const it of collide(ride.items, x, railY, ride.jumpH)) {
    if (it.type === 'bomb') {
      if (ride.inv > 0) { it.taken = false; continue; }
      ride.hearts--; ride.hits++; ride.combo = 0; ride.inv = 1.6;
      sfx.boom(); firework(it.x, it.y - 4);
      popText(it.x, it.y - 10, '-1', '#ff4757');
      say(L(['💥 踩到利空！', '💥 被倒貨了！', '💥 黑天鵝來襲！'], ['💥 Bad news hit!', '💥 Someone dumped on you!', '💥 Black swan!'])[ride.hits % 3], 1800, true);
      if (ride.hearts <= 0) { updateScoreHUD(); return finishRide(true); }
    } else {
      if (ride.t - ride.lastCoin < 1.6) ride.combo++; else ride.combo = 1;
      ride.lastCoin = ride.t;
      ride.maxCombo = Math.max(ride.maxCombo, ride.combo);
      const m = comboMult();
      let pts = 0, col = '#ffd23f';
      if (it.type === 'coin') { pts = 10 * m; ride.coins++; sfx.coin?.(); }
      else if (it.type === 'hongbao') { pts = 88 * m; col = '#ff5a68'; sfx.chime(); }
      else {
        const r = Math.random();
        if (r < 0.4 && ride.hearts < 3) { ride.hearts++; popText(it.x, it.y - 12, '+1UP', '#ff7aa8'); say(L('🍀 神秘箱：多一條命！', '🍀 Mystery box: extra life!'), 2000, true); }
        else { pts = 300; say(L('🍀 神秘箱：AI 給你 300 分！', '🍀 Mystery box: 300 points!'), 2000, true); }
        sfx.chime(); col = '#b57bff';
      }
      if (pts) { ride.score += pts; popText(it.x, it.y - 6, `+${pts}`, col); }
      if (ride.coins >= 50) unlock('coins50');
      if (ride.combo >= 20) unlock('combo20');
    }
  }
  updateScoreHUD();
}

function renderOracle() {
  const p = track.pred, last = p.last;
  const up = Math.round(p.pUp * 100);
  const unit = track.weekly ? L('週', 'weeks') : L('個交易日', 'trading days');
  const r = p.median / last - 1;
  const st = p.tone > 0 ? 'up' : p.tone < 0 ? 'down' : '';
  $('oracleMini').innerHTML = `
    <div class="o-head"><svg><use href="#i-spark"/></svg><span class="o-long">${L('AI 走勢推演 · 未來', 'AI projection · next')} ${p.horizon} ${unit}</span><span class="o-short">${L('AI 推演', 'AI projection')}</span><b class="${cls(r)}">${fmtPct(r, 1)}</b></div>
    <div class="o-body">
      <div class="o-top"><span class="o-stance ${st}">${p.stance}</span><span>${L('中位數', 'Median')} <b class="${cls(r)}">${fmtP(p.median)}</b></span></div>
      <div class="bar2"><i style="width:${up}%"></i><i style="width:${100 - up}%"></i></div>
      <div class="o-row"><span>${L('上漲機率', 'Chance up')}</span><b class="up">${up}%</b><span>${L('下跌機率', 'Chance down')}</span><b class="down">${100 - up}%</b></div>
      <div class="o-row"><span>${L('80% 區間', '80% range')}</span><b>${fmtP(p.p10)} ~ ${fmtP(p.p90)}</b></div>
      <div class="o-chips">${p.signals.map((g) => `<span class="${g.tone > 0 ? 'up' : g.tone < 0 ? 'down' : ''}">${g.k} <b>${g.v}</b></span>`).join('')}</div>
      <div class="o-read">${p.read}</div>
      <div class="tiny">${L('600 條蒙地卡羅模擬＋均線、RSI、動能。統計推估，不是預測保證，也不構成投資建議。', '600 Monte Carlo paths plus moving averages, RSI and momentum. A statistical toy, not a forecast and not investment advice.')}</div>
    </div>`;
}
// 左上資訊卡高度會變，把實際底部交給 CSS，下方元件才不會疊上去
const stockCard = document.querySelector('.hud-card.stock');
const placeHUD = () => { const b = stockCard.getBoundingClientRect(); if (b.height) document.documentElement.style.setProperty('--stock-bottom', `${Math.ceil(b.bottom)}px`); };
if (window.ResizeObserver) new ResizeObserver(placeHUD).observe(stockCard);
addEventListener('resize', placeHUD);

$('oracleMini').onclick = () => {
  const open = $('oracleMini').classList.toggle('collapsed') === false;
  if (open) $('achPanel').classList.add('hidden');
};

function say(text, ms = 2600, force = false) {
  const now = performance.now();
  if (!force && now - ride.lastSay < 3200) return;
  ride.lastSay = now;
  const el = $('commentary');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(say._t);
  say._t = setTimeout(() => el.classList.remove('show'), ms);
}

function onNewDay(d) {
  const { closes, N, weekly } = track, us = track.data.us;
  if (d < 0) return;
  const dd = Math.min(d, track.T - 1);
  const price = closes[dd];
  const chg = dd > 0 ? price / closes[dd - 1] - 1 : 0;
  $('hudDate').textContent = (dd >= N ? L('🔮 預測 ', '🔮 Projected ') : '') + dayText(dd);
  $('hudPrice').textContent = fmtP(price);
  $('hudPrice').className = cls(chg);
  $('hudChg').textContent = fmtPct(chg);
  $('hudChg').className = cls(chg);
  const ret = price / closes[0] - 1;
  $('hudRet').textContent = fmtPct(ret, 1);
  $('hudRet').className = cls(ret);
  if (track.rival) {
    const gap = (price - track.rival.norm[dd]) / closes[0]; // 差幾個百分點的報酬
    $('vsCard').innerHTML = `⚔️ ${Math.abs(gap) < 0.0005 ? L(`跟${track.rival.name}平手`, `Tied with ${track.rival.name}`) : L(`${gap > 0 ? '領先' : '落後'}${track.rival.name}`, `${gap > 0 ? 'Ahead of' : 'Behind'} ${track.rival.name}`)} <b class="${cls(gap)}">${(Math.abs(gap) * 100).toFixed(1)}%</b>`;
    const lead = gap > 0.01 ? 1 : gap < -0.01 ? -1 : ride.lead;
    if (dd < N && lead !== ride.lead) {
      if (ride.lead) say(lead > 0 ? pick(L([`🏁 超車！${track.data.zhName}衝到前面了`, `💨 ${track.data.zhName}後來居上，換${track.rival.name}吃灰塵`], [`🏁 ${track.data.zhName} takes the lead!`, `💨 ${track.data.zhName} leaves ${track.rival.name} in the dust`]))
        : pick(L([`😱 被${track.rival.name}超車了！`, `🫠 ${track.rival.name}從旁邊呼嘯而過`], [`😱 ${track.rival.name} just passed you!`, `🫠 ${track.rival.name} flies right by`])), 2600, true);
      ride.lead = lead;
    }
  }

  if (dd >= N) {
    if (!ride.inFuture) {
      ride.inFuture = true;
      unlock('future');
      say(masked() ? L('🔮 真實走勢到這裡，接下來是 AI 推演。想好是哪一檔了嗎？', '🔮 Real prices end here, the rest is an AI projection. Made up your mind yet?')
        : L('📈 駛過「今天」：接下來是 AI 推演的可能走勢（600 條模擬取中位數），沒有支架，僅供參考', '📈 Past "today": from here on it is one possible path (median of 600 simulations). No supports, for fun only'), 4200, true);
      checkGuess(closes[N - 1] / closes[0] - 1);
    }
    return;
  }
  const gap = limitGap(chg);
  if (!weekly && !gap) {
    if (chg <= -0.05) unlock('drop5');
    if (!us && chg <= -0.095) unlock('limitdown');
    if (!us && chg >= 0.095) unlock('limitup');
  }
  if (!gap) { ride.bestDay = Math.max(ride.bestDay, chg); ride.worstDay = Math.min(ride.worstDay, chg); }

  if (price > ride.runMax) {
    ride.runMax = price;
    if (dd > 3) {
      ride.highs++;
      if (ride.highs >= 10) unlock('highs');
      const now = performance.now();
      const x = xAtS(ride.s), y = yAtX(x);
      coins(x, y - 14);
      if (now - ride.lastBoom > 700) {
        ride.lastBoom = now;
        firework(x + 30 + Math.random() * 60, Math.max(12, y - 40 - Math.random() * 30));
        sfx.boom();
      }
      if (!ride.run && ride.highs % 2 === 0 && ride.cars.length < 10) addCar();
      else if (ride.highs === 1 || ride.highs % 8 === 0) say(L(`🎆 創區間新高 ${fmtP(price)}！第 ${ride.highs} 次`, `🎆 New high at ${fmtP(price)}! That is number ${ride.highs}`));
    }
  }
  ride.maxDD = Math.min(ride.maxDD, price / ride.runMax - 1);

  if (!ride.run && !gap && chg <= (weekly ? -0.06 : -0.03) && ride.cars.length > 1) dropCar(chg);
  const ahead = Math.min(N - 1, dd + 6);
  const fwd = closes[ahead] / price - 1;
  const u = weekly ? L('週', 'week') : L('日', 'day');
  if (gap) say(chg < 0 ? L(`✂️ 除權息缺口 ${fmtPct(chg)}：股價往下跳，配到的股利會補回來`, `✂️ Ex-dividend gap ${fmtPct(chg)}: the price steps down, the dividend makes up for it`) : L(`🔼 跳空缺口 ${fmtPct(chg)}（減資、分割後恢復交易之類）`, `🔼 Price gap ${fmtPct(chg)} (trading resumed after a capital change)`), 3200, true);
  else if (us && !weekly && Math.abs(chg) >= 0.095) say(chg > 0 ? L(`🚀 ${dayText(dd)} 單日狂飆 ${fmtPct(chg)}！美股沒有漲停這回事`, `🚀 ${dayText(dd)}: up ${fmtPct(chg)} in one day!`) : L(`🕳️ 單日崩跌 ${fmtPct(chg)}！美股沒有跌停，跌多深算多深`, `🕳️ Down ${fmtPct(chg)} in one day! Nothing below but air`), 3000, true);
  else if (!weekly && Math.abs(chg) >= 0.095) { say(chg > 0 ? L(`🧨 ${dayText(dd)} 漲停！${fmtPct(chg)}`, `🧨 ${dayText(dd)}: limit up! ${fmtPct(chg)}`) : L(`🕳️ 跌停！${fmtPct(chg)}，有人在尖叫`, `🕳️ Limit down! ${fmtPct(chg)}. Someone is screaming`), 3000, true) }
  else if (chg <= (weekly ? -0.08 : -0.04)) { say(L(`📉 單${u}重挫 ${fmtPct(chg)}，自由落體！`, `📉 ${fmtPct(chg)} in one ${u}. Free fall!`)) }
  else if (chg >= (weekly ? 0.08 : 0.04)) say(L(`📈 單${u}大漲 ${fmtPct(chg)}，衝啊！`, `📈 ${fmtPct(chg)} in one ${u}. Here we go!`));
  else if (fwd <= -0.08) say(L(`⚠️ 前方 ${ahead - dd} ${weekly ? '週' : '天'}累跌 ${fmtPct(fwd, 1)}，抓緊扶手！`, `⚠️ ${fmtPct(fwd, 1)} over the next ${n(ahead - dd, u)}. Hold on tight!`));
  else if (fwd >= 0.08) say(L(`⛰️ 前方是一段 ${fmtPct(fwd, 1)} 的爬坡，喀喀喀喀…`, `⛰️ A ${fmtPct(fwd, 1)} climb ahead. Clack, clack, clack…`));
  else if (price / ride.runMax - 1 < -0.15 && Math.random() < 0.05) say(L(`🌧️ 距高點已跌 ${fmtPct(price / ride.runMax - 1, 1)}，開始下雨了`, `🌧️ ${fmtPct(price / ride.runMax - 1, 1)} from the peak, and now it is raining`));
}

// ---------- 車廂上下車 ----------
const BOARDERS = ['🥬', '🥬', '🥬', '🧑', '👵', '🐶', '🐱', '🐸', '🐧'];
function addCar() {
  const p = pick(BOARDERS);
  ride.cars.push(p);
  const n = ride.cars.length;
  const lines = L({
    '🥬': [`🥬 韭菜看到新高衝進來了！列車接到 ${n} 節`, `🥬 又一顆韭菜上車，排隊等著被割（${n} 節）`],
    '🧑': [`🧑 上班族看到新聞追高上車，現在 ${n} 節`, `🧑 「我同事說會漲」——第 ${n} 節車廂已掛上`],
    '👵': [`👵 菜籃族阿嬤也上車了，列車 ${n} 節`, track.data.us ? `👵 阿嬤：「複委託我早就開好了」（${n} 節）` : `👵 阿嬤：「台積電我從 50 塊抱到現在」（${n} 節）`],
  }, {
    '🥬': [`🥬 A leek (Taiwan slang for a retail trader who keeps getting cut) hops on. ${n} cars now`, `🥬 Another leek jumps in at the top. ${n} cars`],
    '🧑': [`🧑 Someone read the news and bought the high. ${n} cars now`, `🧑 "My coworker says it will go up." Car ${n} is hooked on`],
    '👵': [`👵 Grandma is on board too. ${n} cars`, `👵 Grandma: "I have held this for thirty years." ${n} cars`],
  })[p] || [L(`${p} 連路過的都忍不住上車，共 ${n} 節`, `${p} Even passers-by cannot resist. ${n} cars`)];
  say(pick(lines), 2600, true);
  sfx.blip?.(400, 900, 0.18, 'square', 0.07);
  if (n >= 10) unlock('crowd');
}
const fallen = [];
function dropCar(chg) {
  const k = ride.cars.length - 1;
  const p = ride.cars.pop();
  const x = xAtS(Math.max(0, ride.s - k * 9.5)), y = yAtX(x);
  fallen.push({ x, y, vx: -25 - Math.random() * 20, vy: -70, ang: carAng[k], va: -3 - Math.random() * 4, pax: p, life: 0 });
  const n = ride.cars.length;
  say(pick(L([`🏃 停損下車！跌了 ${fmtPct(chg, 1)}，列車剩 ${n} 節`, `💸 受不了洗盤，最後一節直接脫鉤（剩 ${n} 節）`, `🫠 被甩下車了……剩 ${n} 節，抱緊的才是贏家？`, `${p} 喊著「我早就說會跌」跳車了，剩 ${n} 節`],
    [`🏃 Stop loss! ${fmtPct(chg, 1)} and out. Cars left: ${n}`, `💸 Could not take the shakeout. The last car comes loose (${n} left)`, `🫠 Thrown off the train… ${n} left. Do diamond hands win?`, `${p} yells "I knew it!" and jumps. Cars left: ${n}`])), 2600, true);
  sfx.hop?.();
}
function drawFallingCars(dt, camX) {
  for (let i = fallen.length - 1; i >= 0; i--) {
    const f = fallen[i];
    f.life += dt; f.vy += 220 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.ang += f.va * dt;
    if (f.y > LH + 30) { fallen.splice(i, 1); continue; }
    ctx.save();
    ctx.translate(Math.round(f.x - camX), Math.round(f.y + offY));
    ctx.rotate(f.ang);
    ctx.drawImage(carSprite(f.pax, false), -7, -15);
    ctx.restore();
  }
}

function checkGuess(r) {
  ride.guessResult = null;
  if (ui.guess === 'skip' || track.data.mystery) return;
  const right = (ui.guess === 'up') === (r > 0);
  ride.guessResult = right;
  if (right) { unlock('prophet'); if (store.addCorrect() >= 3) unlock('prophet3'); }
}

function slopeAt(x) {
  const ys = track.ys, i = clamp(Math.round(x), 3, ys.length - 4);
  return { h1: -(ys[i + 1] - ys[i - 1]) / 2, h2: -(ys[i + 3] - 2 * ys[i] + ys[i - 3]) / 9 };
}

function step(dt) {
  if (ride.paused) return;
  const sub = Math.ceil(dt / (1 / 120)), h = dt / sub;
  let sin = 0, h1 = 0, h2 = 0;
  for (let i = 0; i < sub; i++) {
    ({ h1, h2 } = slopeAt(xAtS(ride.s)));
    sin = h1 / Math.hypot(1, h1);
    const grav = ui.moon && sin > 0 ? 0.35 : 1;
    ride.v += (-G * sin * grav - 0.0032 * ride.v * Math.abs(ride.v) - 0.12) * h;
    const vmin = ui.moon ? 16 : 12;
    ride.lifting = false;
    if (ride.v < vmin && sin > -0.05) { ride.v = vmin; ride.lifting = sin > 0.08; }
    if (ride.s > track.sEnd && !ride.run) ride.v = Math.max(0, ride.v - 12 * h); // 失速列車沒有煞車
    ride.v = clamp(ride.v, 0, 58);
    ride.s += ride.v * h;
  }
  ride.t += dt;
  if (ride.game) { gameStep(dt); if (mode !== 'ride') return; }
  if (ride.run) runStep();

  // G 力：cosθ + v²κ/g
  const cos = 1 / Math.hypot(1, h1);
  const kappa = h2 / Math.pow(1 + h1 * h1, 1.5) / MPP;
  const gNow = clamp(cos + (ride.v * ride.v * kappa) / G, -2, 6);
  ride.g += (gNow - ride.g) * Math.min(1, dt * 6);
  ride.maxG = Math.max(ride.maxG, ride.g);
  ride.minG = Math.min(ride.minG, ride.g);
  const kmh = ride.v * 3.6 * rush();
  ride.topV = Math.max(ride.topV, kmh);
  if (ride.v * 3.6 > 100) unlock('speed');
  if (ride.g > 3.5) unlock('gforce');
  if (ride.g < 0) unlock('float');

  const target = clamp(Math.abs(ride.g - 1) * 32 + Math.max(0, -sin) * ride.v * 2.2, 0, 100);
  ride.scream += (target - ride.scream) * Math.min(1, dt * 3);
  if (ride.scream > 68 && performance.now() - (ride.lastScreamAt || 0) > 3500) {
    ride.lastScreamAt = performance.now();
    ride.screams++;
    sfx.scream(ride.scream / 80);
  }
  if (ride.lifting) sfx.clack();
  sfx.wind(ride.v);

  ride.bubble = ride.g < 0.3 ? '!!' : sin < -0.45 ? '!' : ride.g > 2.6 ? 'X' : ride.lifting ? '...' : ride.inFuture ? '?' : sin > 0.25 ? '$' : null;

  const day = Math.floor(dayAtX(xAtS(ride.s)) + 1e-6);
  if (day > ride.day) {
    for (let d = Math.max(-1, ride.day + 1); d <= day; d++) onNewDay(d);
    ride.day = day;
  }

  $('hudSpeed').textContent = kmh.toFixed(0);
  $('hudG').textContent = ride.g.toFixed(1);
  $('hudScream').style.width = `${ride.scream}%`;

  if (ride.s >= track.sStop || (ride.s > track.sEnd && ride.v < 0.3)) arriveEnd();
}

// ---------- 終點：一飛衝天 or 掉下去 ----------
let endTimer = 0;
function arriveEnd() {
  if (masked()) { ride.v = 0; ride.bubble = '?'; return openGuess(true); }
  mode = 'ending';
  if (ride.run) return startOutro('fly'); // 沒有煞車，直接衝出去
  ride.v = 0; ride.bubble = '?';
  sfx.silence();
  const auto = !ride.game;
  const pick = track.pred.pUp >= 0.5 ? 'fly' : 'fall';
  let left = auto ? 6 : 0;
  const hint = () => {
    $('ecHint').textContent = auto
      ? L(`${left} 秒後自動選：AI 推演上漲機率 ${(track.pred.pUp * 100).toFixed(0)}%，${pick === 'fly' ? '衝天' : '跳下去'}`, `Auto-pick in ${left}s: the AI gives ${(track.pred.pUp * 100).toFixed(0)}% up, so we ${pick === 'fly' ? 'blast off' : 'drop'}`)
      : L('選一個，然後看結算', 'Pick one, then see your results');
  };
  hint();
  $('endChoice').classList.remove('hidden');
  clearInterval(endTimer);
  if (auto) endTimer = setInterval(() => { left--; if (left <= 0) startOutro(pick); else hint(); }, 1000);
}
function startOutro(kind) {
  clearInterval(endTimer);
  if (mode !== 'ending' || !ride) return;
  $('endChoice').classList.add('hidden');
  mode = 'outro';
  ride.outro = { kind, t: 0, next: 0, boomed: false };
  ride.bubble = kind === 'fly' ? '$' : '!!';
  if (ride.run) { sfx.silence(); $('alarm').classList.add('hidden'); say(L(`🚨 停不下來！${left(ride.run) > 1 ? '剩下的人' : ride.run.people[ride.run.stay[0]].n}跟著列車衝出終點了！`, '🚨 It will not stop! The train shoots straight past the finish!'), 2500, true); sfx.scream(1.2); }
  else if (kind === 'fly') { unlock('liftoff'); say(L('🚀 點火！整列車直接衝出軌道，飛向外太空！', '🚀 Ignition! The whole train leaves the rails for outer space!'), 2500, true); sfx.chime(); }
  else { unlock('freefall'); say(L('🕳️ 軌道斷了！全車一起自由落體——啊啊啊啊！', '🕳️ The track is gone! Everybody falls. Aaaaah!'), 2500, true); sfx.scream(1.2); }
}
function outroStep(dt) {
  const o = ride.outro;
  o.t += dt;
  const x = xAtS(ride.s), y = yAtX(x);
  if (o.kind === 'fly' && o.t > o.next) {
    o.next = o.t + 0.35;
    const off = outroOffset(0);
    firework(x + off.dx, y + off.dy + 6);
    sfx.boom();
  }
  if (o.kind === 'fall' && !o.boomed && o.t > 1.3) { o.boomed = true; sfx.boom(); }
  if (o.t > 2.6) finishRide();
}
// 每節車廂在結尾動畫的位移（世界座標）
function outroOffset(k) {
  const o = ride?.outro;
  if (!o) return null;
  if (o.kind === 'fly') {
    const t = Math.max(0, o.t - k * 0.05);
    return { dx: 55 * t + 20 * t * t, dy: -(25 * t + 75 * t * t), rot: -Math.min(1.0, t * 1.4) };
  }
  const t = Math.max(0, o.t - k * 0.07);
  return { dx: 20 * t, dy: -18 * t + 130 * t * t, rot: t * 3.2 * (k % 2 ? 1 : -1) };
}
$('btnFly').onclick = () => startOutro('fly');
$('btnFall').onclick = () => startOutro('fall');

// ---------- 小地圖：點一下或拖曳跳到任一天 ----------
let mmHover = -1;
function mmDay(e) {
  const r = mm.getBoundingClientRect();
  return clamp(Math.round(((e.clientX - r.left) / r.width) * (track.T - 1)), 0, track.T - 1);
}
function jumpToDay(d) {
  if (!ride || mode !== 'ride') return;
  const { X0, dx, S, closes, N } = track;
  const xi = clamp(Math.round(X0 + d * dx), 0, S.length - 1);
  ride.s = clamp(S[xi], track.sStart, track.sEnd - 1);
  ride.v = Math.max(ride.v, 14);
  ride.day = d - 1;
  ride.runMax = Math.max(...closes.slice(0, Math.min(d, N - 1) + 1));
  ride.inFuture = d >= N ? ride.inFuture : false;
  if (ride.run) { rewind(ride.run, d); updateCrewHUD(); }
  fallen.length = 0;
  ride.jumped = true;
  unlock('timewarp');
  say(d >= N ? L('⏩ 跳到 AI 推演區：接下來是可能的未來走勢', '⏩ Into the AI projection: one possible future') : L(`⏩ 跳到${masked() ? '' : ' '}${dayText(d)}`, `⏩ Jumped to ${dayText(d)}`), 1600, true);
}
let mmDrag = false, mmLast = -1;
mm.addEventListener('pointerdown', (e) => {
  if (!ride || mode !== 'ride') return;
  e.preventDefault(); e.stopPropagation();
  mmDrag = true; mm.setPointerCapture(e.pointerId);
  mmLast = mmDay(e); jumpToDay(mmLast);
});
mm.addEventListener('pointermove', (e) => {
  if (!track) return;
  mmHover = mmDay(e);
  if (mmDrag) { const d = mmHover; if (d !== mmLast) { mmLast = d; jumpToDay(d); } }
});
mm.addEventListener('pointerup', () => { mmDrag = false; });
mm.addEventListener('pointercancel', () => { mmDrag = false; });
mm.addEventListener('pointerleave', () => { if (!mmDrag) mmHover = -1; });

// ---------- 結算 ----------
function finishRide(gameOver = false) {
  mode = 'done';
  sfx.silence();
  const { closes, N, data, pred } = track;
  const ret = closes[N - 1] / closes[0] - 1;
  if (gameOver) unlock('derail');
  let bonus = 0, best = 0, isBest = false;
  if (ride.game) {
    if (!gameOver) {
      bonus = Math.max(0, Math.round(ret * 1000)) + ride.hearts * 100;
      ride.score += bonus;
      if (ride.hits === 0 && !ride.jumped) unlock('flawless');
    }
    if (ride.score >= 5000) unlock('score5000');
    try {
      const all = JSON.parse(localStorage.getItem('stockcoaster.best') || '{}');
      best = all[rangeKey()] || 0;
      if (ride.score > best) { isBest = best > 0 || ride.score > 0; all[rangeKey()] = ride.score; localStorage.setItem('stockcoaster.best', JSON.stringify(all)); }
      best = Math.max(best, ride.score);
    } catch { /* 隱私模式 */ }
    updateScoreHUD();
  }
  if (ride.guessResult === undefined) checkGuess(ret);
  if (gameOver) return showSummary({ gameOver, ret, bonus, best, isBest });
  store.addRide();
  unlock('first');
  if (ride.run) {
    unlock('runaway');
    if (party.crew.length >= 5) unlock('fullcrew');
    if (ride.run.stay.includes(ride.run.me)) unlock('laststand');
    if (ride.run.out[0]?.who === ride.run.me) unlock('firstfly');
  }
  if (data.code === '2330') unlock('tsmc');
  if (data.code === '0050') unlock('etf50');
  if (!isPreset(data.code)) unlock('custom');
  if (data.us) unlock('wallst');
  if (store.addStock(data.code) >= 5) unlock('collector');
  if (spanDays(data.start, data.end) >= 365 * 5 - 10) unlock('marathon');
  if (ride.maxDD <= -0.3) unlock('diamond');
  if (ret < -0.2) unlock('leek');
  if (ret > 0.5) unlock('rich');
  if (Math.abs(ret) < 0.02) unlock('zen');
  if (ret > 0) {
    const x = xAtS(ride.s), y = yAtX(x);
    for (let i = 0; i < 5; i++) setTimeout(() => { firework(x - 80 + Math.random() * 160, Math.max(10, y - 40 - Math.random() * 40)); sfx.boom(); }, i * 300);
  }

  showSummary({ gameOver, ret, bonus, best, isBest });
}

// 整段期間的統計：直接從資料算，中途用小地圖跳過的日子也不會漏
function periodStats(closes, weekly, us) {
  let max = closes[0], mdd = 0, highs = 0, best = 0, worst = 0;
  closes.forEach((c, i) => {
    if (!i) return;
    const chg = c / closes[i - 1] - 1;
    if (weekly || us || Math.abs(chg) <= 0.105) { best = Math.max(best, chg); worst = Math.min(worst, chg); }
    if (c > max) { max = c; if (i > 3) highs++; }
    mdd = Math.min(mdd, c / max - 1);
  });
  return { ret: closes[closes.length - 1] / closes[0] - 1, mdd, highs, best, worst };
}

function showSummary({ gameOver, ret, bonus, best, isBest }) {
  const st = periodStats(track.closes.slice(0, track.N), track.weekly, track.data.us);
  const rv = track.rival && { ...track.rival, ...periodStats(track.rival.closes, track.weekly, isUS(track.rival.code)) };
  const vsWin = rv && Math.round(ret * 1000) - Math.round(rv.ret * 1000); // 以顯示的小數一位為準
  const headline = rv && (vsWin === 0 ? L('平手！', 'A tie!') : `${vsWin > 0 ? track.data.zhName : rv.name}${L('贏了 ', ' wins by ')}${(Math.abs(vsWin) / 10).toFixed(1)}${L(' 個百分點', ' points')}`);
  const { N, data, pred } = track, { run } = ride;
  const wk = track.weekly, unit = wk ? '週' : '日';
  const called = ui.guess === 'up' ? L('漲上去', 'up') : L('跌下來', 'down');
  const g = ride.guessResult;
  const gameBox = ride.game ? `<div class="gamebox">
      <div><span>🎮 ${L('分數', 'Score')}</span><b>${ride.score.toLocaleString()}</b>${isBest ? `<em>${L('新紀錄！', 'New best!')}</em>` : `<small>${L('最佳', 'best')} ${best.toLocaleString()}</small>`}</div>
      <div><span>🪙 ${L('金幣', 'Coins')}</span><b>${ride.coins}</b></div>
      <div><span>🔥 ${L('最高連擊', 'Top combo')}</span><b>${ride.maxCombo}</b></div>
      <div><span>💣 ${L('被炸', 'Bombs hit')}</span><b>${ride.hits}</b></div>
      ${gameOver ? '' : `<div><span>💰 ${L('持股＋存活獎金', 'Holding + survival bonus')}</span><b>+${bonus.toLocaleString()}</b></div>`}
    </div>` : '';
  const my = data.mystery, rec = my && record(my);
  const guessLine = my ? `<div class="gamebox">
      <div><span>🕵️ ${L(`第 ${my.n} 題`, `Puzzle #${my.n}`)}</span><b>${marks(rec)}</b></div>
      <div><span>🔥 ${L('連續猜中', 'Streak')}</span><b>${L(`${rec.streak} 天`, n(rec.streak, 'day'))}</b><small>${L('最佳', 'best')} ${rec.best}</small></div>
      <div><span>🎯 ${L('猜中率', 'Solve rate')}</span><b>${Math.round((rec.wins / rec.played) * 100)}%</b><small>${rec.wins}/${rec.played}</small></div>
    </div><div class="muted">${L('每天午夜 12 點換新題，全站同一題。', 'A new puzzle every day at midnight Taipei time. Everyone gets the same one.')}</div>` : ui.guess === 'skip' ? L('這趟沒有猜，純坐。', 'No guess this time, just the ride.')
    : g ? L(`✅ 你猜「${called}」—— 猜對了！累積猜對 ${store.state.correct} 次`, `✅ You called it: ${called}! Correct guesses so far: ${store.state.correct}`) : L(`❌ 你猜「${called}」—— 市場不同意，下次再來。`, `❌ You said ${called}. The market disagreed. Next time!`);
  $('summary').innerHTML = `
    <h2>${run ? esc(crewHeadline(run)) : gameOver ? L('出軌了！💥 Game Over', 'Derailed! 💥 Game over') : my ? (rec.win ? L(`🎉 猜中了，就是${data.zhName}！`, `🎉 Solved! It was ${data.zhName}`) : L(`🫠 答案是${data.zhName}`, `🫠 It was ${data.zhName}`)) : rv ? '⚔️ ' + headline : ret >= 0 ? L('抵達終點！這趟有賺 🎉', 'You made it, and in profit 🎉') : L('抵達終點……這趟被套 🫠', 'You made it… but underwater 🫠')}</h2>
    <div class="muted">${data.displayName} · ${fmtDate(track.times[0])} → ${fmtDate(track.times[N - 1])}${data.simulated ? L(' · 模擬資料', ' · simulated data') : ''}${run ? L(` · 第 ${run.round} 班`, ` · run ${run.round}`) : ride.outro ? (ride.outro.kind === 'fly' ? L(' · 🚀 最後一飛衝天', ' · 🚀 blasted off') : L(' · 🕳️ 最後直接掉下去', ' · 🕳️ fell into the void')) : ''}</div>
    ${gameBox}${my ? guessLine : ''}${run ? `${boardHTML(run, dayText, spriteURL)}<div class="muted">${L(`名次怎麼來的：這段期間跌最慘的${wk ? '幾週' : '幾天'}，每${wk ? '週' : '天'}甩飛一個人；誰先飛由這張車票抽籤決定。同一條連結不管誰打開，結果都一樣。`, `How it works: one passenger is thrown off on each of the worst ${wk ? 'weeks' : 'days'} of this period, in an order drawn from the ticket. Everyone who opens the same link sees the same result.`)}</div>` : ''}
    ${rv ? `<div class="vsbox">${[[data.zhName, data.code, st, vsWin > 0], [rv.name, rv.code, rv, vsWin < 0]].map(([n, c, x, w]) => `<div class="${w ? 'win' : ''}"><span>${w ? '🏆 ' : ''}${n} <small>${c}</small></span><b class="${cls(x.ret)}">${fmtPct(x.ret, 1)}</b><small>${L('最大回檔', 'Max drawdown')} ${fmtPct(x.mdd, 1)}</small></div>`).join('')}</div>
    <div class="muted">${L(`兩檔都把股利加回去算（還原權息），未扣手續費和稅。${data.fx ? '台股用台幣、美股用美元計算，沒有換匯。' : ''}過去表現不代表未來。`, `Dividends are added back for both; fees and taxes are not deducted. ${data.fx ? 'Each stock is measured in its own currency, with no conversion. ' : ''}Past performance does not predict the future.`)}</div>` : ''}
    ${sparkline()}
    <div class="stats">
      <div class="stat"><span>${rv ? L('含息報酬', 'Total return') : L('期間漲跌', 'Price change')}</span><b class="${cls(ret)}">${fmtPct(ret, 1)}</b></div>
      <div class="stat"><span>${L('最大回檔', 'Max drawdown')}</span><b class="down">${fmtPct(st.mdd, 1)}</b></div>
      <div class="stat"><span>${L('創新高次數', 'New highs')}</span><b>${st.highs} 🎆</b></div>
      <div class="stat"><span>${L(`最大單${unit}漲幅`, wk ? 'Best week' : 'Best day')}</span><b class="up">${fmtPct(st.best, 1)}</b></div>
      <div class="stat"><span>${L(`最大單${unit}跌幅`, wk ? 'Worst week' : 'Worst day')}</span><b class="down">${fmtPct(st.worst, 1)}</b></div>
      <div class="stat"><span>${L('尖叫次數', 'Screams')}</span><b>${ride.screams} 😱</b></div>
      <div class="stat"><span>${L('最高時速', 'Top speed')}</span><b>${ride.topV.toFixed(0)} km/h</b></div>
      <div class="stat"><span>${L('G 力範圍', 'G-force range')}</span><b>${ride.minG.toFixed(1)} ~ ${ride.maxG.toFixed(1)}</b></div>
      <div class="stat"><span>${L('搭乘時間', 'Ride time')}</span><b>${ride.t.toFixed(0)} ${L('秒', 's')}</b></div>
    </div>
    ${my || run ? '' : `<div>${guessLine}</div>
    <div class="verdict"><b>${L('AI 走勢推演', 'AI projection')}${L('・', ': ')}${pred.stance}</b>${L('：', ', ')}${L(`${pred.horizon} ${wk ? '週' : '個交易日'}後中位數`, `median in ${pred.horizon} ${wk ? 'weeks' : 'trading days'}`)} <b class="${cls(pred.median - pred.last)}">${fmtP(pred.median)}${L('（', ' (')}${fmtPct(pred.median / pred.last - 1, 1)}${L('）', ')')}</b>${L('，', ', ')}
      ${L('上漲機率', 'chance up')} ${(pred.pUp * 100).toFixed(0)}%${L('，80% 區間', ', 80% range')} ${fmtP(pred.p10)} ~ ${fmtP(pred.p90)}${L('。', '.')}<br>${pred.read}</div>`}
    ${ride.newAch.length ? `<div class="muted" style="margin-top:10px">${L('這趟解鎖的成就', 'Unlocked on this ride')}</div><div class="newach">${ride.newAch.map((a) => `<div><span class="gicon sm">${a.ico}</span>${a.name}</div>`).join('')}</div>` : ''}
    <div class="btnrow${run ? ' wrap' : ''}">${my ? `<button class="primary" id="shareBtn"><svg><use href="#i-share"/></svg> ${L('分享戰績（不爆雷）', 'Share (no spoilers)')}</button><button id="againBtn">${L('看有名字的版本', 'Ride it unmasked')}</button>` : run ? `<button class="primary" id="shareBtn"><svg><use href="#i-share"/></svg> ${L('分享名次、揪人上車', 'Share and invite')}</button><button id="againBtn">🎲 ${L('再發一班', 'Run it again')}</button>` : `<button class="primary" id="againBtn">${L('再坐一次', 'Ride again')}</button><button id="shareBtn"><svg><use href="#i-share"/></svg> ${L('分享這趟', 'Share')}</button>`}<button id="cardBtn" class="${my ? 'hidden' : ''}">📸 ${L('成績圖卡', 'Result card')}</button><button id="otherBtn">${run ? L('✏️ 改名單', '✏️ Edit crew') : L('換一檔', 'Another stock')}</button></div>
    <div id="cardBox" class="cardbox hidden"></div>
    <a class="promo" href="https://sectools.tw/tools?utm_source=stockcoaster&amp;utm_medium=referral&amp;utm_campaign=summary" target="_blank" rel="noopener"><span class="gicon sm">🧰</span><span>${L('還沒玩夠？<b>SecTools.tw</b> 有火車駕駛、飛行模擬、資安扭蛋機，免費隨點即玩', 'Want more? <b>SecTools.tw</b> has a train simulator, a flight simulator and other free browser games')}</span><svg><use href="#i-arrow"/></svg></a>
    <div class="disclaimer">${L(`股價資料來源：FinMind${data.us && !data.fx ? '（美股）' : `（原始資料：臺灣證券交易所、證券櫃檯買賣中心${data.fx ? '；另含美股' : ''}）`}，可能有延遲。${rv ? '' : '走勢是實際收盤價，已還原分割，不含現金股利和配股。'}AI 走勢推演是統計玩具，純屬娛樂，不構成任何投資建議。`,
    `Price data: FinMind${data.us && !data.fx ? '' : ' (original source: Taiwan Stock Exchange and Taipei Exchange)'}. It may be delayed. ${rv ? '' : 'The track uses actual closing prices adjusted for splits, without cash or stock dividends. '}The AI projection is a statistical toy. Nothing here is investment advice. `)}<a href="${new URL('disclaimer/', APP_ROOT).href}">${L('免責聲明', 'Disclaimer')}</a>${L('・', ' · ')}<a href="${new URL('about/', APP_ROOT).href}">${L('關於本站', 'About')}</a></div>`;
  setTimeout(() => { $('summary').classList.remove('hidden'); document.body.classList.add('summary-open'); $('toasts').innerHTML = ''; $('oracleMini').classList.add('collapsed'); }, 1000);
  $('againBtn').onclick = my ? () => { goHome(); startDaily(); } : () => { $('summary').classList.add('hidden'); document.body.classList.remove('summary-open'); if (run) reroll(); beginRide(); };
  $('otherBtn').onclick = goHome;
  $('shareBtn').onclick = async () => {
    if (run) {
      if (!party.crew.length) { goHome(); setMode('runaway'); $('crewMsg').textContent = L('先填你的綽號，再把連結傳給朋友', 'Add your nickname, then send the link to your friends'); $('crewInput').focus(); return; }
      return share(resultText(run, dayText), inviteURL(), $('shareBtn').parentElement);
    }
    const url = my ? new URL('daily/', APP_ROOT).href : shareURL();
    const text = my ? L(`🕵️ 每日神秘股 #${my.n}　${rec.win ? rec.wrong.length + 1 : 'X'}/${TRIES}\n${marks(rec)}${rec.streak > 1 ? `\n🔥 連續猜中 ${rec.streak} 天` : ''}\n看走勢猜股票，你猜得到嗎？`,
        `🕵️ Daily Mystery Stock #${my.n} ${rec.win ? rec.wrong.length + 1 : 'X'}/${TRIES}\n${marks(rec)}${rec.streak > 1 ? `\n🔥 ${rec.streak}-day streak` : ''}\nCan you name the stock from its chart?`)
      : ride.game
      ? L(`我在 ${data.displayName} 的股價雲霄飛車拿到 ${ride.score.toLocaleString()} 分（${ride.coins} 枚金幣、最高 ${ride.maxCombo} 連擊）🎮 你能超過嗎？`, `I scored ${ride.score.toLocaleString()} on the ${data.displayName} stock coaster (${n(ride.coins, 'coin')}, ${ride.maxCombo} combo) 🎮 Can you beat it?`)
      : rv ? L(`⚔️ ${data.zhName} ${fmtPct(ret, 1)} vs ${rv.name} ${fmtPct(rv.ret, 1)}（含股利，${fmtDate(track.times[0])} 起）${headline}！你猜對了嗎？`, `⚔️ ${data.zhName} ${fmtPct(ret, 1)} vs ${rv.name} ${fmtPct(rv.ret, 1)} since ${fmtDate(track.times[0])}, dividends included. ${headline}. Did you call it?`)
      : L(`我剛坐完 ${data.displayName} 的股價雲霄飛車：期間 ${fmtPct(ret, 1)}、最大回檔 ${fmtPct(st.mdd, 1)}、尖叫 ${ride.screams} 次 🎢`, `I just rode the ${data.displayName} stock chart as a roller coaster: ${fmtPct(ret, 1)}, max drawdown ${fmtPct(st.mdd, 1)}, ${n(ride.screams, 'scream')} 🎢`);
    try {
      if (navigator.share) await navigator.share({ title: document.title, text, url });
      else { await navigator.clipboard.writeText(`${text}\n${url}`); toast('🔗', L('已複製分享連結', 'Link copied'), url); }
    } catch { /* 使用者取消 */ }
  };
  $('cardBtn').onclick = () => {
    const box = $('cardBox');
    if (!box.classList.contains('hidden')) { box.classList.add('hidden'); return; }
    const mddLabel = L('最大回檔', 'Max drawdown');
    const cv = run ? drawCrewCard({ name: rv ? `${data.zhName} vs ${rv.name}` : data.displayName, period: `${fmtDate(track.times[0])} – ${fmtDate(track.times[N - 1])}`, round: run.round, title: crewHeadline(run), rows: cardRows(run, dayText), closes: track.closes.slice(0, N) }) : drawCard({
      name: rv ? data.zhName : data.displayName, period: `${fmtDate(track.times[0])} – ${fmtDate(track.times[N - 1])}`,
      ret, closes: track.closes.slice(0, N), pax: ui.moon ? '🚀' : ui.pax, headline,
      rival: rv && { name: rv.name, ret: rv.ret, closes: rv.norm.slice(0, N), pax: rv.pax },
      stats: ride.game ? [[L('分數', 'Score'), ride.score.toLocaleString(), '#ffb020'], [L('最高連擊', 'Top combo'), `${ride.maxCombo}`], [mddLabel, fmtPct(st.mdd, 1), SDOWN]]
        : rv ? [[L(`${data.zhName}最大回檔`, `${data.zhName} drawdown`), fmtPct(st.mdd, 1), SDOWN], [L(`${rv.name}最大回檔`, `${rv.name} drawdown`), fmtPct(rv.mdd, 1), SDOWN], [L('尖叫次數', 'Screams'), `${ride.screams}`]]
          : [[mddLabel, fmtPct(st.mdd, 1), SDOWN], [L('創新高', 'New highs'), L(`${st.highs} 次`, `${st.highs}`)], [L('尖叫次數', 'Screams'), `${ride.screams}`]],
    });
    cv.toBlob((blob) => {
      if (!blob) return toast('😵', L('圖卡做不出來', 'Could not make the card'), L('換個瀏覽器試試', 'Try another browser'));
      const file = new File([blob], `stockcoaster-${data.code}${rv ? '-vs-' + rv.code : ''}.png`, { type: 'image/png' });
      const url = URL.createObjectURL(blob);
      const canShare = navigator.canShare?.({ files: [file] });
      box.innerHTML = `<img alt="${data.displayName} ${L('成績圖卡', 'result card')}" src="${url}"><div class="btnrow">${canShare ? `<button class="primary" id="cardShare">${L('分享圖卡', 'Share card')}</button>` : ''}<a class="cardsave" href="${url}" download="${file.name}">${L('存成圖片', 'Save image')}</a></div>`;
      box.classList.remove('hidden');
      box.querySelector('img').onload = () => box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      if (canShare) $('cardShare').onclick = () => navigator.share({ files: [file], text: run ? inviteURL() || new URL('runaway/', APP_ROOT).href : shareURL() }).catch(() => {});
      unlock('photo');
    }, 'image/png');
  };
}

function sparkline() {
  const { closes, N, pred } = track;
  const W2 = 560, H2 = 90;
  const rn = track.rival ? track.rival.norm.slice(0, N) : [];
  const all = closes.concat(pred.bands.p10, pred.bands.p90, rn);
  const lo = Math.min(...all), hi = Math.max(...all);
  const tot = closes.length - 1;
  const X = (i) => (i / tot) * W2, Y = (p) => H2 - 4 - ((p - lo) / (hi - lo || 1)) * (H2 - 8);
  const real = closes.slice(0, N).map((p, i) => `${X(i).toFixed(1)},${Y(p).toFixed(1)}`).join(' ');
  const fut = closes.slice(N - 1).map((p, j) => `${X(N - 1 + j).toFixed(1)},${Y(p).toFixed(1)}`).join(' ');
  const band = pred.bands.p90.map((p, j) => `${X(N - 1 + j)},${Y(p)}`).concat(pred.bands.p10.map((p, j) => `${X(N - 1 + j)},${Y(p)}`).reverse()).join(' ');
  const up = closes[N - 1] >= closes[0];
  return `<svg class="spark" viewBox="0 0 ${W2} ${H2}" preserveAspectRatio="none">
    <polygon points="${band}" fill="rgba(181,123,255,.2)"/>
    ${rn.length ? `<polyline points="${rn.map((p, i) => `${X(i).toFixed(1)},${Y(p).toFixed(1)}`).join(' ')}" fill="none" stroke="#4cc9ff" stroke-width="2" stroke-dasharray="4 3"/>` : ''}
    <polyline points="${real}" fill="none" stroke="${up ? UP : DOWN}" stroke-width="2"/>
    <polyline points="${fut}" fill="none" stroke="#b57bff" stroke-width="2" stroke-dasharray="5 4"/>
  </svg>`;
}

function goHome() {
  clearInterval(endTimer);
  $('endChoice').classList.add('hidden');
  $('guessPanel').classList.add('hidden');
  document.body.classList.remove('summary-open');
  mode = 'menu';
  ride = null;
  resize();
  $('tags').replaceChildren();
  document.body.classList.remove('runaway');
  $('alarm').classList.add('hidden');
  sfx.silence();
  music.stop();
  $('summary').classList.add('hidden');
  $('hud').classList.add('hidden');
  $('btnHome').classList.add('hidden');
  $('menu').classList.remove('hidden');
  if (track?.data.mystery) preview(); // 選單背景換回原本選的那檔
}
$('btnHome').onclick = goHome;

// 點畫面跳躍（遊戲模式）
cv.addEventListener('pointerdown', (e) => { if (ride?.game) { e.preventDefault(); jump(); } });

// HUD 控制
document.querySelector('#hud .controls').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.spd) {
    ui.spd = +b.dataset.spd;
    document.querySelectorAll('[data-spd]').forEach((x) => x.classList.toggle('on', x === b));
  }
  if (b.id === 'btnPause') togglePause();
});
function setPauseBtn(p) {
  $('btnPause').innerHTML = `<svg><use href="#${p ? 'i-play' : 'i-pause'}"/></svg><span>${p ? L('好啦繼續', 'Fine, go on') : L('我要下車', 'Let me off')}</span>`;
}
function togglePause() {
  if (mode !== 'ride') return;
  ride.paused = !ride.paused;
  setPauseBtn(ride.paused);
  if (ride.paused) {
    sfx.silence();
    ride.pauses++;
    if (ride.pauses >= 5) unlock('chicken');
    const lines = L(['🛑 工作人員：雲霄飛車中途不能下車喔', '🛑 停損？在雲霄飛車上？', '🛑 暫停中……市場可不會等你', '🛑 深呼吸，這只是 K 線', '🛑 你確定不是想抄底？'],
      ['🛑 Staff: nobody gets off mid-ride', '🛑 A stop loss? On a roller coaster?', '🛑 Paused. The market will not wait for you', '🛑 Deep breath. It is only a chart', '🛑 Are you sure you are not trying to buy the dip?']);
    say(lines[(ride.pauses - 1) % lines.length], 3000, true);
  }
}

// 鍵盤 & 彩蛋
let keyBuf = '';
const KONAMI = 'ArrowUpArrowUpArrowDownArrowDownArrowLeftArrowRightArrowLeftArrowRightba';
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    if (mode === 'ride' && ride?.game) { e.preventDefault(); jump(); return; }
    if (e.code === 'Space') { e.preventDefault(); togglePause(); }
  }
  if (e.code === 'Escape' && mode === 'guess') return closeGuess();
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  if (mode === 'ride' && '1234'.includes(e.key)) document.querySelector(`[data-spd="${[0.5, 1, 2, 4][+e.key - 1]}"]`)?.click();
  keyBuf = (keyBuf + e.key).slice(-80);
  if (keyBuf.toLowerCase().endsWith('moon') || keyBuf.endsWith(KONAMI)) {
    keyBuf = '';
    ui.moon = !ui.moon;
    drawLogo();
    if (mode === 'menu') remap(); // 地圖設成自動時，火箭模式直接上月球
    toast('🚀', ui.moon ? L('To the Moon 模式啟動', 'To the Moon mode on') : L('To the Moon 模式關閉', 'To the Moon mode off'), ui.moon ? L('列車改裝火箭推進器：爬坡更輕鬆、最低速更快', 'Rocket boosters fitted: easier climbs, higher minimum speed') : L('回到地球，重力恢復正常', 'Back on Earth. Gravity is normal again'));
    if (ui.moon) unlock('moon');
  }
});

const TRIVIA = L([
  '台股漲跌幅限制是 10%，2015 年 6 月 1 日起從 7% 放寬。',
  '台股是「紅漲綠跌」，和美股的「綠漲紅跌」剛好相反。',
  '0050 是台灣第一檔 ETF，2003 年掛牌。',
  '台股一般交易時間是 09:00–13:30，盤後零股到 14:30。',
  '台積電長期占加權指數權重三成以上，被暱稱「護國神山」。',
  '「除權息」後股價回到除息前的價位，叫做「填息」。',
  '上市股票在 Yahoo 的代號是 .TW，上櫃是 .TWO。',
  '美股個股沒有漲跌停，但大盤跌 7%、13%、20% 會觸發熔斷。',
  '台積電 ADR（TSM）1 單位等於 5 股台積電。',
  '美股代號最短只有一個字母，例如 Visa 是 V、福特是 F。',
], [
  'Taiwan limits daily moves to 10%. It was 7% until June 1, 2015.',
  'In Taiwan red means up and green means down, the opposite of the US.',
  'The Yuanta Taiwan 50 ETF (0050) was the first ETF in Taiwan. It listed in 2003.',
  'Taiwan stocks trade from 9:00 a.m. to 1:30 p.m. Taipei time, with no lunch break.',
  'TSMC alone makes up more than 30% of the Taiwan market index. Locals call it the mountain that protects the nation.',
  'On Yahoo, Taiwan listings end in .TW (TWSE) or .TWO (Taipei Exchange).',
  'US stocks have no daily limit, but the whole market halts when the S&P 500 falls 7%, 13% or 20%.',
  'One TSMC ADR (TSM) equals five TSMC shares in Taipei.',
  'Some US tickers have just one letter: Visa is V, Ford is F.',
]);
let logoClicks = 0;
$('logo').addEventListener('click', () => {
  logoClicks++;
  if (logoClicks % 7 === 0) { unlock('curious'); toast('📚', L('股市冷知識', 'Did you know?'), TRIVIA[Math.floor(Math.random() * TRIVIA.length)]); }
});

// ---------- 街道、彩蛋 hotspot ----------
const street = createStreet();
const spots = [];
function onHonk(c) {
  if (!ride || mode !== 'ride') return;
  const sx = c.x - camX;
  if (sx < 0 || sx > W) return;
  sfx.blip?.(520, 480, 0.12, 'square', 0.05);
  if (!ride.sanbaoSaid) { ride.sanbaoSaid = true; say(pick(track.map === 'newyork' ? NY_LINES : SANBAO_LINES), 2600); }
}
const SANBAO_LINES = L(['🛵 底下有三寶在亂切車道，大家小心！', '🛵 三寶逆向中，比股價還難預測', '🛵 叭叭！機車大軍出沒，三寶請自重', '🛵 那台三寶跟這檔股票一樣，方向燈從來不打'],
  ['🛵 A scooter is weaving through traffic down there. Watch out!', '🛵 Wrong-way scooter: harder to predict than the stock', '🛵 Beep beep! The scooter army is out', '🛵 That scooter is like this stock. It never signals']);
const NY_LINES = L(['🚕 紐約計程車在按喇叭，這裡人人都趕時間', '🛵 台灣三寶騎到曼哈頓了，請小心', '🚕 華爾街旁邊塞車中，股價倒是跑得很快'],
  ['🚕 A yellow cab honks. Everyone here is in a hurry', '🛵 A Taiwanese scooter made it to Manhattan. Watch out', '🚕 Gridlock on Wall Street. At least the stock is moving']);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const tip = document.createElement('div');
tip.className = 'tip glass hidden';
document.body.appendChild(tip);
function spotAt(e) {
  const r = cv.getBoundingClientRect();
  const x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * Hc;
  return spots.find((p) => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h);
}
cv.addEventListener('mousemove', (e) => {
  const sp = spotAt(e);
  cv.style.cursor = sp ? 'pointer' : '';
  tip.classList.toggle('hidden', !sp);
  if (sp) {
    tip.textContent = sp.label + ' →';
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = `${Math.min(e.clientX + 14, innerWidth - tw - 8)}px`; // 靠邊時往內收
    tip.style.top = `${Math.min(e.clientY + 12, innerHeight - th - 8)}px`;
  }
});
cv.addEventListener('click', (e) => {
  if (ride?.game && mode === 'ride') return; // 遊戲中點畫面是跳躍
  const sp = spotAt(e);
  if (sp) window.open(sp.url, '_blank', 'noopener');
  else if (ride?.run && mode === 'ride' && yell(ride.run)) sfx.blip?.(700 + Math.random() * 500, 480, 0.2, 'sawtooth', 0.04);
});

// ---------- 主迴圈 ----------
let camX = 0, last = performance.now(), clock = 0;
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now; clock += dt;
  if (mode === 'ride' && track) {
    const slow = ride.run?.slow > 0; // 有人飛出去時放慢，才看得清楚是誰
    if (slow && !ride.paused) ride.run.slow -= dt;
    step(dt * ui.spd * rush() * (slow ? 0.35 : 1));
  }
  if (mode === 'outro' && ride) outroStep(dt);

  if (track) {
    const maxCam = Math.max(0, track.worldW - W);
    let target;
    if (mode === 'menu') {
      const span = Math.max(0, track.worldW - 2 * PAD - W + 120);
      target = PAD - 60 + (0.5 - 0.5 * Math.cos(clock * 0.06)) * span;
    } else target = xAtS(ride ? ride.s : track.sStart) - (ride?.run ? clamp(((ride.cars.length - 1) * carGap()) / MPP + 26, W * 0.35, W * 0.86) : W * 0.35); // 失速列車：整列都要入鏡
    target = clamp(target, 0, maxCam);
    camX += (target - camX) * (mode === 'menu' ? 1 : Math.min(1, dt * (ride?.run ? 10 * Math.max(1, ui.spd) : 6)));
    if (Math.abs(target - camX) > W) camX = target;
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  drawSky(dt, camX, clock);
  spots.length = 0;
  updateStreet(street, dt, camX, W, sceneOf().road === false ? null : onHonk);
  drawBackdrop(ctx, street, W, offY, GROUND, clock, theme, spots, rainAmt, sceneOf());
  if (bgSpots.blimp) spots.push(bgSpots.blimp);
  if (track) {
    const cx = Math.round(camX);
    const w = Math.min(W, track.worldW - cx);
    ctx.drawImage(track.canvas, cx, 0, w, LH, 0, offY, w, LH);
    for (const sp of track.spots || []) spots.push({ ...sp, x: sp.x - cx, y: sp.y + offY });
    if (sceneOf().road !== false) drawRoad(ctx, street, cx, offY, W, clock, spots);
    drawFallingCars(dt, cx);
    if (ride && ride.items.length) drawItems(ctx, ride.items, cx, offY, W, clock);
    drawTrain(cx);
    if (ride?.run) {
      drawFlyers(ctx, ride.run, ride.paused ? 0 : dt, offY + GROUND);
      placeTags(ride.run, innerWidth / W, dt, mode === 'done');
    }
    updateParts(dt, cx);
    drawFloats(ctx, cx, offY, dt);
  }
  if (mode !== 'menu' && ride) {
    if (mode === 'ride') speedLines(ride.v * rush());
    const dd = ride.inFuture ? 0 : track.closes[clamp(ride.day, 0, track.N - 1)] / ride.runMax - 1;
    drawRain(dt, mode === 'ride' && dd < -0.15 ? clamp((-dd - 0.15) / 0.15, 0.3, 1) : 0);
    drawMinimap();
  } else drawRain(dt, 0);
  requestAnimationFrame(tick);
}

// ?og=1：產生分享圖用（隱藏介面，只留畫面與標題）
if (new URLSearchParams(location.search).has('og')) {
  document.documentElement.classList.add('og');
  const d = document.createElement('div');
  d.className = 'og-title';
  d.innerHTML = L('<b>股市雲霄飛車</b><span>把台股、美股走勢變成像素雲霄飛車・紅漲綠跌・AI 走勢推演</span>', '<b>StockCoaster</b><span>Taiwan and US stock charts as pixel roller coasters</span>');
  document.body.appendChild(d);
}

buildMenu();
renderDaily();
document.addEventListener('visibilitychange', () => { if (!document.hidden && mode === 'menu') renderDaily(); }); // 分頁放到隔天再打開也會換題
drawLogo();
renderAch();
applyTheme(theme);
preview();
requestAnimationFrame(tick);

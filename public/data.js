// 台股資料：熱門清單、期間計算、抓取（本機 Yahoo 代理 → FinMind → 離線模擬）
export const PRESETS = [
  { code: '2330', name: '台積電', tag: '護國神山' },
  { code: '0050', name: '元大台灣50', tag: 'ETF' },
  { code: '2317', name: '鴻海', tag: '' },
  { code: '2454', name: '聯發科', tag: '' },
  { code: '2603', name: '長榮', tag: '航海王' },
  { code: '2382', name: '廣達', tag: 'AI' },
  { code: '0056', name: '元大高股息', tag: 'ETF' },
  { code: '00878', name: '國泰永續高股息', tag: 'ETF' },
];

export const KNOWN = {
  '2330': '台積電', '0050': '元大台灣50', '2317': '鴻海', '2454': '聯發科', '2603': '長榮', '2382': '廣達',
  '0056': '元大高股息', '00878': '國泰永續高股息', '00919': '群益台灣精選高息', '006208': '富邦台50',
  '2308': '台達電', '2412': '中華電', '2881': '富邦金', '2882': '國泰金', '2891': '中信金', '2886': '兆豐金',
  '3008': '大立光', '2609': '陽明', '2615': '萬海', '3231': '緯創', '2357': '華碩', '2376': '技嘉',
  '3711': '日月光投控', '2303': '聯電', '6505': '台塑化', '1301': '台塑', '2002': '中鋼', '2618': '長榮航',
  '3661': '世芯-KY', '6488': '環球晶', '5274': '信驊', '8299': '群聯', '3529': '力旺', '6669': '緯穎',
  '1216': '統一', '2207': '和泰車', '2912': '統一超', '00940': '元大台灣價值高息', '00929': '復華台灣科技優息',
};

export const RANGES = {
  '3mo': { label: '3 個月', months: 3 },
  '6mo': { label: '半年', months: 6 },
  'ytd': { label: '今年', months: 0 },
  '1y': { label: '1 年', months: 12 },
  '2y': { label: '2 年', months: 24 },
  '5y': { label: '5 年', months: 60 },
  '10y': { label: '10 年', months: 120 },
};

const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const todayTPE = () => new Date(Date.now() + 8 * 3600 * 1000);

// 把 range / 自訂日期換成實際的起訖日（台北時間）
export function resolveDates(q) {
  const end = q.range === 'custom' && q.end ? q.end : ymd(todayTPE());
  if (q.range === 'custom' && q.start) return { start: q.start, end };
  const e = new Date(end + 'T00:00:00Z');
  let s;
  if (q.range === 'ytd') {
    s = new Date(Date.UTC(e.getUTCFullYear(), 0, 1));
    if ((e - s) / 86400000 < 20) s = new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth() - 3, e.getUTCDate()));
  } else {
    const m = (RANGES[q.range] || RANGES['1y']).months;
    s = new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth() - m, e.getUTCDate()));
  }
  return { start: ymd(s), end };
}
export const spanDays = (start, end) => (Date.parse(end) - Date.parse(start)) / 86400000;

const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) || location.hostname.endsWith('.localhost');

// ---------- 資料來源 ----------
// 1. 經典名場面：期間固定，資料直接放在站上
// 2. 熱門股：每個交易日傍晚的快照（snapshots.py），夠新就不必再問外部
// 3. 其他：直接問 FinMind（每個 IP 每小時 300 次）；失敗時有舊快照就先用舊的
const ROOT = new URL('./', import.meta.url);
const getJSON = (path) => fetch(new URL(path, ROOT)).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${path} ${r.status}`))));
const once = (fn) => { let p; return () => (p ||= fn()); };
export const loadRides = once(() => getJSON('rides.json').catch(() => []));
export const loadNames = once(() => getJSON('stocks.json').catch(() => ({})));
const snapIndex = once(() => getJSON(`data/index.json?t=${Math.floor(Date.now() / 6e5)}`).catch(() => ({ built: {} })));

// 最近一次「資料應該已經更新」的時間：平日 18:30（台北），跟 snapshots.py 的 last_update 同一條規則
export function lastUpdate(now = Date.now()) {
  const t = new Date(now + 8 * 3600e3); // 用 UTC 欄位當台北時間
  t.setUTCHours(18, 30, 0, 0);
  while (t.getTime() - 8 * 3600e3 > now || [0, 6].includes(t.getUTCDay())) t.setUTCDate(t.getUTCDate() - 1);
  return (t.getTime() - 8 * 3600e3) / 1000;
}

const stamp = (date) => Date.parse(date + 'T13:30:00+08:00') / 1000;
const point = (t, c, v) => ({ t, o: c, h: c, l: c, c, v });

export function unpack(s) {
  let t = stamp(s.base);
  return s.c.map((c, i) => point((t += s.d[i] * 86400), c, s.v[i] * 1000));
}

async function snapshot(code, start, end) {
  const ride = (await loadRides()).find((r) => r.code === code && r.start === start && r.end === end);
  if (ride) return { ...(await getJSON(`data/ride-${ride.slug}.json`)), fresh: true };
  const built = (await snapIndex()).built[code];
  if (!built) return null;
  const s = await getJSON(`data/${code}.json?v=${built}`);
  // 快照只有十年；想看更早的期間要問 FinMind（除非這檔本來就是十年內才上市）
  const covers = start >= s.base || spanDays(s.base, new Date(built * 1000).toISOString().slice(0, 10)) < 3640;
  return covers ? { ...s, fresh: built >= lastUpdate() || end <= s.last } : null;
}

class DataError extends Error {}
const BUSY = '股價資料源現在太多人在問，最多等一小時就會恢復。熱門路線和經典名場面不受影響，可以先坐那些';
async function ask(dataset, code, start, end) {
  const r = await fetch(`https://api.finmindtrade.com/api/v4/data?dataset=${dataset}&data_id=${encodeURIComponent(code)}&start_date=${start}&end_date=${end}`);
  const body = await r.json().catch(() => ({}));
  if (r.status === 402 || /limit/i.test(body.msg || '')) throw new DataError(BUSY);
  if (!r.ok || body.status !== 200) throw new DataError(`抓不到 ${code}：${body.msg || r.status}`);
  return body.data;
}
async function finmind(code, start, end, adj) {
  const [rows, div, red] = await Promise.all([
    ask('TaiwanStockPrice', code, start, end),
    adj ? ask('TaiwanStockDividendResult', code, start, end) : [],
    adj && !code.startsWith('00') ? ask('TaiwanStockCapitalReductionReferencePrice', code, start, end) : [],
  ]);
  const ev = div.filter((d) => d.before_price > 0 && d.after_price > 0).map((d) => [d.date, d.after_price / d.before_price])
    .concat(red.filter((d) => d.PostReductionReferencePrice > 0 && d.ClosingPriceonTheLastTradingDay > 0)
      .map((d) => [d.date, d.PostReductionReferencePrice / d.ClosingPriceonTheLastTradingDay]));
  return { name: KNOWN[code] || (await loadNames())[code], points: rows.filter((d) => d.close > 0).map((d) => point(stamp(d.date), d.close, d.Trading_Volume)), ev };
}

// adj：還原權息（把股利加回去），雙股 PK 用
const cache = new Map();
export function loadStock(code, q) {
  code = code.toUpperCase().replace(/\.TWO?$/, '');
  const { start, end } = resolveDates(q);
  const key = [code, start, end, !!q.adj].join('|');
  if (!cache.has(key)) {
    const p = fetchStock(code, start, end, !!q.adj);
    cache.set(key, p);
    p.then((d) => { if (d.stale || d.simulated) cache.delete(key); }, () => cache.delete(key)); // 只記住完整的結果
  }
  return cache.get(key);
}

async function fetchStock(code, start, end, adj) {
  if (spanDays(start, end) < 14) throw new Error('期間太短，至少選兩週');
  const weekly = spanDays(start, end) > 3 * 366;
  const done = (o) => ({ code, start, end, zhName: o.name, displayName: `${o.name} ${code}`, simulated: false, interval: weekly ? '1wk' : '1d', ...o });

  if (isLocal && !adj) {
    try {
      const r = await fetch(`/api/chart?code=${encodeURIComponent(code)}&start=${start}&end=${end}`);
      const j = r.ok ? await r.json() : null;
      // Yahoo 早期資料缺很多（例如 0050 只到 2009），開頭差超過一個月就改用其他來源
      if (j?.points?.length && j.points[0].t * 1000 - Date.parse(start) < 35 * 864e5) return done({ points: j.points, name: KNOWN[code] || j.name });
    } catch { /* 沒開 server.py 就往下走 */ }
  }

  const snap = await snapshot(code, start, end).catch(() => null);
  let raw = snap?.fresh ? { ...snap, points: unpack(snap) } : null;
  if (!raw) {
    try { raw = await finmind(code, start, end, adj); } catch (e) {
      if (snap) raw = { ...snap, points: unpack(snap), stale: true };
      else if (e instanceof DataError) throw e;
      else if (isLocal) return simulate(code, start, end, weekly);
      // 超過查詢上限時對方不帶 CORS 標頭，瀏覽器只看得到「連線失敗」，所以有網路就當作忙線
      else throw new Error(globalThis.navigator?.onLine === false ? '你好像斷線了，接回網路再試一次' : BUSY);
    }
  }
  const from = stamp(start) - 43200, to = stamp(end) + 43200;
  let pts = raw.points.filter((p) => p.t >= from && p.t <= to);
  if (pts.length < 10) throw new Error(`${code} 在這段期間的交易資料太少（可能代號不存在）`);
  if (adj) pts = applyEvents(pts, raw.ev);
  pts = adjustSplits(pts);
  if (weekly) pts = toWeekly(pts);
  return done({ points: pts, name: KNOWN[code] || raw.name || code, stale: raw.stale ? raw.last : '' });
}

// 雙股 PK：對齊到兩檔都有資料的那天，對手的收盤價對應到主角的每一個交易日
export async function loadPair(code, vs, q) {
  const [a, b] = await Promise.all([loadStock(code, { ...q, adj: true }), loadStock(vs, { ...q, adj: true })]);
  if (a.simulated || b.simulated) throw new Error('PK 需要連線抓資料，檢查一下網路再試一次');
  return pairUp(a, b);
}
export function pairUp(a, b) {
  const from = Math.max(a.points[0].t, b.points[0].t) - 43200;
  const pts = a.points.filter((p) => p.t >= from);
  if (pts.length < 10) throw new Error(`${a.displayName} 和 ${b.displayName} 重疊的交易日太少，換個期間試試`);
  let j = 0;
  const closes = pts.map((p) => {
    while (j + 1 < b.points.length && b.points[j + 1].t <= p.t + 43200) j++;
    return b.points[j].c;
  });
  const late = Math.abs(a.points[0].t - b.points[0].t) > 20 * 86400 ? (a.points[0].t > b.points[0].t ? a : b).zhName : '';
  return { ...a, points: pts, stale: a.stale || b.stale, rival: { code: b.code, name: b.zhName, closes, late } };
}

// 還原權息：除權息／減資那天之前的股價，全部乘上「參考價 ÷ 前一天收盤」
export function applyEvents(pts, ev) {
  const list = [...ev].map(([d, k]) => [stamp(d) - 43200, k]).sort((x, y) => y[0] - x[0]);
  const out = pts.map((p) => ({ ...p }));
  let m = 1, k = 0;
  for (let i = out.length - 1; i >= 0; i--) {
    // 停牌後才恢復交易的情況也適用：事件日之前的都要乘
    while (k < list.length && out[i].t < list[k][0]) { if (i < out.length - 1) m *= list[k][1]; k++; }
    const p = out[i];
    p.o *= m; p.h *= m; p.l *= m; p.c *= m;
  }
  return out;
}

// 台股漲跌幅 10%，單日超出 ±40% 幾乎一定是分割／合併，往前還原
export function adjustSplits(pts) {
  let m = 1;
  const out = pts.map((p) => ({ ...p }));
  for (let i = out.length - 1; i > 0; i--) {
    const r = pts[i].c / pts[i - 1].c;
    if (r < 0.6 || r > 1.7) m *= r;
    if (m !== 1) {
      const p = out[i - 1];
      p.o *= m; p.h *= m; p.l *= m; p.c *= m; p.v /= m;
    }
  }
  return out;
}

function toWeekly(pts) {
  const out = [];
  let cur = null, key = null;
  for (const p of pts) {
    const d = new Date((p.t + 8 * 3600) * 1000);
    const monday = Math.floor((d.getTime() / 86400000 - ((d.getUTCDay() + 6) % 7)));
    if (monday !== key) { if (cur) out.push(cur); key = monday; cur = { ...p }; }
    else { cur.h = Math.max(cur.h, p.h); cur.l = Math.min(cur.l, p.l); cur.c = p.c; cur.v += p.v; cur.t = p.t; }
  }
  if (cur) out.push(cur);
  return out;
}

function simulate(code, start, end, weekly) {
  const days = Math.max(20, Math.round((spanDays(start, end) / 7) * (weekly ? 1 : 5)));
  let seed = [...code].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
  let p = 100 + rnd() * 900;
  const vol = weekly ? 0.04 : 0.018;
  const pts = [];
  const t0 = Date.parse(start) / 1000, t1 = Date.parse(end) / 1000;
  for (let i = 0; i < days; i++) {
    const shock = rnd() < 0.02 ? gauss() * 4 : 0;
    p *= Math.exp(0.0004 + vol * (gauss() + shock));
    pts.push({ t: Math.round(t0 + ((t1 - t0) * i) / days), o: p, h: p * 1.01, l: p * 0.99, c: p, v: 1e6 * (1 + rnd() * 4) });
  }
  const name = KNOWN[code] || code;
  return { code, symbol: code, name, zhName: name, displayName: `${name}（模擬）`, interval: weekly ? '1wk' : '1d', points: pts, simulated: true, start, end };
}

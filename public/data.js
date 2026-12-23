// 台股、美股資料：熱門清單、期間計算、抓取（FinMind；本機開發另有 Yahoo 代理與離線模擬）
// 台股代號一律數字開頭、美股一律英文字母開頭，用這點分辨市場
import { EN, L } from './i18n.js';
import { EN_NAMES } from './names.js';

export const isUS = (code) => /^[A-Z]/.test(code);
const named = (list) => (EN ? list.map((p) => ({ ...p, name: EN_NAMES[p.code] || p.name })) : list);
export const PRESETS = named([
  { code: '2330', name: '台積電', tag: L('護國神山', 'chips') },
  { code: '0050', name: '元大台灣50', tag: 'ETF' },
  { code: '2317', name: '鴻海', tag: '' },
  { code: '2454', name: '聯發科', tag: '' },
  { code: '2603', name: '長榮', tag: L('航海王', 'shipping') },
  { code: '2382', name: '廣達', tag: 'AI' },
  { code: '0056', name: '元大高股息', tag: 'ETF' },
  { code: '00878', name: '國泰永續高股息', tag: 'ETF' },
]);

export const US_PRESETS = [
  { code: 'NVDA', name: L('輝達', 'NVIDIA'), tag: L('AI 晶片', 'AI chips') },
  { code: 'TSLA', name: L('特斯拉', 'Tesla'), tag: '' },
  { code: 'AAPL', name: L('蘋果', 'Apple'), tag: '' },
  { code: 'TSM', name: L('台積電 ADR', 'TSMC ADR'), tag: '' },
  { code: 'MSFT', name: L('微軟', 'Microsoft'), tag: '' },
  { code: 'GOOGL', name: L('Google', 'Alphabet'), tag: '' },
  { code: 'SPY', name: L('標普 500', 'S&P 500'), tag: 'ETF' },
  { code: 'QQQ', name: L('那斯達克 100', 'Nasdaq 100'), tag: 'ETF' },
];

const KNOWN_ZH = {
  '2330': '台積電', '0050': '元大台灣50', '2317': '鴻海', '2454': '聯發科', '2603': '長榮', '2382': '廣達',
  '0056': '元大高股息', '00878': '國泰永續高股息', '00919': '群益台灣精選高息', '006208': '富邦台50',
  '2308': '台達電', '2412': '中華電', '2881': '富邦金', '2882': '國泰金', '2891': '中信金', '2886': '兆豐金',
  '3008': '大立光', '2609': '陽明', '2615': '萬海', '3231': '緯創', '2357': '華碩', '2376': '技嘉',
  '3711': '日月光投控', '2303': '聯電', '6505': '台塑化', '1301': '台塑', '2002': '中鋼', '2618': '長榮航',
  '3661': '世芯-KY', '6488': '環球晶', '5274': '信驊', '8299': '群聯', '3529': '力旺', '6669': '緯穎',
  '1216': '統一', '2207': '和泰車', '2912': '統一超', '00940': '元大台灣價值高息', '00929': '復華台灣科技優息',
};
export const KNOWN = EN ? { ...EN_NAMES, ...Object.fromEntries(US_PRESETS.map((p) => [p.code, p.name])) } : KNOWN_ZH;

export const RANGES = {
  '3mo': { label: L('3 個月', '3 months'), months: 3 },
  '6mo': { label: L('半年', '6 months'), months: 6 },
  'ytd': { label: L('今年', 'This year'), months: 0 },
  '1y': { label: L('1 年', '1 year'), months: 12 },
  '2y': { label: L('2 年', '2 years'), months: 24 },
  '5y': { label: L('5 年', '5 years'), months: 60 },
  '10y': { label: L('10 年', '10 years'), months: 120 },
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
// 瀏覽器直接問 FinMind（每個 IP 每小時 300 次），查過的存在訪客自己的裝置：當天重看不必再問，隔天只補新的幾天。
// 注意：FinMind 條款不允許公開散布原始資料，所以不要把股價存成站上的檔案或放進 git。
const ROOT = new URL('./', import.meta.url);
const getJSON = (path) => fetch(new URL(path, ROOT)).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${path} ${r.status}`))));
const once = (fn) => { let p; return () => (p ||= fn()); };
export const loadRides = once(() => getJSON(L('rides.json', 'en/rides.json')).catch(() => []));
export const loadNames = once(() => getJSON(L('stocks.json', 'en/stocks.json')).catch(() => ({})));

// 最近一次「資料應該已經更新」的時間（台北）：台股平日 18:30，美股週二到週六早上 7 點。跟 prices.py 的 last_update 同一條規則
export function lastUpdate(now = Date.now(), us = false) {
  const t = new Date(now + 8 * 3600e3); // 用 UTC 欄位當台北時間
  t.setUTCHours(us ? 7 : 18, us ? 0 : 30, 0, 0);
  while (t.getTime() - 8 * 3600e3 > now || (us ? [0, 1] : [0, 6]).includes(t.getUTCDay())) t.setUTCDate(t.getUTCDate() - 1);
  return (t.getTime() - 8 * 3600e3) / 1000;
}

const stamp = (date) => Date.parse(date + 'T13:30:00+08:00') / 1000;
const point = (t, c, v) => ({ t, o: c, h: c, l: c, c, v });

// 壓成小檔再存：日期存天數差，成交量存千股
export function pack(rows) {
  const day = (d) => Date.parse(d) / 864e5;
  return {
    base: rows[0].date, last: rows[rows.length - 1].date,
    d: rows.map((r, i) => (i ? day(r.date) - day(rows[i - 1].date) : 0)),
    c: rows.map((r) => r.close), v: rows.map((r) => Math.round(r.Trading_Volume / 1000)),
    ...(rows[0].adj && { a: rows.map((r) => r.adj) }), // 美股：還原股利後的收盤價
  };
}
export function unpack(s, adj) {
  let t = stamp(s.base);
  return (adj && s.a ? s.a : s.c).map((c, i) => point((t += s.d[i] * 86400), c, s.v[i] * 1000));
}

// 存在訪客裝置上的股價；無痕模式或空間不足時只留在記憶體
const PREFIX = 'stockcoaster.px.', KEEP = 60;
const memory = new Map();
const disk = {
  get(key) {
    if (memory.has(key)) return memory.get(key);
    try { return JSON.parse(localStorage.getItem(PREFIX + key)); } catch { return null; }
  },
  put(key, s) {
    memory.set(key, s);
    const drop = (n) => Object.keys(localStorage).filter((k) => k.startsWith(PREFIX) && k !== PREFIX + key)
      .map((k) => [JSON.parse(localStorage.getItem(k)).at, k]).sort((x, y) => x[0] - y[0]).slice(0, n).forEach(([, k]) => localStorage.removeItem(k));
    try {
      const n = Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).length;
      if (n > KEEP) drop(n - KEEP);
      localStorage.setItem(PREFIX + key, JSON.stringify(s));
    } catch { try { drop(KEEP / 2); localStorage.setItem(PREFIX + key, JSON.stringify(s)); } catch { /* 存不下就算了，不影響遊玩 */ } }
  },
};

class DataError extends Error {}
const BUSY = L('股價資料源現在太多人在問，最多等一小時就會恢復。坐過的路線不受影響，可以先重溫', 'The price source is busy right now and should recover within an hour. Rides you have already taken still work');
async function ask(dataset, code, start, end) {
  const r = await fetch(`https://api.finmindtrade.com/api/v4/data?dataset=${dataset}&data_id=${encodeURIComponent(code)}&start_date=${start}&end_date=${end}`);
  const body = await r.json().catch(() => ({}));
  if (r.status === 402 || /limit/i.test(body.msg || '')) throw new DataError(BUSY);
  if (!r.ok || body.status !== 200) throw new DataError(L(`抓不到 ${code}：${body.msg || r.status}`, `Could not load ${code}: ${body.msg || r.status}`));
  return body.data;
}
const prices = async (code, start, end) => (isUS(code)
  ? (await ask('USStockPrice', code, start, end)).filter((d) => d.Close > 0 && d.Adj_Close > 0).map((d) => ({ date: d.date, close: d.Close, adj: d.Adj_Close, Trading_Volume: d.Volume }))
  : (await ask('TaiwanStockPrice', code, start, end)).filter((d) => d.close > 0));
// 除權息與減資：[日期, 參考價 ÷ 前一天收盤]
async function events(code, start, end) {
  const [div, red] = await Promise.all([
    ask('TaiwanStockDividendResult', code, start, end),
    code.startsWith('00') ? [] : ask('TaiwanStockCapitalReductionReferencePrice', code, start, end),
  ]);
  return div.filter((d) => d.before_price > 0 && d.after_price > 0).map((d) => [d.date, d.after_price / d.before_price])
    .concat(red.filter((d) => d.PostReductionReferencePrice > 0 && d.ClosingPriceonTheLastTradingDay > 0)
      .map((d) => [d.date, d.PostReductionReferencePrice / d.ClosingPriceonTheLastTradingDay]));
}

// 取得涵蓋 start~end 的收盤資料：裝置上有就用裝置上的，沒有或過期才問 FinMind
async function series(code, start, end, adj) {
  const now = Math.floor(Date.now() / 1000), today = ymd(todayTPE()), open = end >= today, us = isUS(code);
  const due = lastUpdate(undefined, us);
  // 美股更新時間不固定：過了 7 點還沒看到昨晚的收盤，就每小時再問一次（遇到休市也只是多問幾次）
  const fresh = (s) => s.at >= due && (!us || now - s.at < 3600 || s.last >= ymd(new Date((due - 16 * 3600) * 1000)));
  const covers = (s) => !!s && s.from <= start && (end <= s.last || (s.open ? fresh(s) : end <= s.to));
  let key = code, s = disk.get(code);
  if (!open && !covers(s)) { key = `${code}|${start}|${end}`; s = disk.get(key); } // 固定的歷史期間另外存，不會過期
  try {
    if (!covers(s)) {
      let old = s && s.from <= start ? s : null; // 收盤價不會再變：只補最後一天之後的
      const year = resolveDates({ range: '1y' }).start;
      let from = old ? old.last : open && year < start ? year : start; // 至少抓一年，切換 3 個月／半年／今年就不必重抓
      let rows = await prices(code, from, end);
      if (us && old && rows.length && (rows[0].date !== old.last || rows[0].close !== old.c.at(-1) || rows[0].adj !== old.a.at(-1))) {
        from = old.from; old = null; // 美股遇到分割或配息，過去的價格會整段重算：接不起來就整段重抓
        rows = await prices(code, from, end);
      }
      if (!rows.length && !old) throw new DataError(L(`找不到 ${code} 在這段期間的交易資料（可能代號不存在）`, `No trades found for ${code} in this period. Check the ticker`));
      const fresh = old ? rows.filter((r) => r.date > old.last) : rows;
      const more = fresh.length ? pack(fresh) : null;
      const joined = !old ? more : !more ? {} : {
        last: more.last, c: old.c.concat(more.c), v: old.v.concat(more.v), ...(old.a && { a: old.a.concat(more.a) }),
        d: old.d.concat((Date.parse(more.base) - Date.parse(old.last)) / 864e5, more.d.slice(1)),
      };
      s = { ...(old || { from }), ...joined, to: end, open, at: now };
      disk.put(key, s);
    }
    if (adj && !us && !(s.ev && s.evTo >= s.last)) {
      const since = s.ev ? s.evTo : s.from;
      const more = await events(code, since, s.to);
      s = { ...s, ev: [...new Map([...(s.ev || []), ...more])], evTo: s.to };
      disk.put(key, s);
    }
    return s;
  } catch (e) {
    if (s && s.from <= start && s.last > start && (!adj || s.ev || s.a)) return { ...s, stale: true }; // 忙線：先用裝置上的舊資料
    throw e;
  }
}

// adj：還原權息（把股利加回去），雙股 PK 和定期定額試算用
const cache = new Map();
export function loadStock(code, q) {
  code = code.toUpperCase().replace(/\.TWO?$/, '').replace('.', '-');
  const { start, end } = resolveDates(q);
  const key = [code, start, end, !!q.adj, !!q.daily].join('|');
  if (!cache.has(key)) {
    const p = fetchStock(code, start, end, !!q.adj, !!q.daily);
    cache.set(key, p);
    p.then((d) => { if (d.stale || d.simulated) cache.delete(key); }, () => cache.delete(key)); // 只記住完整的結果
  }
  return cache.get(key);
}

async function fetchStock(code, start, end, adj, daily) {
  if (spanDays(start, end) < 14) throw new Error(L('期間太短，至少選兩週', 'Too short. Pick at least two weeks'));
  const weekly = !daily && spanDays(start, end) > 3 * 366; // 期間太長就改用週資料，軌道比較平順；試算要用每天的
  const done = (o) => ({ code, start, end, zhName: o.name, displayName: o.name === code ? code : `${o.name} ${code}`, us: isUS(code), simulated: false, interval: weekly ? '1wk' : '1d', ...o });

  if (isLocal && !adj) {
    try {
      const r = await fetch(`/api/chart?code=${encodeURIComponent(code)}&start=${start}&end=${end}`);
      const j = r.ok ? await r.json() : null;
      // Yahoo 早期資料缺很多（例如 0050 只到 2009），開頭差超過一個月就改用其他來源
      if (j?.points?.length && j.points[0].t * 1000 - Date.parse(start) < 35 * 864e5) return done({ points: j.points, name: KNOWN[code] || j.name });
    } catch { /* 沒開 server.py 就往下走 */ }
  }

  let raw;
  try { raw = await series(code, start, end, adj); } catch (e) {
    if (e instanceof DataError) throw e;
    if (isLocal) return simulate(code, start, end, weekly);
    // 超過查詢上限時對方不帶 CORS 標頭，瀏覽器只看得到「連線失敗」，所以有網路就當作忙線
    throw new Error(globalThis.navigator?.onLine === false ? L('你好像斷線了，接回網路再試一次', 'You seem to be offline. Reconnect and try again') : BUSY);
  }
  const from = stamp(start) - 43200, to = stamp(end) + 43200;
  let pts = unpack(raw, adj).filter((p) => p.t >= from && p.t <= to);
  if (pts.length < 10) throw new Error(L(`${code} 在這段期間的交易資料太少（可能代號不存在）`, `Too few trading days for ${code} in this period. Check the ticker`));
  if (!isUS(code)) { // 美股資料本身已還原分割；而且沒有漲跌停，單日腰斬、翻倍都可能是真的
    if (adj) pts = applyEvents(pts, raw.ev);
    pts = adjustSplits(pts);
  }
  if (weekly) pts = toWeekly(pts);
  return done({ points: pts, name: KNOWN[code] || (await loadNames())[code] || code, stale: raw.stale ? raw.last : '' });
}

// 雙股 PK：對齊到兩檔都有資料的那天，對手的收盤價對應到主角的每一個交易日
export async function loadPair(code, vs, q) {
  const [a, b] = await Promise.all([loadStock(code, { ...q, adj: true }), loadStock(vs, { ...q, adj: true })]);
  if (a.simulated || b.simulated) throw new Error(L('PK 需要連線抓資料，檢查一下網路再試一次', 'Head-to-head needs live data. Check your connection and try again'));
  return pairUp(a, b);
}
export function pairUp(a, b) {
  const from = Math.max(a.points[0].t, b.points[0].t) - 43200;
  const pts = a.points.filter((p) => p.t >= from);
  if (pts.length < 10) throw new Error(L(`${a.displayName} 和 ${b.displayName} 重疊的交易日太少，換個期間試試`, `${a.displayName} and ${b.displayName} barely overlap in this period. Try another range`));
  let j = 0;
  const closes = pts.map((p) => {
    while (j + 1 < b.points.length && b.points[j + 1].t <= p.t + 43200) j++;
    return b.points[j].c;
  });
  const late = Math.abs(a.points[0].t - b.points[0].t) > 20 * 86400 ? (a.points[0].t > b.points[0].t ? a : b).zhName : '';
  return { ...a, points: pts, stale: a.stale || b.stale, fx: a.us !== b.us, rival: { code: b.code, name: b.zhName, closes, late } };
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
  return { code, symbol: code, name, zhName: name, displayName: L(`${name}（模擬）`, `${name} (simulated)`), us: isUS(code), interval: weekly ? '1wk' : '1d', points: pts, simulated: true, start, end };
}

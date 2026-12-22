// 由 test_data.py 呼叫：驗證前端的資料處理。不連線，股價都是編的（真實股價不能放進公開的 repo）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [, , pub, input] = process.argv;
const { series } = JSON.parse(fs.readFileSync(input));
globalThis.location = new URL('https://stockcoaster.sectools.tw/');
const box = {}; // 假的 localStorage；Object.keys(localStorage) 要列得出 key
globalThis.localStorage = new Proxy(box, {
  get: (t, k) => ({ getItem: (x) => t[x] ?? null, setItem: (x, v) => { if (box.__full) throw new Error('QuotaExceeded'); t[x] = v; }, removeItem: (x) => { delete t[x]; } }[k] ?? t[k]),
});
let calls = [], api;
globalThis.fetch = async (u) => {
  const url = new URL(String(u));
  if (url.host !== 'api.finmindtrade.com') return url.pathname.endsWith('stocks.json') ? Response.json({ 1111: '甲公司', '00111': '甲基金' }) : new Response('', { status: 404 });
  const q = Object.fromEntries(url.searchParams);
  calls.push(q);
  return Response.json({ status: 200, data: api(q) });
};
const file = pathToFileURL(path.join(pub, 'data.js')).href;
let n = 0;
const reload = () => import(`${file}?${n++}`); // 等於重新整理頁面：記憶體清空，localStorage 還在
let D = await reload();
const online = (v) => Object.defineProperty(globalThis, 'navigator', { value: { onLine: v }, configurable: true });
online(true);
const RealDate = Date;
let clock = RealDate.parse('2026-12-22T19:00:00+08:00');
globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [clock])); } static now() { return clock; } };
const at = (s) => RealDate.parse(s + '+08:00');

// 1. 還原權息要跟 Python（靜態頁的報酬表）一模一樣
for (const { snap, adjusted } of series) {
  const pts = D.adjustSplits(D.applyEvents(D.unpack(snap), snap.ev));
  assert.equal(pts.length, adjusted.length);
  pts.forEach((p, i) => {
    assert.ok(Math.abs(p.c / adjusted[i][1] - 1) < 1e-9, adjusted[i][0]);
    assert.equal(new Date((p.t + 8 * 3600) * 1000).toISOString().slice(0, 10), adjusted[i][0]);
  });
}

// 2. 手算的例子：100 元配息 10 元、隔天不動 → 含息報酬 0%
const flat = [[1, 100], [2, 100], [3, 90], [4, 90]].map(([d, c]) => ({ t: at(`2026-01-0${d}T13:30:00`) / 1000, o: c, h: c, l: c, c, v: 1 }));
assert.deepEqual(D.applyEvents(flat, [['2026-01-03', 0.9]]).map((p) => p.c), [90, 90, 90, 90]);
assert.deepEqual(D.applyEvents(flat, [['2026-02-01', 0.5]]).map((p) => p.c), [100, 100, 90, 90]); // 還沒發生的不算

// 3. 更新時間：週末退回週五傍晚；平日收盤資料出來前退回前一天
assert.equal(D.lastUpdate(at('2026-12-20T12:00:00')) * 1000, at('2026-12-18T18:30:00'));
assert.equal(D.lastUpdate(at('2026-12-22T18:00:00')) * 1000, at('2026-12-21T18:30:00'));
assert.equal(D.lastUpdate(at('2026-12-22T19:00:00')) * 1000, at('2026-12-22T18:30:00'));

// 4. 對齊：對手比較晚上市就從那天開始比
const mk = (name, from) => ({ zhName: name, displayName: name, code: name, points: Array.from({ length: 60 - from }, (_, i) => ({ t: 1.7e9 + (i + from) * 86400, c: 10 + i })) });
const pair = D.pairUp(mk('甲', 0), mk('乙', 30));
assert.deepEqual([pair.points.length, pair.rival.closes.length, pair.rival.closes[0], pair.rival.late], [30, 30, 10, '乙']);

// 5. 訪客裝置上的快取
const listed = '2010-01-01';
const price = (day) => 50 + (RealDate.parse(day) / 864e5 % 97) / 10;
const market = (q) => {
  if (q.dataset !== 'TaiwanStockPrice') return q.dataset === 'TaiwanStockDividendResult' && q.start_date <= '2026-07-01' && q.end_date >= '2026-07-01' ? [{ date: '2026-07-01', before_price: 100, after_price: 95 }] : [];
  const out = [];
  for (let t = RealDate.parse(q.start_date < listed ? listed : q.start_date); t <= RealDate.parse(q.end_date); t += 864e5) {
    const d = new RealDate(t), day = d.toISOString().slice(0, 10);
    if (![0, 6].includes(d.getUTCDay()) && at(day + 'T18:30:00') <= clock) out.push({ date: day, close: price(day), Trading_Volume: 5e6 });
  }
  return out;
};
api = market;
const ask = async (code, q) => { calls = []; const r = await D.loadStock(code, q); return [r, calls.map((c) => `${c.dataset.replace('TaiwanStock', '')} ${c.start_date}~${c.end_date}`)]; };
const last = (r) => new RealDate((r.points.at(-1).t + 8 * 3600) * 1000).toISOString().slice(0, 10);

let [r, c] = await ask('00111', { range: '3mo' });
assert.deepEqual(c, ['Price 2025-12-22~2026-12-22']); // 至少抓一年
assert.equal(r.zhName, '甲基金');
for (const range of ['6mo', '1y', 'ytd']) assert.deepEqual((await ask('00111', { range }))[1], []);
D = await reload();
[r, c] = await ask('00111', { range: '1y' });
assert.deepEqual([c, last(r)], [[], '2026-12-22']); // 重新整理也不必再問
assert.equal((await ask('00111', { range: '1y', adj: true }))[1].length, 1); // 只多問除權息
assert.deepEqual((await ask('00111', { range: '3mo', adj: true }))[1], []);

clock = at('2026-12-24T10:00:00'); D = await reload(); // 隔天：只補新的，接起來跟整段重抓一樣
[r, c] = await ask('00111', { range: '1y', adj: true });
assert.deepEqual(c, ['Price 2026-12-22~2026-12-24', 'DividendResult 2026-12-22~2026-12-24']);
assert.equal(last(r), '2026-12-23');
const joined = r.points;
for (const k of Object.keys(box)) delete box[k];
D = await reload();
assert.deepEqual((await ask('00111', { range: '1y', adj: true }))[0].points, joined);

const ride = { range: 'custom', start: '2020-01-01', end: '2020-12-31' }; // 固定歷史期間：永遠不過期，也不影響最新的那份
assert.equal((await ask('00111', ride))[1].length, 1);
clock = at('2027-03-01T20:00:00'); D = await reload();
assert.deepEqual((await ask('00111', ride))[1], []);

// 6. 忙線：有舊資料就先用並標日期；沒有就老實說，不拿假資料充數，也不叫人檢查網路（超量回應沒有 CORS 標頭，看起來像斷線）
api = () => { throw new TypeError('Failed to fetch'); };
[r] = await ask('00111', { range: '3mo' });
assert.equal(r.stale, '2026-12-23');
await assert.rejects(D.loadStock('1111', { range: '3mo' }), /太多人在問/);
await assert.rejects(D.loadStock('00111', { range: '5y' }), /太多人在問/); // 舊資料蓋不到的期間不能硬用
online(false);
await assert.rejects(D.loadStock('1111', { range: '3mo' }), /斷線/);
online(true);
api = () => [];
await assert.rejects(D.loadStock('9999', { range: '3mo' }), /代號不存在/);

// 7. 美股：一次請求就有含息價；配息或分割後過去的價格會重算，接不起來要整段重抓
for (const k of Object.keys(box)) delete box[k];
clock = at('2026-12-23T08:00:00'); D = await reload();
let factor = 1, posted = '2026-12-22'; // 資料源目前更新到哪一天
api = (q) => {
  assert.equal(q.dataset, 'USStockPrice');
  const out = [];
  for (let t = RealDate.parse(q.start_date); t <= RealDate.parse(q.end_date); t += 864e5) {
    const d = new RealDate(t), day = d.toISOString().slice(0, 10);
    if (![0, 6].includes(d.getUTCDay()) && day <= posted) out.push({ date: day, Close: price(day) * factor * (day === '2026-11-10' ? 0.4 : 1), Adj_Close: price(day) * factor * 0.9, Volume: 5e6 });
  }
  return out;
};
[r, c] = await ask('brk.b', { range: '1y' });
assert.deepEqual([c, r.code, r.us, last(r)], [['USStockPrice 2025-12-23~2026-12-23'], 'BRK-B', true, '2026-12-22']);
const dip = r.points.find((p) => p.t === at('2026-11-10T13:30:00') / 1000);
assert.equal(dip.c, price('2026-11-10') * 0.4); // 單日腰斬是真的，不能當成分割還原掉
r = (await ask('BRK-B', { range: '1y', adj: true }))[0];
assert.deepEqual([calls.length, r.points[0].c], [0, price('2025-12-23') * 0.9]);
clock = at('2026-12-24T07:30:00'); D = await reload(); // 早上 7 點半還沒更新：問一次，一小時內不重複問
assert.equal((await ask('BRK-B', { range: '1y' }))[1].length, 1);
clock += 600e3; D = await reload();
assert.equal((await ask('BRK-B', { range: '1y' }))[1].length, 0);
clock += 3600e3; posted = '2026-12-23'; D = await reload();
[r, c] = await ask('BRK-B', { range: '1y' });
assert.deepEqual([c, last(r)], [['USStockPrice 2026-12-22~2026-12-24'], '2026-12-23']);
clock += 8 * 3600e3; D = await reload();
assert.equal((await ask('BRK-B', { range: '1y' }))[1].length, 0);
clock = at('2026-12-25T09:00:00'); posted = '2026-12-24'; factor = 0.1; D = await reload(); // 一股拆十股
[r, c] = await ask('BRK-B', { range: '1y' });
assert.deepEqual(c, ['USStockPrice 2026-12-23~2026-12-25', 'USStockPrice 2025-12-23~2026-12-25']);
assert.ok(r.points.every((p) => p.c < 7));
assert.equal(D.lastUpdate(at('2026-12-21T20:00:00'), true) * 1000, at('2026-12-19T07:00:00')); // 週日、週一早上沒有新收盤

// 8. 空間滿了照樣能玩；存太多會清掉最舊的
api = market;
box.__full = true;
assert.equal((await ask('1111', { range: '3mo' }))[0].zhName, '甲公司');
delete box.__full;
for (let i = 0; i < 70; i++) { clock += 1000; await D.loadStock(String(3000 + i), { range: '3mo' }); }
const kept = Object.keys(box).filter((k) => k.startsWith('stockcoaster.px.'));
assert.ok(kept.length <= 62 && kept.includes('stockcoaster.px.3069') && !kept.includes('stockcoaster.px.3000'), String(kept.length));

// 由 test_data.py 呼叫：驗證前端的資料處理，不連線。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [, , pub, input] = process.argv;
const { expected, rides } = JSON.parse(fs.readFileSync(input));
globalThis.location = new URL('https://stockcoaster.sectools.tw/');
const calls = [];
let api = () => { throw new TypeError('offline'); };
const files = { 'rides.json': rides }; // 建置時才產生的檔案
globalThis.fetch = async (u) => {
  const url = String(u);
  calls.push(url);
  if (url.startsWith('https://api.finmindtrade.com')) return api(new URL(url));
  const name = url.split('/public/')[1].split('?')[0];
  if (name in files) return Response.json(files[name]);
  const f = path.join(pub, name);
  return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response('', { status: 404 });
};
const D = await import(pathToFileURL(path.join(pub, 'data.js')).href);
const now = Date.now() / 1000;

// 1. 前端的還原權息要跟 Python（靜態頁報酬表）一模一樣
for (const [slug, last] of Object.entries(expected)) {
  const s = JSON.parse(fs.readFileSync(path.join(pub, `data/ride-${slug}.json`)));
  const pts = D.adjustSplits(D.applyEvents(D.unpack(s), s.ev));
  assert.equal(pts.length, last.length);
  pts.forEach((p, i) => {
    assert.ok(Math.abs(p.c / last[i][1] - 1) < 1e-9, `${slug} ${last[i][0]}`);
    assert.equal(new Date((p.t + 8 * 3600) * 1000).toISOString().slice(0, 10), last[i][0]);
  });
}

// 2. 手算的例子：100 元配息 10 元、隔天不動 → 含息報酬 0%
const flat = [[1, 100], [2, 100], [3, 90], [4, 90]].map(([d, c]) => ({ t: Date.parse(`2026-01-0${d}T13:30:00+08:00`) / 1000, o: c, h: c, l: c, c, v: 1 }));
assert.deepEqual(D.applyEvents(flat, [['2026-01-03', 0.9]]).map((p) => p.c), [90, 90, 90, 90]);
assert.deepEqual(D.applyEvents(flat, [['2026-02-01', 0.5]]).map((p) => p.c), [100, 100, 90, 90]); // 還沒發生的不算

// 3. 更新時間：週末退回週五傍晚；平日收盤資料出來前退回前一天
const at = (s) => Date.parse(s + '+08:00');
assert.equal(D.lastUpdate(at('2026-12-20T12:00:00')) * 1000, at('2026-12-18T18:30:00'));
assert.equal(D.lastUpdate(at('2026-12-22T18:00:00')) * 1000, at('2026-12-21T18:30:00'));
assert.equal(D.lastUpdate(at('2026-12-22T19:00:00')) * 1000, at('2026-12-22T18:30:00'));

// 4. 名場面完全不碰外部資料源
const ride = await D.loadStock('0050', { range: 'custom', start: '2020-01-01', end: '2020-12-31' });
assert.equal(ride.points.length, 245);
assert.ok(!calls.some((u) => u.includes('finmind')));

// 5. 對齊：對手比較晚上市就從那天開始比
const mk = (n, from) => ({ zhName: n, displayName: n, code: n, points: Array.from({ length: 60 - from }, (_, i) => ({ t: 1.7e9 + (i + from) * 86400, c: 10 + i })) });
const pair = D.pairUp(mk('甲', 0), mk('乙', 30));
assert.equal(pair.points.length, 30);
assert.equal(pair.rival.closes.length, 30);
assert.equal(pair.rival.closes[0], 10);
assert.equal(pair.rival.late, '乙');

// 6. 快照：夠新就不問外部；過期而資料源掛掉時，用舊的並標示日期；真的什麼都沒有就老實說，不拿假資料充數
const day = (n) => new Date((now - n * 86400) * 1000).toISOString().slice(0, 10);
const snap = (code, built) => ({ code, name: '測試' + code, built, base: day(400), last: day(1), d: [0, ...Array(399).fill(1)], c: Array(400).fill(50), v: Array(400).fill(1), ev: [] });
files['data/index.json'] = { built: { 1111: Math.floor(now), 2222: 1.6e9 } };
files['data/1111.json'] = snap('1111', Math.floor(now));
files['data/2222.json'] = snap('2222', 1.6e9);
const D2 = await import(pathToFileURL(path.join(pub, 'data.js')).href + '?fresh');
calls.length = 0;
assert.equal((await D2.loadStock('1111', { range: '3mo' })).stale, '');
assert.ok(!calls.some((u) => u.includes('finmind')));
assert.equal((await D2.loadStock('2222', { range: '3mo' })).stale, day(1));
const online = (v) => Object.defineProperty(globalThis, 'navigator', { value: { onLine: v }, configurable: true });
online(false);
await assert.rejects(D2.loadStock('3333', { range: '3mo' }), /斷線/);
online(true); // 超過查詢上限的回應沒有 CORS 標頭，瀏覽器會丟 TypeError：不能叫人檢查網路
await assert.rejects(D2.loadStock('3333', { range: '3mo' }), /太多人在問/);
api = () => Response.json({ msg: 'Requests reach the upper limit.', status: 402 }, { status: 402 });
await assert.rejects(D2.loadStock('3333', { range: '3mo' }), /太多人在問/);

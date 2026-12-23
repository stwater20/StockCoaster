// 由 test_pages.py 呼叫：瀏覽器端的試算要跟 tools.py 一致，另外檢查開盤狀態
import assert from 'node:assert/strict';
import fs from 'node:fs';
globalThis.location = { hostname: 'test', search: '' };
const { limits } = await import('../public/limit.js');
const { dca, startOf } = await import('../public/dca.js');
const { at, status } = await import('../public/hours.js');
const { refs, days, series, want } = JSON.parse(fs.readFileSync(0, 'utf8'));

let i = 0;
for (const r of refs) for (const [p, k] of [[10, 'stock'], [10, 'etf'], [20, 'etf']]) for (const d of days) assert.deepEqual(limits(r, p, k, d), want.limits[i++], `${r} ${p} ${k} ${d}`);

const end = series.at(-1)[0];
[1, 3, 5, 10].forEach((y, j) => {
  const pts = series.filter(([d]) => d >= startOf(end, y)).map(([d, c]) => ({ t: Date.parse(`${d}T13:30:00+08:00`) / 1000, c }));
  const g = dca(pts, 5000), [n, value, irr, lump] = want.dca[j];
  assert.equal(g.n, n);
  assert.equal(n, y * 12);
  assert.ok(Math.abs(g.value / value - 1) < 1e-9);
  assert.ok(Math.abs(g.irr - irr) < 1e-6);
  assert.ok(Math.abs(g.lump / g.paid - 1 - lump) < 1e-9);
});

const cal = { tw: ['2026-12-25', '2027-01-01'], us: ['2026-12-25', '2027-01-01'], half: ['2026-12-24'] };
const tpe = (s) => Date.parse(`${s}:00+08:00`), show = (s) => [s.open, new Date(s.start).toISOString(), new Date(s.end).toISOString()];
assert.equal(at('2027-07-01', '09:30', 'America/New_York'), tpe('2027-07-01T21:30')); // 夏令
assert.equal(at('2027-01-05', '09:30', 'America/New_York'), tpe('2027-01-05T22:30')); // 冬令
assert.equal(at('2027-03-15', '09:30', 'America/New_York'), tpe('2027-03-15T21:30')); // 換夏令後第一天
assert.equal(status('tw', cal, tpe('2026-12-24T10:00')).open, true);
assert.equal(status('tw', cal, tpe('2026-12-24T13:30')).start, tpe('2026-12-28T09:00')); // 25 日休市，接著週末
assert.deepEqual(show(status('us', cal, tpe('2026-12-25T01:30'))), [true, '2026-12-24T14:30:00.000Z', '2026-12-24T18:00:00.000Z']); // 聖誕夜提早收
assert.equal(status('us', cal, tpe('2026-12-25T02:30')).start, tpe('2026-12-28T22:30'));

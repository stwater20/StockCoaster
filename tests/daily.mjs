// 由 test_data.py 呼叫：每日神秘股的出題與戰績規則。
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const box = {};
globalThis.localStorage = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; } };
const file = pathToFileURL(path.join(process.argv[2], 'daily.js')).href;
let D = await import(file);
const at = (s) => Date.parse(s + '+08:00');
const first = at('2026-12-23T00:00:00');

// 台北午夜換題；第 1 題之前的人也拿到第 1 題
assert.equal(D.puzzle(at('2026-12-01T12:00:00')).n, 1);
assert.equal(D.puzzle(at('2026-12-23T23:59:59')).n, 1);
assert.equal(D.puzzle(at('2026-12-24T00:00:00')).n, 2);

// 每一題都合法：五個不重複選項、包含答案、同一天每個人都一樣、短期內不重複同一檔
const recent = [];
for (let i = 0; i < 400; i++) {
  const p = D.puzzle(first + i * 864e5);
  assert.equal(new Set(p.options).size, 5);
  assert.ok(p.options.includes(p.code) && p.options.every((c) => D.NAME[c]) && p.name && p.kind, JSON.stringify(p));
  assert.deepEqual(D.puzzle(first + i * 864e5 + 5e6), p);
  assert.match(p.start, /^20(1[7-9]|2[0-5])-(01|04|07|10)-01$/);
  assert.equal(+p.end.slice(0, 4), +p.start.slice(0, 4) + 1);
  if (i < 366) assert.ok(!recent.slice(-13).includes(p.code), `${i} ${p.code}`);
  recent.push(p.code);
}
// 答案的位置要夠平均，不能老是同一格
const pos = [0, 0, 0, 0, 0];
for (let i = 0; i < 366; i++) { const p = D.puzzle(first + i * 864e5); pos[p.options.indexOf(p.code)]++; }
assert.ok(Math.min(...pos) > 45, pos.join());

// 遮名字：起點 100、比例不變、看不到真名
const p1 = D.puzzle(first);
const d = { code: '2330', zhName: '台積電', displayName: '台積電 2330', points: [{ t: 1, o: 500, h: 500, l: 500, c: 500, v: 1 }, { t: 2, o: 550, h: 550, l: 550, c: 550, v: 1 }] };
const m = D.disguise(d, p1);
assert.deepEqual(m.points.map((x) => Math.round(x.c * 1e6) / 1e6), [100, 110]);
assert.ok(![m.code, m.zhName, m.displayName].join().match(/2330|台積電/));
assert.equal(d.points[0].c, 500); // 不能改到原本的資料

// 戰績：連勝、漏一天、三次猜錯、重新整理不會多出機會
const day = (i) => D.puzzle(first + i * 864e5);
const wrong = (p) => p.options.filter((c) => c !== p.code);
let s = D.guess(day(0), wrong(day(0))[0]);
assert.deepEqual([s.win, s.wrong.length, D.hint(day(0), s).includes(day(0).kind)], [null, 1, true]);
D = await import(file + '?reload');
assert.equal(D.record(day(0)).wrong.length, 1);
s = D.guess(day(0), day(0).code);
assert.deepEqual([s.win, s.streak, s.played, D.marks(s)], [true, 1, 1, '🟥🟩']);
assert.equal(D.guess(day(0), day(0).code).played, 1); // 猜完不能再算一次
s = D.guess(day(1), day(1).code);
assert.deepEqual([s.streak, s.best], [2, 2]);
assert.equal(D.record(day(3)).streak, 0); // 漏一天
for (const c of wrong(day(2)).slice(0, 3)) s = D.guess(day(2), c);
assert.deepEqual([s.win, s.streak, s.best, s.played, s.wins], [false, 0, 2, 3, 2]);
box['stockcoaster.daily'] = '{壞掉';
D = await import(file + '?broken');
assert.equal(D.record(day(0)).played, 0);

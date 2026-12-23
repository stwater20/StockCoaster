// 由 test_data.py 呼叫：失速列車的車票連結和「誰被甩飛」。
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const C = await import(pathToFileURL(path.join(process.argv[2], 'crew.js')).href);
const crew = [{ n: '阿明', f: 0 }, { n: '小美👻', f: 1 }, { n: 'Bob <b>', f: 9 }];
const t = { code: '2330', vs: '', start: '2025-12-22', end: '2026-12-22', round: 3, pay: 0, crew };

// 車票：來回不變、只用聊天軟體不會切斷的字元、結尾是英數字；十個人也不會太長
for (const x of [t, { ...t, code: 'BRK-B', vs: '0050', pay: 3, round: 999 }, { ...t, crew: Array.from({ length: 10 }, (_, i) => ({ n: '一二三四五六七八九十', f: i })) }]) {
  const s = C.encode(x);
  assert.deepEqual(C.decode(s), x);
  assert.match(s, /^[\w.-]+[0-9A-Za-z]$/);
  assert.ok(s.length < 520, String(s.length));
}
// 被截斷、亂改的車票一律不收，不能讓頁面壞掉
const good = C.encode(t).split('.');
const swap = (i, v) => good.map((x, k) => (k === i ? v : x)).join('.');
for (const bad of ['', 'abc', good.slice(0, 5).join('.'), swap(0, ''), swap(0, '%%%'), swap(0, '_w'), swap(1, 'javascript'), swap(1, '2330_2330'), swap(1, '../x'),
  swap(2, '20251322'), swap(2, '20270101'), swap(3, '2026'), swap(4, '0'), swap(4, '1.5'), swap(4, '1e9'), swap(5, '4'), swap(5, '-1'),
  C.encode({ ...t, crew: Array(11).fill(crew[0]) }), C.encode({ ...t, crew: [{ n: '', f: 0 }] }), C.encode({ ...t, crew: [{ n: 'x', f: 20 }] })]) {
  assert.equal(C.decode(bad), null, bad);
}

// 綽號
assert.equal(C.cleanName('  阿\u202e明\n '), '阿明');
assert.equal([...C.cleanName('😀'.repeat(20))].length, C.NAME_MAX);
assert.deepEqual(C.splitNames('阿明、小美 大雄,Big Bob\n胖虎，'), ['阿明', '小美', '大雄', 'Big Bob', '胖虎']);

// 人數不夠找路人補
const five = C.board(crew);
assert.deepEqual([five.length, five.filter((m) => m.npc).length], [5, 2]);
assert.equal(C.board(Array(8).fill(crew[0])).length, 8);

// 走勢：第 40、80、120、160 天大跌，其他天小漲；第 100 天是除權息缺口，不算
let p = 100;
const chg = { 40: -0.05, 80: -0.09, 100: -0.2, 120: -0.04, 160: -0.07 };
const closes = Array.from({ length: 200 }, (_, i) => (i ? (p *= 1 + (chg[i] ?? 0.002)) : p));
const skip = (r) => r < -0.105;
const a = C.fates(closes, five, 'x|1', skip);
assert.deepEqual(a.out.map((x) => x.day), [40, 80, 120, 160]);
assert.ok(Math.abs(a.out[1].chg + 0.09) < 1e-9);
assert.deepEqual([...a.out.map((x) => x.who), ...a.stay].sort(), [0, 1, 2, 3, 4]);
assert.equal(new Set(a.out.map((x) => x.land)).size, 4);
assert.deepEqual(C.fates(closes, five, 'x|1', skip), a); // 同一張車票，結局一定一樣
assert.ok(five[C.payer(five, a.out)].npc === false);
assert.equal(C.payer(five, a.out.filter((x) => five[x.who].npc)), -1);

// 換一班就重新洗牌，而且每個人撐到最後的機會差不多
const win = Array(5).fill(0), first = Array(5).fill(0);
for (let r = 1; r <= 2000; r++) { const f = C.fates(closes, five, `x|${r}`, skip); win[f.stay[0]]++; first[f.out[0].who]++; }
for (const k of [win, first]) assert.ok(Math.min(...k) > 320 && Math.max(...k) < 480, k.join());

// 只有十個交易日、十個人也不能當掉；一路漲也要有人飛出去
const short = C.fates(closes.slice(0, 10), C.board(Array(10).fill(crew[0])), 's');
assert.equal(short.out.length + short.stay.length, 10);
assert.ok(short.stay.length >= 1 && new Set(short.out.map((x) => x.day)).size === short.out.length);
assert.equal(C.fates(Array.from({ length: 60 }, (_, i) => 100 + i), five, 'up').out.length, 4);

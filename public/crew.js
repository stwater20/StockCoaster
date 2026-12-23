// 失速列車的揪團規則：名單、車票連結、誰在哪一天被甩飛。
// 沒有資料庫：整團名單都寫在連結裡，結果由「名單＋股票＋期間＋班次」算出來，所以同一條連結不管誰打開，結局都一樣。
import { L } from './i18n.js';

export const MAX = 10, NAME_MAX = 10, FULL = 5; // 不到 FULL 人就找路人補滿
// 順序寫進連結了：只能往後加，不能插隊或刪除，否則以前的車票會換人
export const FACES = ['🐻', '🐱', '🐸', '🧓', '🦖', '🐧', '🥬', '🧑', '👵', '🐶'];
export const PAY = [
  { ico: '🧋', name: L('請喝珍奶', 'buys bubble tea') },
  { ico: '🍗', name: L('買雞排', 'buys fried chicken') },
  { ico: '🍽️', name: L('負責洗碗', 'does the dishes') },
  { ico: '😎', name: L('純好玩', 'nothing, just for fun') },
];
export const NO_PAY = 3;
const NPC = [[L('韭菜', 'Leek'), 6], [L('菜籃族阿嬤', 'Grandma'), 8], [L('隔壁老王', 'Neighbor Bob'), 7], [L('路過的狗', 'Stray dog'), 9]];
const LANDINGS = L([
  '掉進珍奶攤，老闆問要不要加珍珠', '卡在 101 塔尖，順便看風景', '落在垃圾車上，聽了一路〈少女的祈禱〉', '掉進廟口辦桌，直接坐下來開吃',
  '降落在便利商店門口，順便繳了電費', '被外送員接住，十分鐘後送達', '掉在三寶的機車後座，比車上還可怕', '飛進夜市撈金魚攤，被紙網撈起來',
  '掛在電線桿上，等台電來救', '掉進溫泉池，決定不回車上了', '落在號子門口，剛好趕上收盤', '飛到玉山山頂，手機只剩一格訊號',
], [
  'fell into a bubble tea stand and was asked about extra pearls', 'got stuck on the tip of Taipei 101, nice view though', 'landed on a garbage truck playing Für Elise all the way home',
  'dropped into a temple banquet and started eating', 'landed outside a 7-Eleven and paid the electric bill', 'was caught by a delivery rider, arriving in ten minutes',
  'landed on the back of a wrong-way scooter, scarier than the train', 'splashed into a night market goldfish stall', 'is hanging from a power line, waiting for help',
  'fell into a hot spring and decided to stay', 'landed at a brokerage just in time for the close', 'ended up on top of Yushan with one bar of signal',
]);

// 綽號：去掉控制字元和會讓文字倒著顯示的字元，太長就截斷
export function cleanName(s) {
  const t = String(s ?? '').normalize('NFC').replace(/[\p{Cc}\p{Zl}\p{Zp}\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/gu, '').replace(/\s+/g, ' ').trim();
  return [...t].slice(0, NAME_MAX).join('').trim();
}
// 一次貼好幾個人也可以：阿明、小美 大雄
export const splitNames = (s) => String(s).split(/[,，、;；\n\t]+|\s{2,}/).flatMap((x) => (/[A-Za-z]/.test(x) ? [x] : x.split(/\s+/))).map(cleanName).filter(Boolean);

const b64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
const day8 = (d) => d.replaceAll('-', '');
const CODE = /^(\d[0-9A-Z]{3,5}|[A-Z]{1,5}(-[A-Z])?)$/;

// 車票：<名單>.<股票>[_對手].<起>.<迄>.<班次>.<誰請客>。結尾是數字，聊天軟體才不會把網址切斷
export function encode(t) {
  return [b64(t.crew.map((m) => m.f.toString(36) + m.n).join('\n')), t.code + (t.vs ? `_${t.vs}` : ''), day8(t.start), day8(t.end), t.round, t.pay].join('.');
}
export function decode(s) {
  try {
    const p = String(s).split('.');
    if (p.length !== 6) return null;
    const [code, vs = ''] = p[1].split('_');
    const date = (x) => {
      const d = /^(\d{4})(\d\d)(\d\d)$/.exec(x)?.slice(1).join('-');
      return d && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d ? d : null;
    };
    const t = { code, vs, start: date(p[2]), end: date(p[3]), round: +p[4], pay: +p[5],
      crew: unb64(p[0]).split('\n').map((x) => ({ f: parseInt(x[0], 36), n: cleanName(x.slice(1)) })) };
    const ok = CODE.test(code) && (!vs || (CODE.test(vs) && vs !== code)) && t.start && t.end && t.start < t.end
      && Number.isInteger(t.round) && t.round >= 1 && t.round <= 999 && PAY[t.pay]
      && t.crew.length >= 1 && t.crew.length <= MAX && t.crew.every((m) => m.n && FACES[m.f]);
    return ok ? t : null;
  } catch { return null; } // 網址被截斷或亂改
}
export const sameTrip = (a, b) => ['code', 'vs', 'start', 'end'].every((k) => (a[k] || '') === (b[k] || ''));

// 湊滿一車：人數不夠就找路人
export function board(crew) {
  const all = crew.map((m) => ({ ...m, npc: false }));
  for (const [n, f] of NPC) if (all.length < FULL) all.push({ n, f, npc: true });
  return all;
}

function dice(text) { // FNV-1a 當種子
  let s = 2166136261;
  for (const c of new TextEncoder().encode(text)) s = Math.imul(s ^ c, 16777619) >>> 0;
  s ||= 1;
  const next = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  for (let i = 0; i < 8; i++) next();
  return next;
}
function shuffle(a, rnd) {
  const out = [...a];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

// 期間內跌最慘的幾天，每天甩飛一個人，最後剩一個。
// closes：實際收盤；skip(chg)：除權息、減資這種不是真的下跌的缺口
export function fates(closes, people, seed, skip = () => false) {
  const rnd = dice(seed), N = closes.length;
  const need = Math.min(people.length - 1, Math.max(0, Math.floor((N - 3) / 2)));
  const drops = [];
  for (let d = 2; d < N; d++) { const chg = closes[d] / closes[d - 1] - 1; if (!skip(chg)) drops.push({ day: d, chg }); }
  drops.sort((a, b) => a.chg - b.chg || a.day - b.day);
  let days = [];
  for (let gap = Math.max(2, Math.floor(N / (need * 3 || 1))); gap >= 1 && days.length < need; gap >>= 1) { // 盡量錯開，不要兩個人擠在一起飛
    days = [];
    for (const x of drops) if (days.length < need && days.every((y) => Math.abs(y.day - x.day) >= gap)) days.push(x);
  }
  days.sort((a, b) => a.day - b.day);
  const order = shuffle(people.map((_, i) => i), rnd), spots = shuffle(LANDINGS, rnd);
  return { out: days.map((x, i) => ({ ...x, who: order[i], land: spots[i % spots.length] })), stay: order.slice(days.length).sort((a, b) => a - b) };
}
// 第一個被甩飛的「自己人」要請客，路人不算
export const payer = (people, out) => out.find((x) => !people[x.who].npc)?.who ?? -1;

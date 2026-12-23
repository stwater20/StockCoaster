// 成績圖卡：1080×1080。底圖用 270×270 畫好再放大成像素風，文字用原尺寸疊上去才清楚。
import { L as T, SUP as UP, SDOWN as DOWN } from './i18n.js';
import { carSprite } from './pixel.js';

const S = 1080, L = 270, K = S / L;
const FONT = '-apple-system, BlinkMacSystemFont, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
const RIVAL = '#4cc9ff';
const pct = (r) => `${r >= 0 ? '+' : ''}${(r * 100).toFixed(1)}%`;
const tone = (r) => (r >= 0 ? UP : DOWN);

function scene(o) {
  const c = document.createElement('canvas');
  c.width = c.height = L;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, L);
  sky.addColorStop(0, '#12132f'); sky.addColorStop(0.6, (o.ret >= 0 ? UP : DOWN) === '#ff5a68' ? '#4a2352' : '#123b4a'); sky.addColorStop(1, '#1a1c3a');
  g.fillStyle = sky; g.fillRect(0, 0, L, L);
  let seed = 11;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${0.2 + rnd() * 0.6})`; g.fillRect((rnd() * L) | 0, (rnd() * 180) | 0, 1, 1); }

  // 軌道：x 12~258、y 118~186，地面 y 200
  const x0 = 12, x1 = 250, y0 = 120, y1 = 184, ground = 200;
  const all = o.rival ? o.closes.concat(o.rival.closes) : o.closes;
  const lo = Math.min(...all), hi = Math.max(...all);
  const at = (arr, x) => { const u = ((x - x0) / (x1 - x0)) * (arr.length - 1), i = Math.floor(u); return arr[i] + ((arr[i + 1] ?? arr[i]) - arr[i]) * (u - i); };
  const Y = (arr, x) => Math.round(y1 - ((at(arr, x) - lo) / (hi - lo || 1)) * (y1 - y0));
  for (let x = 0; x < L; x += 9) { // 城市剪影
    const h = 8 + ((rnd() * 22) | 0);
    g.fillStyle = '#20234a'; g.fillRect(x, ground - h, 8, h);
    g.fillStyle = '#ffd76a'; for (let y = ground - h + 2; y < ground - 2; y += 3) for (let q = 1; q < 7; q += 2) if (rnd() < 0.3) g.fillRect(x + q, y, 1, 1);
  }
  g.fillStyle = '#5b608c';
  for (let x = x0; x <= x1; x += 9) { const y = Y(o.closes, x); g.fillRect(x, y + 2, 1, ground - y - 2); }
  g.fillStyle = '#1f7a4d'; g.fillRect(0, ground, L, 2);
  if (o.rival) {
    let p = Y(o.rival.closes, x0);
    g.fillStyle = RIVAL;
    for (let x = x0; x <= x1; x++) { const y = Y(o.rival.closes, x); if (x % 4 < 3) g.fillRect(x, Math.min(p, y), 1, Math.abs(p - y) + 1); p = y; }
  }
  let prev = Y(o.closes, x0);
  for (let x = x0; x <= x1; x++) {
    const y = Y(o.closes, x);
    g.fillStyle = y <= prev ? UP : DOWN;
    g.fillRect(x, Math.min(prev, y), 1, Math.abs(prev - y) + 2);
    prev = y;
  }
  if (o.rival) g.drawImage(carSprite(o.rival.pax, true), x1 - 7, Y(o.rival.closes, x1) - 14);
  const back = o.rival && Math.abs(Y(o.rival.closes, x1) - Y(o.closes, x1)) < 16 ? 17 : 2; // 兩台太近就錯開，不互相遮住
  for (let k = 2; k >= 0; k--) { const x = x1 - back - k * 15; g.drawImage(carSprite(o.pax, k === 0), x - 7, Y(o.closes, x) - 14); }
  return c;
}

const soft = 'rgba(255,255,255,.72)';
const writer = (g) => (s, x, y, size, color, weight = 700, align = 'left', max = S - 120) => {
  g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = align;
  const w = g.measureText(s).width;
  if (w > max) g.font = `${weight} ${Math.floor((size * max) / w)}px ${FONT}`; // 長名稱自動縮小，不超出圖卡
  g.fillText(s, x, y);
};
function footer(text) {
  text('stockcoaster.sectools.tw', 60, 1026, 34, '#ffb020');
  text(T('歷史走勢回顧，非投資建議', 'Historical prices. Not investment advice'), S - 60, 1026, 26, soft, 500, 'right', 420);
}

// 失速列車的名次表：最多 10 個人，6 個以上排兩欄
export function drawCrewCard(o) {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'), text = writer(g);
  g.imageSmoothingEnabled = false;
  const sky = g.createLinearGradient(0, 0, 0, S);
  sky.addColorStop(0, '#1a1030'); sky.addColorStop(0.55, '#5a1e3c'); sky.addColorStop(1, '#1a1c3a');
  g.fillStyle = sky; g.fillRect(0, 0, S, S);
  // 走勢當背景，淡淡的就好
  const lo = Math.min(...o.closes), hi = Math.max(...o.closes);
  g.beginPath();
  o.closes.forEach((p, i) => g.lineTo((i / (o.closes.length - 1)) * S, 940 - ((p - lo) / (hi - lo || 1)) * 620));
  g.lineWidth = 8; g.strokeStyle = 'rgba(255,255,255,.1)'; g.stroke();
  text(T('🚨 失速列車', '🚨 Runaway train'), 60, 96, 38, '#ffb020');
  text(T(`第 ${o.round} 班`, `Run ${o.round}`), S - 60, 96, 34, soft, 600, 'right', 300);
  text(o.title, 60, 196, 70, '#fff', 800);
  text(`${o.name}　${o.period}`, 60, 252, 32, soft, 500);
  const two = o.rows.length > 5, w = two ? 468 : S - 120, h = two ? 118 : 126;
  o.rows.forEach((r, i) => {
    const x = 60 + (two && i >= 5 ? w + 24 : 0), y = 296 + (two ? i % 5 : i) * (h + 12);
    g.fillStyle = r.rank === 1 ? 'rgba(255,176,32,.28)' : r.pay ? 'rgba(255,90,104,.3)' : 'rgba(255,255,255,.1)';
    g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, 24) : g.rect(x, y, w, h); g.fill();
    text(r.rank === 1 ? '🏆' : `${r.rank}`, x + 44, y + h / 2 + 15, 42, '#ffb020', 800, 'center', 60);
    g.drawImage(carSprite(r.face, r.rank === 1), x + 82, y + h / 2 - 38, 70, 75);
    const pay = r.pay ? `${r.pay.ico} ${r.pay.name}` : '';
    text(r.name, x + 172, y + 54, 40, '#fff', 800, 'left', w - 190);
    text(two && pay ? pay : [r.note, pay].filter(Boolean).join('　'), x + 172, y + 95, 28, soft, 500, 'left', w - 190);
  });
  footer(text);
  return c;
}

export function drawCard(o) {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'), text = writer(g);
  g.imageSmoothingEnabled = false;
  g.drawImage(scene(o), 0, 0, L * K, L * K);
  g.textBaseline = 'alphabetic';
  text(T('股市雲霄飛車', 'StockCoaster'), 60, 92, 34, '#ffb020');
  text(o.period, S - 60, 92, 30, soft, 500, 'right', 520);
  if (o.rival) {
    const mid = S / 2;
    [[60, 'left', o.name, o.ret, '#fff'], [S - 60, 'right', o.rival.name, o.rival.ret, RIVAL]].forEach(([x, al, n, r, col]) => {
      text(n, x, 196, 56, col, 800, al, mid - 130);
      text(pct(r), x, 318, 108, tone(r), 800, al, mid - 110);
    });
    text('VS', mid, 262, 54, '#ffb020', 900, 'center');
    text(T(`${o.headline}（含股利）`, `${o.headline} (dividends included)`), mid, 400, 44, '#fff', 700, 'center');
  } else {
    text(o.name, 60, 200, 74, '#fff', 800);
    text(pct(o.ret), 60, 350, 150, tone(o.ret), 800);
    text(T('期間漲跌，不含股利', 'Price change, dividends not included'), 60, 404, 32, soft, 500);
  }
  // 三格數據
  const w = 304, gap = 24;
  o.stats.forEach(([k, v, col], i) => {
    const x = 60 + i * (w + gap), y = 836;
    g.fillStyle = 'rgba(255,255,255,.1)';
    g.beginPath(); g.roundRect ? g.roundRect(x, y, w, 128, 24) : g.rect(x, y, w, 128); g.fill();
    text(k, x + w / 2, y + 44, 28, soft, 500, 'center', w - 24);
    text(v, x + w / 2, y + 102, 48, col || '#fff', 800, 'center', w - 24);
  });
  footer(text);
  return c;
}

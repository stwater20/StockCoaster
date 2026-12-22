// 地圖：每張有自己的遠景（far）、路邊的「成交量建築」（day／peak）和地面配色。
// 路邊每個交易日一棟，高度代表成交量，屋頂紅綠代表當天漲跌；成交量最大的那天是地標（peak）。
import { hash, disc, mountains, hills, skyline, landmarks, taipei101, ferris } from './bg.js';
import { draw101 } from './taiwan.js';

const px = (g, c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };

// ---------- 阿里山 ----------
function cypress(g, x, base, w, h, col, tip) {
  px(g, '#5a3b26', x - 1, base - 5, 2, 5);
  const rows = h - 4;
  for (let r = 0; r < rows; r++) {
    const t = r / rows, tier = (r % 7) / 7; // 一層一層往外張開
    const half = Math.max(0, Math.round((w / 2) * (0.25 + 0.75 * t) * (0.55 + 0.45 * tier)));
    px(g, tier > 0.8 ? col[1] : col[0], x - half, base - h + r, half * 2 + 1, 1);
  }
  px(g, tip, x, base - h - 1, 1, 2);
}
function blossom(g, x, base, h, dark) {
  px(g, '#5a3b26', x, base - h, 2, h);
  g.fillStyle = dark ? '#d97aa6' : '#ffb3d1'; disc(g, x, base - h, 5);
  g.fillStyle = dark ? '#f3a6c8' : '#ffe0ec'; disc(g, x - 1, base - h - 2, 2);
}
const alishan = {
  ico: '🌲', name: ['阿里山', 'Alishan Forest'],
  sky: { dark: ['#1b1a3a', '#7a3b4e'], light: ['#7cc0ff', '#ffe6c4'] },
  ground: { dark: ['#2c5a35', '#234a2b', '#33271f', '#40322a'], light: ['#58b05a', '#3f9446', '#a87b52', '#946a45'] },
  train: { body: '#c8202e', stripe: '#fff1d0', name: 'ALISHAN' },
  far(ctx, o) {
    const { W, horizon, camX, time, dark } = o;
    mountains(ctx, o, { h: 78, col: dark ? '#2a2f5a' : '#8fb0d6', par: 0.05 });
    // 雲海：山腰之間慢慢流動
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = dark ? `rgba(200,190,235,${0.16 + k * 0.07})` : `rgba(255,255,255,${0.5 + k * 0.15})`;
      for (let x = 0; x < W; x++) {
        const wx = x + camX * (0.07 + k * 0.03) + time * (3 + k * 2);
        const y = horizon - 52 + k * 9 + Math.sin(wx * 0.03 + k * 2) * 4 + Math.sin(wx * 0.011) * 5;
        ctx.fillRect(x, Math.round(y), 1, 12);
      }
    }
    hills(ctx, o, { h: 42, col: dark ? '#1c3a34' : '#7fb58c', par: 0.18 });
    // 遠處的杉木林
    const par = 0.35, step = 6;
    for (let k = Math.floor((camX * par) / step) - 2; k < (camX * par + W) / step + 2; k++) {
      const h = 14 + Math.round(hash(k) * 20), x = Math.round(k * step - camX * par);
      ctx.fillStyle = hash(k + 9) > 0.5 ? (dark ? '#16302b' : '#5f9e74') : (dark ? '#1a3831' : '#6dab80');
      for (let r = 0; r < h; r += 2) { const half = Math.round((r / h) * 4); ctx.fillRect(x - half, horizon - h + r, half * 2 + 1, 2); }
    }
  },
  day(g, { cx, bx, base, w, h, tip, rnd, dark }) {
    if (h < 26 && rnd() < 0.35) { // 茶園
      for (let r = 0; r < 3; r++) for (let x = bx; x < bx + w; x += 3) px(g, r % 2 ? (dark ? '#2f7a45' : '#6cc46f') : (dark ? '#276a3b' : '#57b05b'), x + (r % 2), base - 3 - r * 2, 3, 2);
      return px(g, tip, cx, base - 9);
    }
    if (rnd() < 0.1) return blossom(g, cx, base, Math.min(h, 24), dark);
    const c = rnd();
    cypress(g, cx, base, w + 3, h + 4, c < 0.5 ? (dark ? ['#1f5238', '#2f7a52'] : ['#3a8f58', '#62b57c']) : (dark ? ['#24593a', '#38855a'] : ['#469a5f', '#74c28a']), tip);
  },
  peak(g, cx, base, h, dark) { // 神木
    const bark = dark ? '#6b4630' : '#8a5a3a', hi = dark ? '#8d6246' : '#b07c56', leaf = dark ? '#2c6a47' : '#3f9a60', leafHi = dark ? '#3f8a5e' : '#6cc489';
    for (let r = 0; r < h; r++) { const half = 3 + Math.round((r / h) ** 3 * 7); px(g, bark, cx - half, base - h + r, half * 2 + 1, 1); if (r % 3) px(g, hi, cx - 1 + (r % 5 ? 0 : 1), base - h + r); }
    for (const [dx, dy, r] of [[0, 0, 9], [-9, 9, 6], [9, 13, 6], [-7, 26, 4], [8, 30, 4]]) {
      px(g, bark, Math.min(cx, cx + dx), base - h + dy + 2, Math.abs(dx) + 1, 2);
      g.fillStyle = leaf; disc(g, cx + dx, base - h + dy, r); g.fillStyle = leafHi; disc(g, cx + dx - 1, base - h + dy - 2, Math.max(1, r - 4));
    }
    for (let x = cx - 14; x <= cx + 14; x += 4) px(g, '#c98a4b', x, base - 5, 1, 5);
    px(g, '#c98a4b', cx - 14, base - 4, 29, 1);
  },
};

// ---------- 墾丁 ----------
function palm(g, x, base, h, tip, dark) {
  for (let r = 0; r < h; r++) px(g, r % 3 ? '#a9794c' : '#8a5f38', x + Math.round(Math.sin((r / h) * 1.5) * 3), base - r, 2, 1);
  const tx = x + 3, ty = base - h;
  g.fillStyle = dark ? '#2f8a5a' : '#35b06a';
  for (const [dx, drop] of [[-1, 0.12], [-0.8, -0.35], [0.8, -0.35], [1, 0.12], [-0.6, 0.6], [0.6, 0.6]]) for (let t = 0; t < 7; t++) g.fillRect(Math.round(tx + dx * t), Math.round(ty + drop * t + t * t * 0.06), 2, 1);
  px(g, '#7a4a24', tx, ty + 1, 2, 2);
  px(g, tip, tx, ty - 3, 1, 2);
}
function lighthouse(g, cx, base, h, dark) {
  for (let r = 0; r < h - 12; r++) { const half = 4 + Math.round((r / h) * 3); px(g, dark ? '#d5dbee' : '#ffffff', cx - half, base - h + 12 + r, half * 2 + 1, 1); px(g, dark ? '#a3abc9' : '#d3deec', cx + half - 1, base - h + 12 + r, 2, 1); }
  px(g, '#2b3350', cx - 6, base - h + 10, 13, 2);
  px(g, '#ffe28a', cx - 3, base - h + 5, 7, 5);
  px(g, '#2b3350', cx - 4, base - h + 3, 9, 2); px(g, '#2b3350', cx - 2, base - h + 1, 5, 2); px(g, '#e83b4e', cx, base - h - 2, 1, 3);
  px(g, '#5a6a86', cx - 1, base - 7, 3, 7);
  for (let y = base - h + 22; y < base - 12; y += 12) px(g, '#5a6a86', cx, y, 1, 3);
}
const kenting = {
  ico: '🏝️', name: ['墾丁海邊', 'Kenting Beach'],
  sky: { dark: ['#0c1640', '#2a5a8a'], light: ['#2fa8ff', '#c9f6ff'] },
  ground: { dark: ['#8d7a58', '#7a6848', '#5d4e3a', '#6b5a44'], light: ['#f7dfa4', '#eccf8c', '#e2bd7c', '#d3ab69'] },
  train: null,
  far(ctx, o) {
    const { W, horizon, camX, time, dark } = o;
    // 大尖山
    const mx = Math.round(W * 0.72 - camX * 0.04);
    for (let k = -1; k < 4; k++) {
      const x0 = mx + k * 420;
      ctx.fillStyle = dark ? '#1b3550' : '#86b8c9';
      for (let i = -70; i <= 70; i++) { const h = 50 + Math.max(0, 34 - Math.abs(i) * 1.9) - Math.abs(i) * 0.25; ctx.fillRect(x0 + i, Math.round(horizon - h), 1, Math.round(h)); }
    }
    // 海面：由遠到近三層藍，加上閃光與浪花
    const top = horizon - 46;
    (dark ? ['#12406b', '#165080', '#1b6293'] : ['#2b9fd8', '#35b8e0', '#52d0e4']).forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(0, top + i * 14, W, 20); });
    for (let k = 0; k < 90; k++) {
      const d = hash(k + 400), y = Math.round(top + 2 + d * 40), sp = 0.1 + d * 0.25;
      const x = Math.round((((hash(k) * (W + 60) - camX * sp + Math.sin(time + k) * 3) % (W + 60)) + W + 60) % (W + 60) - 30);
      if (Math.sin(time * 1.6 + k * 1.7) < 0) continue;
      ctx.fillStyle = dark ? 'rgba(170,215,255,.5)' : 'rgba(255,255,255,.8)';
      ctx.fillRect(x, y, 2 + Math.round(d * 5), 1);
    }
    // 帆船
    const span = W + 160;
    for (let k = 0; k < 3; k++) {
      const x = Math.round(((hash(k + 31) * span - camX * 0.16 + time * (2 + k)) % span + span) % span - 60), y = top + 10 + k * 8 + Math.round(Math.sin(time * 1.2 + k));
      ctx.fillStyle = ['#ffffff', '#ffd23f', '#ff7a8a'][k];
      for (let r = 0; r < 12; r++) ctx.fillRect(x + 1, y - 13 + r, Math.round(r * 0.6) + 1, 1);
      ctx.fillStyle = dark ? '#c98a4b' : '#8a5a3a'; ctx.fillRect(x - 4, y, 13, 2); ctx.fillRect(x, y - 14, 1, 14);
    }
    // 沙灘與碎浪
    ctx.fillStyle = dark ? '#8d7a58' : '#f7dfa4'; ctx.fillRect(0, horizon - 7, W, 8);
    ctx.fillStyle = dark ? 'rgba(210,230,255,.7)' : '#ffffff';
    for (let x = 0; x < W; x++) ctx.fillRect(x, Math.round(horizon - 8 + Math.sin((x + camX * 0.35) * 0.09 + time) * 1.6), 1, 2);
    landmarks(ctx, o, 520, 0.3, (x, k) => {
      if (k % 2) return;
      lighthouse(ctx, x, horizon - 5, 48, dark);
      if (!dark) return;
      const a = time * 0.8; // 燈塔光束
      ctx.fillStyle = 'rgba(255,240,170,.13)';
      for (let r = 4; r < 90; r += 2) ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(horizon - 45 + Math.sin(a) * r * 0.12 - r * 0.05), 2, 2 + (r >> 3));
    });
  },
  day(g, { cx, bx, base, w, h, tip, rnd, dark }) {
    const k = rnd();
    if (h < 24 && k < 0.5) { // 陽傘＋躺椅
      px(g, '#f4f6fa', cx, base - 11, 1, 11);
      for (let i = -5; i <= 5; i++) px(g, Math.floor((i + 6) / 2) % 2 ? tip : '#ffffff', cx + i, base - 12 + Math.round(Math.abs(i) * 0.5), 1, 2);
      return px(g, '#38b6ff', cx + 2, base - 3, 5, 1);
    }
    if (k < 0.62) return palm(g, cx - 2, base, Math.max(16, h), tip, dark);
    // 民宿：白牆、彩色屋頂、陽台
    const wall = dark ? ['#8fa0c4', '#9d8fb4', '#7fa7b0'] : ['#ffffff', '#fff0dc', '#dff4f7'];
    px(g, wall[(rnd() * 3) | 0], bx, base - h, w, h);
    px(g, tip, bx - 1, base - h - 2, w + 2, 2);
    for (let y = base - h + 4; y < base - 4; y += 6) { px(g, dark ? '#ffe28a' : '#7fc8e8', bx + 1, y, w - 2, 2); px(g, dark ? '#5f6f96' : '#c9d6e6', bx, y + 3, w, 1); }
  },
  peak: lighthouse,
};

// ---------- 平溪・九份 ----------
function lantern(ctx, x, y, s, a) {
  ctx.fillStyle = `rgba(255,150,60,${a * 0.18})`; disc(ctx, x, y, s * 2 + 1);
  ctx.fillStyle = `rgba(255,120,50,${a})`; ctx.fillRect(x - s, y - s, s * 2 + 1, s * 2 + 1);
  ctx.fillStyle = `rgba(255,214,120,${a})`; ctx.fillRect(x - s + 1, y, Math.max(1, s * 2 - 1), s + 1);
}
function teahouse(g, cx, base, h, dark) {
  const floors = 4, fh = Math.floor((h - 8) / floors);
  for (let f = 0; f < floors; f++) {
    const half = 15 - f * 3, y = base - f * fh;
    px(g, dark ? '#5a2a22' : '#8a4030', cx - half + 2, y - fh, half * 2 - 3, fh);
    for (let x = cx - half + 4; x < cx + half - 3; x += 4) px(g, dark ? '#ffd76a' : '#ffe9a8', x, y - fh + 6, 2, Math.max(3, fh - 9));
    px(g, dark ? '#1f5a4a' : '#2f8a6e', cx - half - 1, y - fh, half * 2 + 3, 3);
    px(g, '#e8b04a', cx - half - 2, y - fh - 1, 2, 2); px(g, '#e8b04a', cx + half + 1, y - fh - 1, 2, 2);
    for (let x = cx - half; x <= cx + half; x += 5) { px(g, '#ff3b3b', x, y - fh + 3, 2, 3); px(g, '#ffd23f', x, y - fh + 6); }
  }
  px(g, dark ? '#1f5a4a' : '#2f8a6e', cx - 5, base - h + 4, 11, 3); px(g, '#e8b04a', cx, base - h, 1, 4);
}
const pingxi = {
  ico: '🏮', name: ['平溪天燈', 'Pingxi Lanterns'],
  sky: { dark: ['#120f2e', '#55305a'], light: ['#9db8d8', '#f6e3d4'] },
  ground: { dark: ['#3a5a45', '#2f4a3a', '#2b2530', '#3a3240'], light: ['#7fae7a', '#6a9a68', '#a08a78', '#8f7a69'] },
  train: { body: '#2f7fc4', stripe: '#ffd23f', name: 'PINGXI' },
  far(ctx, o) {
    const { W, horizon, camX, time, dark } = o;
    mountains(ctx, o, { h: 70, col: dark ? '#25264e' : '#a9bccf', par: 0.06 });
    hills(ctx, o, { h: 50, col: dark ? '#1c2a40' : '#8fae9c', par: 0.16 });
    // 山城：依山而建、一階一階的燈火
    const par = 0.3, bw = 10;
    for (let row = 0; row < 3; row++) {
      const shift = camX * par * (1 + row * 0.12);
      for (let k = Math.floor(shift / bw) - 1; k < (shift + W) / bw + 1; k++) {
        const r = hash(k * 3 + row * 77);
        if (r < 0.25) continue;
        const x = Math.round(k * bw - shift), y = Math.round(horizon - 34 + row * 13 + Math.sin(k * 0.35 + row) * 6), hh = 9 + Math.round(r * 5);
        ctx.fillStyle = dark ? ['#2a2238', '#33283f', '#3d2e45'][row] : ['#c9b8a8', '#d8c6b4', '#e4d3bf'][row];
        ctx.fillRect(x, y - hh, bw - 1, horizon - y + hh);
        ctx.fillStyle = dark ? '#151522' : '#6b6f7f'; ctx.fillRect(x - 1, y - hh - 2, bw + 1, 2);
        ctx.fillStyle = dark ? '#ffcf6a' : '#fff6da';
        ctx.fillRect(x + 2, y - hh + 3, 2, 2); if (r > 0.5) ctx.fillRect(x + 6, y - hh + 3, 2, 2);
        if (r > 0.6) { ctx.fillStyle = '#ff4a3a'; ctx.fillRect(x + 4, y - hh + 1, 2, 2); }
      }
    }
    // 天燈緩緩升空
    const span = W + 60;
    for (let k = 0; k < 26; k++) {
      const depth = 0.4 + hash(k + 70) * 0.6, t = (hash(k + 20) + time * 0.012 * (0.6 + depth)) % 1;
      const x = Math.round(((hash(k) * span + Math.sin(time * 0.4 + k) * 6 - camX * 0.1 * depth) % span + span) % span - 30);
      const y = Math.round(horizon - 20 - t * (horizon + 10));
      lantern(ctx, x, y, depth > 0.75 ? 3 : 2, Math.min(1, t * 6) * (0.6 + 0.4 * depth) * (0.85 + 0.15 * Math.sin(time * 5 + k)));
    }
  },
  day(g, { cx, bx, base, w, h, tip, rnd, dark, last }) {
    const wall = dark ? ['#4a3a4a', '#5a4038', '#3f4458'] : ['#e8d5bd', '#d9b79a', '#cfd3d8'];
    px(g, wall[(rnd() * 3) | 0], bx, base - h, w, h);
    const hw = Math.round(w / 2) + 1; // 黑瓦斜屋頂
    for (let r = 0; r < 5; r++) px(g, dark ? '#1a1a28' : '#565a6a', cx - Math.round((hw * (r + 1)) / 5), base - h - 5 + r, Math.round((hw * (r + 1)) / 5) * 2 + 1, 1);
    px(g, tip, cx - 1, base - h - 6, 3, 1);
    for (let y = base - h + 3; y < base - 4; y += 5) for (let x = bx + 1; x < bx + w - 2; x += 4) if (rnd() < 0.6) px(g, dark ? '#ffcf6a' : '#fff3c4', x, y, 2, 2);
    if (last && rnd() < 0.5) { // 屋簷間的燈籠
      const [x0, y0] = last;
      for (let i = 1; i < 4; i++) { const x = x0 + ((cx - x0) * i) / 4, y = Math.min(base - 12, y0 + ((base - h - y0) * i) / 4 + 4); px(g, '#ff3b3b', x - 1, y, 3, 3); px(g, '#ffd23f', x, y + 3); }
    }
  },
  peak: teahouse,
};

// ---------- 紐約 ----------
function empire(g, cx, base, h, dark) {
  const c = dark ? '#5a6390' : '#a9b4cc', hi = dark ? '#8d98cc' : '#dfe6f3', win = dark ? '#ffd76a' : '#7f9cc4';
  let y = base;
  for (const [half, part] of [[11, 0.28], [8, 0.34], [5, 0.16], [3, 0.06]]) {
    const hh = Math.round(h * part);
    px(g, c, cx - half, y - hh, half * 2 + 1, hh); px(g, hi, cx - half, y - hh, half * 2 + 1, 1); px(g, hi, cx, y - hh, 1, hh);
    for (let yy = y - hh + 3; yy < y - 1; yy += 3) for (let x = cx - half + 1; x < cx + half; x += 2) if ((x * 7 + yy * 3) % 5 > 1) px(g, win, x, yy);
    y -= hh;
  }
  const spire = base - h - y; // 尖塔補到指定高度
  px(g, hi, cx, y + spire, 1, -spire); px(g, '#ff4757', cx, y + spire - 1);
}
function liberty(ctx, x, base, dark) {
  const c = dark ? '#5fa89a' : '#7fcabb', d = dark ? '#3f7a70' : '#5aa598';
  px(ctx, dark ? '#6b6f8f' : '#cbbfae', x - 7, base - 12, 15, 12); px(ctx, dark ? '#7d82a5' : '#ddd2c2', x - 5, base - 16, 11, 4);
  for (let r = 0; r < 20; r++) { const half = 2 + Math.round((r / 20) * 3); px(ctx, r % 4 ? c : d, x - half, base - 36 + r, half * 2 + 1, 1); }
  px(ctx, c, x - 1, base - 41, 4, 5); for (let i = -2; i <= 4; i += 2) px(ctx, c, x + i, base - 43, 1, 2);
  px(ctx, c, x - 5, base - 47, 2, 12); px(ctx, '#ffd23f', x - 6, base - 50, 4, 3);
}
function brooklyn(ctx, x, base, dark) {
  const c = dark ? '#5a4f6b' : '#b99a86', w = dark ? 'rgba(170,175,215,.6)' : 'rgba(110,120,150,.7)';
  for (const tx of [-34, 34]) { px(ctx, c, x + tx - 4, base - 46, 9, 46); px(ctx, dark ? '#2a2a4a' : '#dcecfb', x + tx - 2, base - 38, 2, 14); px(ctx, dark ? '#2a2a4a' : '#dcecfb', x + tx + 1, base - 38, 2, 14); }
  px(ctx, c, x - 80, base - 18, 160, 3);
  ctx.fillStyle = w;
  for (let i = -80; i <= 80; i++) { const m = Math.abs(i) < 34 ? (i / 34) ** 2 : 1 - (Math.abs(i) - 34) / 46; const y = Math.round(base - 20 - m * 24); ctx.fillRect(x + i, y, 1, 1); if (i % 5 === 0) ctx.fillRect(x + i, y, 1, base - 18 - y); }
}
const newyork = {
  ico: '🗽', name: ['紐約華爾街', 'New York'],
  sky: { dark: ['#10132e', '#54406f'], light: ['#6bb4f5', '#fbe7d6'] },
  ground: { dark: ['#4a5068', '#3d425a', '#262838', '#313447'], light: ['#a9b0c0', '#98a0b2', '#8b8f9c', '#7d818f'] },
  train: { body: '#cfd4de', stripe: '#1e6fe0', name: 'SUBWAY' },
  far(ctx, o) {
    const { horizon, dark } = o;
    skyline(ctx, o, { par: 0.14, bw: 11, min: 34, amp: 46, cols: dark ? ['#1d2050', '#23275c'] : ['#c3d3ea', '#cfdcf0'], win: dark ? 'rgba(255,215,106,.45)' : 'rgba(255,255,255,.8)' });
    landmarks(ctx, o, 440, 0.2, (x, k) => { if (k % 2 === 0) empire(ctx, x, horizon, 104, dark); });
    skyline(ctx, o, { par: 0.35, bw: 9, min: 14, amp: 30 });
    landmarks(ctx, o, 420, 0.35, (x, k) => (k % 2 === 0 ? liberty(ctx, x, horizon, dark) : brooklyn(ctx, x, horizon, dark)));
  },
  day(g, { cx, bx, base, w, h, tip, rnd, dark }) {
    const k = rnd();
    if (h < 26 && k < 0.16 && w >= 5) { // 熱狗攤
      px(g, '#c8202e', cx - 4, base - 6, 9, 5); px(g, '#ffd23f', cx - 5, base - 12, 11, 2); px(g, '#ffffff', cx - 3, base - 12, 2, 2); px(g, '#ffffff', cx + 2, base - 12, 2, 2);
      px(g, '#8a90a8', cx, base - 10, 1, 4); return px(g, '#111', cx - 3, base - 1, 2, 1);
    }
    const wall = dark ? ['#4a3340', '#3b3f63', '#54424a', '#343a5c'] : ['#c98d74', '#b9c3d6', '#d9b08c', '#a7b3cc'];
    px(g, wall[(rnd() * 4) | 0], bx, base - h, w, h);
    px(g, tip, bx, base - h, w, 1);
    for (let y = base - h + 3; y < base - 3; y += 3) for (let x = bx + 1; x < bx + w - 1; x += 2) if (rnd() < 0.5) px(g, dark ? '#ffd76a' : '#f2f7ff', x, y);
    if (h > 30 && k > 0.8 && w >= 5) { px(g, '#7a4a24', cx - 2, base - h - 7, 5, 4); px(g, '#5a3318', cx - 1, base - h - 9, 3, 2); px(g, '#5a3318', cx - 2, base - h - 3, 1, 3); px(g, '#5a3318', cx + 2, base - h - 3, 1, 3); } // 屋頂水塔
    else if (h > 40 && k > 0.7) px(g, '#ff4757', cx, base - h - 5, 1, 5);
  },
  peak: empire,
};

// ---------- 月球 ----------
const moon = {
  ico: '🌕', name: ['月球基地', 'Moon Base'],
  sky: { dark: ['#04050d', '#1a1c38'], light: ['#7580c6', '#dcd9ff'] },
  ground: { dark: ['#8b8fa6', '#777b92', '#4a4d61', '#575a70'], light: ['#e3e3ee', '#cfd0df', '#b4b6c9', '#a4a6ba'] },
  train: null, road: false, space: true,
  far(ctx, o) {
    const { W, horizon, camX, time, dark } = o;
    // 地球
    const ex = Math.round(W * 0.24 - camX * 0.01), ey = Math.round(Math.max(30, horizon * 0.3)), R = 21;
    ctx.fillStyle = 'rgba(120,190,255,.16)'; disc(ctx, ex, ey, R + 4);
    ctx.fillStyle = '#2b78d6'; disc(ctx, ex, ey, R);
    for (let y = -R; y <= R; y++) {
      const half = Math.round(Math.sqrt(R * R - y * y));
      for (let x = -half; x <= half; x++) {
        const u = x + time * 1.2, n = Math.sin(u * 0.21 + y * 0.13) + Math.sin(u * 0.09 - y * 0.27 + 1.7) + 0.5 * Math.sin(u * 0.5 + y * 0.4);
        if (n > 0.95) { ctx.fillStyle = '#3fae62'; ctx.fillRect(ex + x, ey + y, 1, 1); } else if (n < -1.55) { ctx.fillStyle = '#eef6ff'; ctx.fillRect(ex + x, ey + y, 1, 1); }
        if (x > half * 0.45 + y * 0.1) { ctx.fillStyle = 'rgba(5,8,30,.42)'; ctx.fillRect(ex + x, ey + y, 1, 1); }
      }
    }
    mountains(ctx, o, { h: 44, col: dark ? '#3a3d55' : '#c2c4d8', par: 0.06 });
    hills(ctx, o, { h: 26, col: dark ? '#4c4f69' : '#d2d3e3', par: 0.16 });
    // 飛碟
    const span = W + 120, ux = Math.round((time * 16) % span - 50), uy = Math.round(horizon * 0.52 + Math.sin(time * 1.4) * 6);
    ctx.fillStyle = '#9fe8ff'; ctx.fillRect(ux - 3, uy - 5, 7, 4);
    ctx.fillStyle = '#c9cfe6'; ctx.fillRect(ux - 9, uy - 1, 19, 3); ctx.fillRect(ux - 5, uy + 2, 11, 1);
    for (let k = 0; k < 4; k++) { ctx.fillStyle = ['#ff5a68', '#ffd23f', '#2ed573', '#38b6ff'][(k + Math.floor(time * 5)) % 4]; ctx.fillRect(ux - 7 + k * 5, uy, 1, 1); }
  },
  day(g, { cx, bx, base, w, h, tip, rnd, dark }) {
    const k = rnd(), c = dark ? '#aab2cf' : '#f6f7ff', s = dark ? '#7d86a8' : '#c5cbe0';
    if (h < 26 || k < 0.35) { // 圓頂艙
      const r = Math.min(Math.round(w * 0.6) + 1, 8);
      px(g, s, cx - r, base - Math.max(2, h - r * 2), r * 2 + 1, Math.max(2, h - r * 2));
      const y0 = base - Math.max(2, h - r * 2);
      for (let y = 0; y <= r; y++) { const half = Math.round(Math.sqrt(r * r - y * y)); px(g, c, cx - half, y0 - y, half * 2 + 1, 1); }
      px(g, '#7fd8ff', cx - 2, y0 - 3, 4, 2); return px(g, tip, cx, y0 - r - 2, 1, 2);
    }
    px(g, c, bx, base - h, w, h); px(g, s, bx + w - 1, base - h, 1, h); px(g, tip, bx, base - h, w, 1);
    for (let y = base - h + 4; y < base - 3; y += 5) px(g, rnd() < 0.6 ? '#7fd8ff' : '#ffd76a', bx + 1, y, w - 2, 2);
    if (k > 0.75) { px(g, s, cx, base - h - 5, 1, 5); px(g, '#ffffff', cx - 3, base - h - 7, 6, 2); } // 碟型天線
    else if (k > 0.55) { px(g, '#2f5fc4', cx - 5, base - h - 4, 10, 2); px(g, s, cx, base - h - 2, 1, 2); } // 太陽能板
  },
  peak(g, cx, base, h, dark) { // 發射台上的火箭
    const c = dark ? '#d5dbee' : '#ffffff';
    px(g, '#8a90a8', cx + 9, base - h + 10, 3, h - 10); for (let y = base - h + 14; y < base; y += 8) px(g, '#8a90a8', cx + 5, y, 5, 1);
    for (let r = 0; r < 16; r++) px(g, '#e83b4e', cx - Math.round(r * 0.36), base - h + r, Math.round(r * 0.36) * 2 + 1, 1);
    px(g, c, cx - 5, base - h + 16, 11, h - 24); px(g, '#c3cbe0', cx + 4, base - h + 16, 2, h - 24);
    px(g, '#38b6ff', cx - 2, base - h + 22, 5, 5); px(g, '#e83b4e', cx - 5, base - Math.round(h * 0.4), 11, 2);
    for (let r = 0; r < 14; r++) { const o = Math.round(r * 0.35); px(g, '#e83b4e', cx - 5 - o, base - 20 + r, o, 1); px(g, '#e83b4e', cx + 6, base - 20 + r, o, 1); }
    px(g, '#4a4d61', cx - 3, base - 8, 7, 4); px(g, '#8a90a8', cx - 10, base - 3, 23, 3);
  },
};

// ---------- 台北 ----------
const taipei = {
  ico: '🏙️', name: ['台北城', 'Taipei City'],
  train: { body: '#f4f6fa', stripe: '#1e6fe0', name: 'TRAIN' },
  far(ctx, o) {
    mountains(ctx, o, { snow: true });
    hills(ctx, o, {});
    skyline(ctx, o, {});
    landmarks(ctx, o, 380, 0.35, (x, k) => (k % 2 === 0 ? taipei101 : ferris)(ctx, x, o.horizon, o.P, o.time, o.dark));
  },
  peak: draw101,
};

export const SCENES = { taipei, alishan, kenting, pingxi, newyork, moon };

// 自動配圖：熱門股指定，其他依代號固定分配，同一檔每次都是同一張
const HOME = { 2330: 'taipei', '0050': 'taipei', 2603: 'kenting', 2609: 'kenting', 2615: 'kenting', 2618: 'kenting', 2610: 'kenting', 2606: 'kenting', 2912: 'pingxi', 1216: 'pingxi', 2002: 'pingxi', 1101: 'alishan', 1301: 'alishan', '0056': 'alishan', '00878': 'alishan' };
export function autoMap(code, us) {
  if (us) return 'newyork';
  const n = [...String(code)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return HOME[code] || ['taipei', 'alishan', 'kenting', 'pingxi'][n % 4];
}

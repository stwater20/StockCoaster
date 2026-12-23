// 定期定額試算：每月第一個交易日買固定金額，股利再投入，跟一次投入比較。算法跟 tools.py 的 dca() 相同（tests/ 有互相核對）
import { EN, L, LOCALE } from './i18n.js';
import { isUS, loadNames, loadStock, ymd } from './data.js';

const DAY = 86400, YEAR = 365.25 * DAY;
const month = (t) => new Date((t + 8 * 3600) * 1000).toISOString().slice(0, 7);

// N 年前的下個月 1 號，剛好買 12×N 次
export function startOf(end, years) {
  const e = new Date(end + 'T00:00:00Z');
  return ymd(new Date(Date.UTC(e.getUTCFullYear() - years, e.getUTCMonth() + 1, 1)));
}

// 年化報酬（IRR）：每筆投入各自複利到最後一天，加起來等於現值
export function irr(ages, amount, value) {
  let lo = -0.99, hi = 10;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (ages.reduce((s, y) => s + amount * (1 + mid) ** y, 0) < value) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

export function dca(points, amount) {
  const last = points[points.length - 1], line = [], buys = [];
  let units = 0, paid = 0, at = '';
  for (const p of points) {
    const m = month(p.t);
    if (m !== at) { at = m; units += amount / p.c; paid += amount; buys.push(p.t); }
    line.push({ t: p.t, paid, value: units * p.c });
  }
  const lump = paid / points[0].c;
  for (let i = 0; i < line.length; i++) line[i].lump = lump * points[i].c;
  const value = units * last.c;
  return { paid, value, lump: lump * last.c, ret: value / paid - 1, irr: irr(buys.map((t) => Math.round((last.t - t) / DAY) * DAY / YEAR), amount, value),
    worst: line.reduce((w, p) => (p.value / p.paid - 1 < w.v ? { v: p.value / p.paid - 1, t: p.t } : w), { v: 0, t: 0 }), n: buys.length, line };
}

const $ = (id) => document.getElementById(id);
const root = globalThis.document?.getElementById('dca');
if (root) {
  const ui = { code: L('0050', 'VOO'), years: 10 };
  const q = new URLSearchParams(location.search);
  if (/^[A-Za-z0-9.-]{1,8}$/.test(q.get('code') || '')) ui.code = q.get('code').toUpperCase();
  if (['1', '3', '5', '10'].includes(q.get('years'))) ui.years = +q.get('years');
  if (+q.get('amount') > 0) $('dcaAmount').value = Math.min(1e8, +q.get('amount'));
  const cur = () => (isUS(ui.code) ? 'US$' : L('', 'NT$'));
  const money = (x) => `${cur()}${Math.round(x).toLocaleString(LOCALE)}${!EN && !isUS(ui.code) ? ' 元' : ''}`;
  const pct = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`;
  const day = (t) => new Date(t * 1000).toLocaleDateString(LOCALE, { timeZone: 'Asia/Taipei', year: 'numeric', month: 'short', ...(EN ? {} : { day: 'numeric' }) });
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const sync = () => {
    for (const b of root.querySelectorAll('[data-code]')) b.classList.toggle('on', b.dataset.code === ui.code);
    for (const b of root.querySelectorAll('[data-years]')) b.classList.toggle('on', +b.dataset.years === ui.years);
    $('dcaCode').value = ui.code;
    $('dcaCur').textContent = isUS(ui.code) ? L('（美元）', '(US$)') : L('（台幣）', '(NT$)');
  };
  const setCode = (code) => { // 換幣別時，金額也換成合理的預設
    if (isUS(code) !== isUS(ui.code)) $('dcaAmount').value = isUS(code) ? 200 : 5000;
    ui.code = code;
  };
  let token = 0;

  async function run(first) {
    const amount = Math.min(1e8, Math.max(1, Math.round(+$('dcaAmount').value) || 0));
    if (!/^(\d[0-9A-Z]{3,5}|[A-Z]{1,5}(-[A-Z])?)$/.test(ui.code)) { $('dcaMsg').textContent = L('代號格式不對，例如 0050、2330、VOO', 'That does not look like a ticker. Try VOO, NVDA or 2330'); return; }
    const mine = ++token, today = ymd(new Date(Date.now() + 8 * 3600e3));
    $('dcaMsg').textContent = L('正在查歷史股價…', 'Loading price history…');
    $('dcaOut').classList.add('wait');
    try {
      const d = await loadStock(ui.code, { range: 'custom', start: startOf(today, ui.years), end: today, adj: true, daily: true });
      if (mine !== token) return;
      if (d.simulated) throw new Error(L('需要連線才能查股價', 'A connection is needed to load prices'));
      const r = dca(d.points, amount), name = d.displayName;
      const late = d.points[0].t - Date.parse(d.start) / 1000 > 20 * DAY;
      $('dcaMsg').textContent = L(`${name}：每月 ${money(amount)}，買了 ${r.n} 次，算到 ${day(d.points.at(-1).t)}`, `${name}: ${money(amount)} a month, ${r.n} purchases, up to ${day(d.points.at(-1).t)}`)
        + (late ? L(`。它比較晚上市，從 ${day(d.points[0].t)} 開始算`, `. It was listed later, so this starts in ${day(d.points[0].t)}`) : '');
      $('dcaOut').hidden = false;
      stats(r); chart(r); table(r);
      $('dcaRide').href = new URL(`${ui.code}/?start=${d.start}&end=${d.end}`, new URL(L('./', 'en/'), import.meta.url)).href;
      if (!first) history.replaceState(null, '', `?code=${ui.code}&amount=${amount}&years=${ui.years}`);
    } catch (e) {
      if (mine === token) $('dcaMsg').textContent = `😵 ${e.message}`;
    } finally { if (mine === token) $('dcaOut').classList.remove('wait'); }
  }

  function stats(r) {
    $('dcaStats').replaceChildren(...[
      [L('總共投入', 'Invested'), money(r.paid)],
      [L('現在價值', 'Value now'), money(r.value), pct(r.ret), r.ret],
      [L('年化報酬', 'Per year (IRR)'), pct(r.irr), '', r.irr],
      [L('如果一開始就全部投入', 'If invested all at the start'), money(r.lump), pct(r.lump / r.paid - 1), r.lump / r.paid - 1],
      [L('最慘的時候帳面', 'Worst paper loss'), r.worst.v ? pct(r.worst.v) : L('沒有賠過', 'Never below cost'), r.worst.v ? day(r.worst.t) : ''],
    ].map(([k, v, s, sign]) => {
      const box = el('div', 'stat');
      box.append(el('span', '', k), el('b', '', v));
      if (s) box.append(el('small', sign === undefined ? '' : sign >= 0 ? 'up' : 'down', s));
      return box;
    }));
  }

  function table(r) {
    const years = new Map(r.line.map((p) => [month(p.t).slice(0, 4), p]));
    const t = el('table'), head = el('tr'), body = el('tbody');
    head.append(...['', L('累計投入', 'Invested'), L('定期定額', 'Monthly'), L('一次投入', 'Lump sum')].map((x) => el('th', '', x)));
    for (const [y, p] of years) {
      const tr = el('tr');
      tr.append(el('th', '', L(`${y} 年底`, `End of ${y}`)), ...[p.paid, p.value, p.lump].map((v) => el('td', '', money(v))));
      body.append(tr);
    }
    body.lastChild.firstChild.textContent = day(r.line.at(-1).t);
    const h = el('thead'); h.append(head); t.append(h, body);
    $('dcaTable').replaceChildren(t);
  }

  // 折線圖：定期定額、一次投入兩條線，投入本金是灰色虛線
  function chart(r) {
    const box = $('dcaChart'), NS = 'http://www.w3.org/2000/svg';
    const W = Math.max(280, box.clientWidth), H = Math.round(Math.min(340, Math.max(220, W * 0.45))), pad = { l: 8, r: 8, t: 14, b: 24 };
    const step = Math.ceil(r.line.length / 400), pts = r.line.filter((_, i) => i % step === 0 || i === r.line.length - 1);
    const top = Math.max(...pts.map((p) => Math.max(p.value, p.lump, p.paid)));
    const unit = 10 ** Math.floor(Math.log10(top)), tick = [0.2, 0.25, 0.5, 1, 2, 2.5].map((k) => k * unit).find((k) => top / k <= 5) || unit * 2.5;
    const max = Math.max(top * 1.04, tick);
    const t0 = pts[0].t, t1 = pts.at(-1).t;
    const x = (t) => pad.l + (t - t0) / (t1 - t0) * (W - pad.l - pad.r), y = (v) => H - pad.b - v / max * (H - pad.t - pad.b);
    const svg = document.createElementNS(NS, 'svg');
    const add = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text) e.textContent = text; svg.append(e); return e; };
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', L(`${ui.code} 定期定額 ${ui.years} 年的走勢，詳細數字在下面的表格`, `${ui.code} monthly investing over ${ui.years} years. The table below has the numbers`));
    const short = (v) => cur() + (EN || isUS(ui.code) ? new Intl.NumberFormat('en-US', { notation: 'compact' }).format(v) : v >= 1e4 ? `${+(v / 1e4).toFixed(1)} 萬` : v);
    for (let v = 0; v <= max; v += tick) {
      add('line', { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), class: 'grid-line' });
      if (v) add('text', { x: pad.l, y: y(v) - 4, class: 'axis' }, short(v));
    }
    const span = (t1 - t0) / YEAR, every = Math.max(1, Math.ceil(span / (W < 480 ? 4 : 8)));
    for (let k = new Date(t0 * 1000).getUTCFullYear() + 1; k <= new Date(t1 * 1000).getUTCFullYear(); k += every) {
      const px = x(Date.UTC(k, 0, 1) / 1000);
      if (px > 30 && px < W - 20) add('text', { x: px, y: H - 6, class: 'axis', 'text-anchor': 'middle' }, String(k));
    }
    const line = (key, cls) => add('path', { d: pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p[key]).toFixed(1)}`).join(''), class: cls });
    line('paid', 's0'); line('lump', 's2'); line('value', 's1');
    const hair = add('line', { y1: pad.t, y2: H - pad.b, class: 'hair', visibility: 'hidden' });
    const names = [['value', 's1', L('定期定額', 'Monthly')], ['lump', 's2', L('一次投入', 'Lump sum')], ['paid', 's0', L('投入本金', 'Invested')]];
    const legend = el('div', 'legend'), tip = el('div', 'tip');
    for (const [, cls, text] of names) { const s = el('span', '', text); s.prepend(el('i', cls)); legend.append(s); }
    tip.hidden = true;
    const show = (i) => {
      const p = pts[i], px = x(p.t);
      hair.setAttribute('x1', px); hair.setAttribute('x2', px); hair.setAttribute('visibility', 'visible');
      tip.hidden = false;
      tip.replaceChildren(el('div', 'when', day(p.t)), ...names.map(([k, cls, text]) => { const row = el('div'); row.append(el('i', cls), el('b', '', money(p[k])), document.createTextNode(` ${text}`)); return row; }));
      tip.style.left = `${Math.min(Math.max(0, px + (px > W / 2 ? -tip.offsetWidth - 10 : 10)), W - tip.offsetWidth)}px`;
      at = i;
    };
    const hide = () => { tip.hidden = true; hair.setAttribute('visibility', 'hidden'); };
    let at = pts.length - 1;
    const near = (e) => { const b = svg.getBoundingClientRect(), t = t0 + ((e.clientX - b.left) / b.width * W - pad.l) / (W - pad.l - pad.r) * (t1 - t0); let k = 0; while (k < pts.length - 1 && Math.abs(pts[k + 1].t - t) <= Math.abs(pts[k].t - t)) k++; show(k); };
    svg.addEventListener('pointermove', near); svg.addEventListener('pointerdown', near); svg.addEventListener('pointerleave', hide);
    svg.setAttribute('tabindex', '0');
    svg.addEventListener('focus', () => show(at)); svg.addEventListener('blur', hide);
    svg.addEventListener('keydown', (e) => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); show(Math.min(pts.length - 1, Math.max(0, at + k * Math.ceil(pts.length / 60)))); } });
    box.replaceChildren(legend, svg, tip);
    redraw = () => chart(r);
  }
  let redraw = null, timer = 0, width = innerWidth;
  addEventListener('resize', () => { if (innerWidth === width) return; width = innerWidth; clearTimeout(timer); timer = setTimeout(() => redraw?.(), 150); });

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.code) setCode(b.dataset.code);
    else if (b.dataset.years) ui.years = +b.dataset.years;
    else if (b.id === 'dcaGo') { if (!pick()) return; } else return;
    sync(); run();
  });
  function pick() {
    const raw = $('dcaCode').value.trim().toUpperCase().replace('.', '-');
    if (!raw) { $('dcaMsg').textContent = L('先填一個代號', 'Enter a ticker first'); return false; }
    setCode(raw);
    return true;
  }
  $('dcaCode').addEventListener('change', async () => {
    const raw = $('dcaCode').value.trim(), names = await loadNames(); // 也可以打名稱
    const hit = Object.entries(names).find(([, n]) => n.toLowerCase() === raw.toLowerCase());
    if (hit) $('dcaCode').value = hit[0];
    if (pick()) { sync(); run(); }
  });
  $('dcaAmount').addEventListener('change', () => run());
  sync(); run(true);
}

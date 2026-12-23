// 漲跌停計算機。算法跟 tools.py 的 limits() 相同（tests/ 有互相核對）
import { L } from './i18n.js';
import { loadStock } from './data.js';

export const NEW_TICK = '2027-07-05'; // 千元以上股票的跳動單位從 5 元改成 1 元
const TICKS = { stock: [[10, 10], [50, 50], [100, 100], [500, 500], [1000, 1000], [Infinity, 5000]], etf: [[50, 10], [Infinity, 50]] }; // [低於幾元, 跳動單位]，單位 0.001 元
const today = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);

export function tick(milli, kind = 'stock', day = today()) {
  const t = TICKS[kind].find(([top]) => milli < top * 1000)[1];
  return t === 5000 && day >= NEW_TICK ? 1000 : t;
}
// 參考價 → [漲停, 跌停]。全程用整數算，取到跳動單位後不能超過漲跌幅
export function limits(ref, pct = 10, kind = 'stock', day = today()) {
  const cents = Math.round(ref * 100), up = cents * (100 + pct), down = cents * (100 - pct); // 單位 0.0001 元
  const tu = tick(up / 10, kind, day) * 10, td = tick(down / 10, kind, day) * 10;
  return [Math.floor(up / tu) * tu / 1e4, Math.ceil(down / td) * td / 1e4];
}

const $ = (id) => document.getElementById(id);
if (globalThis.document?.getElementById('limit')) {
  let kind = 'stock', pct = 10;
  const f = (x) => x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const p = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(2)}%`;
  function draw() {
    const ref = +$('limRef').value;
    if (!(ref >= 1 && ref <= 100000)) { $('limMsg').textContent = L('請填 1 到 100,000 之間的價格', 'Enter a price between 1 and 100,000'); return; }
    if ($('limMsg').dataset.keep !== '1') $('limMsg').textContent = '';
    delete $('limMsg').dataset.keep;
    const [u, d] = limits(ref, pct, kind);
    $('limStats').innerHTML = `<div class="stat"><span>${L('漲停價', 'Limit up')}</span><b class="up">${f(u)}</b><small>${p(u / ref - 1)}</small></div><div class="stat"><span>${L('跌停價', 'Limit down')}</span><b class="down">${f(d)}</b><small>${p(d / ref - 1)}</small></div>`;
    let a = ref, b = ref, rows = '';
    for (let i = 1; i <= 5; i++) {
      a = limits(a, pct, kind)[0]; b = limits(b, pct, kind)[1];
      rows += `<tr><th>${L(`連續 ${i} 根`, `${i} in a row`)}</th><td>${f(a)}</td><td class="up">${p(a / ref - 1)}</td><td>${f(b)}</td><td class="down">${p(b / ref - 1)}</td></tr>`;
    }
    $('limTable').innerHTML = `<table><thead><tr><th></th><th>${L('漲停', 'Up')}</th><th>${L('累積', 'Total')}</th><th>${L('跌停', 'Down')}</th><th>${L('累積', 'Total')}</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  async function load() {
    const code = $('limCode').value.trim().toUpperCase(), msg = $('limMsg');
    if (!/^\d[0-9A-Z]{3,5}$/.test(code)) { msg.textContent = L('這裡只能查台股，例如 2330、0050', 'Taiwan tickers only, such as 2330 or 0050'); return; }
    msg.textContent = L('查詢中…', 'Loading…');
    try {
      const d = await loadStock(code, { range: '3mo' }), last = d.points.at(-1);
      if (d.simulated) throw new Error(L('需要連線才能查股價', 'A connection is needed to load prices'));
      kind = code.startsWith('00') ? 'etf' : 'stock'; pct = 10;
      sync();
      $('limRef').value = +last.c.toFixed(2);
      const day = new Date(last.t * 1000).toLocaleDateString(L('zh-TW', 'en-US'), { timeZone: 'Asia/Taipei', month: 'short', day: 'numeric' });
      msg.textContent = L(`${d.displayName} ${day}收盤 ${f(last.c)} 元。下一個交易日如果剛好除權息，參考價會不一樣`, `${d.displayName} closed at NT$${f(last.c)} on ${day}. The reference price differs if the next session is an ex-dividend day`);
      msg.dataset.keep = '1';
      draw();
    } catch (e) { msg.textContent = `😵 ${e.message}`; }
  }
  const sync = () => { for (const b of $('limKind').children) b.classList.toggle('on', b.dataset.kind === kind && +b.dataset.pct === pct); };
  $('limKind').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { kind = b.dataset.kind; pct = +b.dataset.pct; sync(); draw(); } });
  $('limRef').addEventListener('input', draw);
  $('limLoad').addEventListener('click', load);
  $('limCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') load(); });
  draw();
}

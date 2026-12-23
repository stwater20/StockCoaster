// 台股、美股現在有沒有開盤、還要等多久
import { EN, L, LOCALE } from './i18n.js';

export const MARKETS = { tw: { tz: 'Asia/Taipei', open: '09:00', close: '13:30' }, us: { tz: 'America/New_York', open: '09:30', close: '16:00', half: '13:00' } };

// 某時區的日期＋時間 → UTC 毫秒（會自動處理夏令時間）
export function at(date, time, tz) {
  const guess = Date.parse(`${date}T${time}:00Z`);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(guess).map((x) => [x.type, x.value]));
  return guess - (Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`) - guess);
}
export function status(market, days, now = Date.now()) {
  const m = MARKETS[market], today = new Intl.DateTimeFormat('en-CA', { timeZone: m.tz }).format(now);
  for (let i = 0; i < 20; i++) {
    const d = new Date(Date.parse(today) + i * 864e5), date = d.toISOString().slice(0, 10);
    if ([0, 6].includes(d.getUTCDay()) || days[market].includes(date)) continue;
    const open = at(date, m.open, m.tz), close = at(date, m.half && days.half.includes(date) ? m.half : m.close, m.tz);
    if (now < close) return { open: now >= open, start: open, end: close };
  }
  return null;
}

const data = globalThis.document?.getElementById('hoursData');
if (data) {
  const days = JSON.parse(data.textContent), zone = EN ? undefined : 'Asia/Taipei'; // 英文版用讀者自己的時區
  const when = (t) => new Date(t).toLocaleString(LOCALE, { timeZone: zone, month: 'numeric', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit', ...(EN ? {} : { hourCycle: 'h23' }) });
  const left = (ms) => { const m = Math.max(1, Math.ceil(ms / 6e4)), d = Math.floor(m / 1440), h = Math.floor(m / 60) % 24; return [d && L(`${d} 天`, `${d}d`), (d || h) && L(`${h} 小時`, `${h}h`), !d && L(`${m % 60} 分`, `${m % 60}m`)].filter(Boolean).join(' '); };
  const draw = () => {
    for (const [id, market] of [['hTw', 'tw'], ['hUs', 'us']]) {
      const box = document.getElementById(id), s = status(market, days), now = Date.now();
      box.querySelector('b').textContent = !s ? '—' : s.open ? L('🟢 交易中', '🟢 Open') : L('⚪ 休市中', '⚪ Closed');
      box.querySelector('small').textContent = !s ? '' : s.open ? L(`再 ${left(s.end - now)}收盤（${when(s.end)}）`, `Closes in ${left(s.end - now)} (${when(s.end)}, your time)`) : L(`再 ${left(s.start - now)}開盤（${when(s.start)}）`, `Opens in ${left(s.start - now)} (${when(s.start)}, your time)`);
    }
  };
  draw();
  setInterval(draw, 15000);
}

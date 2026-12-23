// 失速列車的畫面：揪團面板、車廂上的名牌、被甩飛的人、結算名次。規則在 crew.js。
// 名字來自別人給的連結，一律用 textContent 或 esc()，不能直接塞進 innerHTML。
import { EN, L, n } from './i18n.js';
import { MAX, FULL, FACES, PAY, NO_PAY, splitNames, encode, decode, sameTrip, board, fates, payer } from './crew.js';
import { flySprite } from './pixel.js';

const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const KEY = 'stockcoaster.crew';
const pct = (r) => `${r >= 0 ? '+' : ''}${(r * 100).toFixed(1)}%`;
const list = (names) => (names.length < 2 ? names.join('') : names.slice(0, -1).join(L('、', ', ')) + L('和', ' and ') + names.at(-1));

function saved() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(s?.crew) && s.crew.every((m) => m.n && FACES[m.f]) && PAY[s.pay] ? s : null;
  } catch { return null; }
}
// index.html 開頭先把車票從網址收進 sessionStorage（流量統計會讀整串網址，不能讓它看到綽號）
function ticketIn() {
  if (!('runaway' in document.documentElement.dataset)) return null;
  try { const s = sessionStorage.getItem('stockcoaster.ticket'); return s ? decode(s) || 'bad' : null; } catch { return null; }
}

const old = saved();
export const ticket = ticketIn();
export const party = { crew: (ticket?.crew || old?.crew || []).map((m) => ({ n: m.n, f: m.f })).slice(0, MAX), pay: ticket?.pay ?? old?.pay ?? 0, round: ticket?.round ?? 1, me: !ticket?.crew || ticket.crew.some((m) => m.n === old?.me) ? old?.me || '' : '' };
const others = ticket?.crew && old?.trip && sameTrip(old.trip, ticket) ? old.crew.filter((m) => !ticket.crew.some((x) => x.n === m.n)) : []; // 同一班車、連結裡卻沒有的人

let app = null; // { trip(), stock(), pax(), sprite(face), toast() }，由 app.js 給
const save = () => {
  const t = app.trip();
  try {
    localStorage.setItem(KEY, JSON.stringify({ crew: party.crew, pay: party.pay, me: party.me, trip: t }));
    // 重新整理或切換語言時，要接著看改過的名單，不是當初那張車票
    if (ticket?.crew && t) { if (party.crew.length) sessionStorage.setItem('stockcoaster.ticket', encode({ ...t, crew: party.crew, round: party.round, pay: party.pay })); else sessionStorage.removeItem('stockcoaster.ticket'); }
  } catch { /* 無痕模式 */ }
};
const pay = () => (party.pay === NO_PAY ? null : PAY[party.pay]);

// ---------- 連結與文案 ----------
export function inviteURL() {
  const t = app.trip();
  return t && party.crew.length ? new URL(`${EN ? 'en/' : ''}runaway/#t=${encode({ ...t, crew: party.crew, round: party.round, pay: party.pay })}`, new URL('./', import.meta.url)).href : '';
}
function inviteText() {
  const t = app.trip(), p = pay(), k = party.crew.length;
  return L(`🚨 ${party.crew[0].n}的失速列車要開了！\n${app.stock()}（${t.start.replaceAll('-', '/')} → ${t.end.replaceAll('-', '/')}）\n車上有${list(party.crew.map((m) => m.n))}${k > 1 ? `，共 ${k} 人` : ''}${p ? `。第一個被甩飛的${p.name} ${p.ico}` : ''}\n點進來看誰先飛出去，也可以自己上車：`,
    `🚨 ${party.crew[0].n}'s runaway train is leaving!\n${app.stock()} (${t.start} to ${t.end})\nOn board: ${list(party.crew.map((m) => m.n))}.${p ? ` First one thrown off ${p.name} ${p.ico}` : ''}\nWatch who flies first, or hop on:`);
}
const touch = globalThis.matchMedia?.('(pointer: coarse)').matches;
export async function share(text, url, row) {
  if (touch && navigator.share) {
    try { return void (await navigator.share({ text, url })); } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); app.toast('🔗', L('已複製邀請連結', 'Invite link copied'), L('貼到群組就可以了', 'Paste it in your group chat')); } catch {
    // 有些 App 內建瀏覽器不給複製：在按鈕下面秀出來，讓人自己長按複製
    let box = row.nextElementSibling;
    if (!box?.classList.contains('linkbox')) { box = document.createElement('textarea'); box.className = 'linkbox'; box.readOnly = true; box.rows = 4; box.setAttribute('aria-label', L('邀請連結', 'Invite link')); row.after(box); }
    box.value = `${text}\n${url}`; box.focus(); box.select();
    app.toast('👇', L('這個瀏覽器不讓我們複製', 'This browser blocks copying'), L('請自己複製按鈕下面那段文字', 'Copy the text below the button yourself'));
  }
}

// ---------- 揪團面板 ----------
export function initParty(hooks) {
  app = hooks;
  $('crewBox').innerHTML = `
    <div class="label-row"><div class="label">👥 ${L('車上有誰', 'Who is on board')} <b id="crewCount"></b></div><button type="button" class="linkish" id="crewClear">${L('全部請下車', 'Clear all')}</button></div>
    <ul class="crew" id="crewList"></ul>
    <form class="row vsrow" id="crewForm"><input id="crewInput" maxlength="120" autocomplete="off" enterkeyhint="done" aria-label="${L('朋友的綽號', 'Nickname')}"><button type="submit">${L('上車', 'Add')}</button></form>
    <p class="crew-msg" id="crewMsg" role="status"></p>
    <button type="button" class="linkish hidden" id="crewMerge"></button>
    <div class="label">${L('第一個被甩飛的人', 'The first one thrown off')}</div>
    <div class="seg" id="paySeg">${PAY.map((p, i) => `<button type="button" data-v="${i}">${p.ico} ${p.name}</button>`).join('')}</div>
    <div class="invite">${touch && !EN ? `<a class="line" id="lineBtn" target="_blank" rel="noopener">${L('💬 傳到 LINE', '💬 LINE')}</a>` : ''}<button type="button" id="inviteBtn">${touch && navigator.share ? L('📨 邀請朋友', '📨 Invite friends') : touch ? L('🔗 複製連結', '🔗 Copy link') : L('🔗 複製邀請連結', '🔗 Copy invite link')}</button></div>
    <p class="tiny">${L('名單直接寫在連結裡，不用註冊，我們也沒有資料庫存它。拿到連結的人都看得到，填綽號就好。', 'The passenger list lives in the link itself: no account, no database. Anyone with the link can read it, so use nicknames.')}</p>`;
  $('crewList').onclick = (e) => {
    const b = e.target.closest('button'), i = b ? +b.closest('li').dataset.i : -1;
    if (!b) return;
    if (b.className === 'face') party.crew[i].f = (party.crew[i].f + 1) % FACES.length; else { const [m] = party.crew.splice(i, 1); if (m.n === party.me) party.me = ''; }
    changed();
  };
  $('crewForm').onsubmit = (e) => {
    e.preventDefault();
    const names = splitNames($('crewInput').value), before = party.crew.length;
    let msg = names.length ? '' : L('先填一個綽號', 'Type a nickname first');
    for (const x of names) {
      if (party.crew.some((m) => m.n === x)) { msg = L(`已經有一位${x}了，換個綽號`, `${x} is already on board. Try another nickname`); continue; }
      if (party.crew.length >= MAX) { msg = L(`一班車最多 ${MAX} 個人，坐滿了`, `The train is full at ${MAX}`); break; }
      const used = party.crew.map((m) => m.f), mine = FACES.indexOf(app.pax());
      party.crew.push({ n: x, f: !used.length && mine >= 0 ? mine : Math.max(0, FACES.findIndex((_, i) => !used.includes(i))) });
    }
    const got = party.crew.length - before;
    if (got) $('crewInput').value = '';
    if (got && !party.me) party.me = party.crew[before].n; // 自己填的第一個名字當作本人
    changed();
    if (!msg && got) msg = ticket?.crew ? L('上車了！把新的邀請連結傳回群組，大家才看得到你', 'You are on board! Send the new link back to the group so they can see you') : '';
    $('crewMsg').textContent = msg;
    $('crewInput').focus({ preventScroll: true });
  };
  $('crewClear').onclick = () => { party.crew = []; party.me = ''; changed(); };
  $('crewMerge').onclick = () => { party.crew.push(...others.splice(0).slice(0, MAX - party.crew.length)); changed(); $('crewMsg').textContent = L('併車成功！記得把新的連結傳回群組', 'Merged! Send the new link back to the group'); };
  $('paySeg').onclick = (e) => { const b = e.target.closest('button'); if (b) { party.pay = +b.dataset.v; changed(); } };
  $('inviteBtn').onclick = () => { if (ready()) share(inviteText(), inviteURL(), $('inviteBtn').parentElement); };
  $('lineBtn')?.addEventListener('click', (e) => { if (!ready()) e.preventDefault(); });
  renderCrew();
}
function ready() {
  if (!party.crew.length) { $('crewMsg').textContent = L('先填你的綽號，朋友才知道是誰揪的', 'Add your nickname first, so friends know who is inviting them'); $('crewInput').focus(); return false; }
  if (!app.trip()) { $('crewMsg').textContent = L('軌道還在鋪，等一下再按一次', 'Still laying track. Try again in a second'); return false; }
  return true;
}
export const reroll = () => { party.round = party.round % 999 + 1; save(); refreshLink(); }; // 再發一班＝換一張籤
function changed() { $('crewMsg').textContent = ''; save(); renderCrew(); }
export function renderCrew() {
  $('crewCount').textContent = `${party.crew.length}/${MAX}`;
  $('crewClear').classList.toggle('hidden', !party.crew.length);
  $('crewList').replaceChildren(...party.crew.map((m, i) => {
    const li = document.createElement('li');
    li.dataset.i = i;
    li.innerHTML = `<button type="button" class="face"><img alt=""></button><span></span>${i ? '' : `<em>${L('車長', 'Captain')}</em>`}<button type="button" class="off">×</button>`;
    li.querySelector('img').src = app.sprite(FACES[m.f]);
    li.querySelector('.face').setAttribute('aria-label', L(`換${m.n}的角色`, `Change ${m.n}'s character`));
    li.querySelector('.face').title = L('點一下換角色', 'Tap to change');
    li.querySelector('span').textContent = m.n;
    li.querySelector('.off').setAttribute('aria-label', L(`請${m.n}下車`, `Remove ${m.n}`));
    return li;
  }));
  if (party.crew.length < FULL) {
    const li = document.createElement('li'), k = FULL - Math.max(1, party.crew.length);
    li.className = 'npc';
    li.textContent = L(`＋ ${k} 個路人湊熱鬧`, `+ ${n(k, 'stranger')}`);
    $('crewList').append(li);
  }
  $('crewInput').placeholder = !party.crew.length ? L('先填你的綽號', 'Your nickname first') : ticket?.crew && !party.me ? L('填你的綽號，一起上車', 'Your nickname, and hop on') : L('朋友綽號，可一次貼多個', 'Friends, comma separated');
  $('crewMerge').classList.toggle('hidden', !others.length || party.crew.length >= MAX);
  $('crewMerge').textContent = L(`🔗 你上次那班還有${list(others.map((m) => m.n))}，一起接過來`, `🔗 ${list(others.map((m) => m.n))} rode with you last time. Bring them over`);
  [...$('paySeg').children].forEach((b, i) => b.classList.toggle('on', i === party.pay));
  refreshLink();
}
// 股票、期間或名單換了，LINE 按鈕的連結跟著換
export function refreshLink() {
  const url = inviteURL();
  document.querySelector('.crewbox .linkbox')?.remove(); // 舊連結別讓人複製到
  if ($('lineBtn')) $('lineBtn').href = url ? `https://line.me/R/share?text=${encodeURIComponent(`${inviteText()}\n${url}`)}` : '#';
}
// 收到邀請的人看到的標題
export const greeting = () => ticket?.crew && { title: L(`${ticket.crew[0].n}揪你坐失速列車！`, `${ticket.crew[0].n} saved you a seat on the runaway train!`),
  sub: L(`${app.stock()}，${ticket.start.replaceAll('-', '/')} → ${ticket.end.replaceAll('-', '/')}。${ticket.crew.length > 1 ? `車上已經有 ${ticket.crew.length} 個人` : '車上還很空'}，${ticket.pay === NO_PAY ? '看誰先被甩飛' : `第一個被甩飛的${PAY[ticket.pay].name}`}。`,
    `${app.stock()}, ${ticket.start} to ${ticket.end}. ${n(ticket.crew.length, 'passenger')} on board so far. ${ticket.pay === NO_PAY ? 'Who flies off first?' : `The first one thrown off ${PAY[ticket.pay].name}.`}`) };

// ---------- 行駛中 ----------
export function startRun(closes, skip, week) {
  const crew = party.crew.length ? party.crew : [{ n: L('你', 'You'), f: Math.max(0, FACES.indexOf(app.pax())) }];
  const t = app.trip(), people = board(crew);
  const plan = fates(closes, people, encode({ ...t, crew, round: party.round, pay: 0 }), skip); // 換誰請客不影響結局
  const box = $('tags');
  box.replaceChildren(...people.map((m) => { const s = document.createElement('span'); s.textContent = m.n; if (m.npc) s.className = 'npc'; return s; }));
  const mine = people.findIndex((m) => m.n === party.me);
  return { people, week, ...plan, cars: people.map((m) => FACES[m.f]), gone: new Set(), pos: [], fly: [], tags: [...box.children], yell: people.map(() => 0), slow: 0, snapped: false,
    payer: payer(people, plan.out), pay: pay(), round: party.round, solo: !party.crew.length, me: mine < 0 && !ticket?.crew ? 0 : mine, trip: t };
}
export const left = (run) => run.people.length - run.gone.size;
// 開到第 day 天（可以是小數）時該飛出去、但還在車上的人
export const due = (run, day) => run.out.filter((x) => day >= x.day - 0.5 && !run.gone.has(x.who));
export function eject(run, x) {
  const p = run.pos[x.who] || { x: 40, y: 80 };
  run.gone.add(x.who);
  run.fly.push({ who: x.who, face: run.cars[x.who], x: p.x, y: p.y - 11, vx: 26, vy: -95, t: 0 });
}
// 用小地圖跳日期：直接把人擺到那天該有的樣子，不播動畫
export function rewind(run, day) {
  run.gone = new Set(run.out.filter((x) => day >= x.day - 0.5).map((x) => x.who));
  run.fly.length = 0;
}
const YELLS = L(['啊啊啊啊！', '媽～～～', '我要下車！', '救命啊！', '煞車咧？！', '抓緊！', '我假牙掉了', '停損！停損！'], ['Aaaaah!', 'Mommy!', 'Let me off!', 'Help!', 'Where are the brakes?!', 'Hold on!', 'I lost my shoe!', 'Sell! Sell!']);
export function yell(run, k = -1) {
  const on = run.people.map((_, i) => i).filter((i) => !run.gone.has(i) && run.yell[i] <= 0);
  if (k < 0 && on.length) k = on[Math.floor(Math.random() * on.length)];
  if (k < 0) return false;
  run.yell[k] = 1.1;
  run.tags[k].textContent = YELLS[Math.floor(Math.random() * YELLS.length)];
  return true;
}
// 飛出去的人：先往上噴，開傘後慢慢飄下來。用畫面座標算，才不會一下子就被列車甩在後面看不到
export function drawFlyers(ctx, run, dt, floor) {
  for (let i = run.fly.length - 1; i >= 0; i--) {
    const f = run.fly[i], open = f.t > 0.6;
    f.t += dt;
    f.vy = open ? f.vy + (17 - f.vy) * Math.min(1, dt * 5) : f.vy + 120 * dt;
    f.vx += ((open ? -14 : 10) - f.vx) * Math.min(1, dt * 1.5);
    f.x += f.vx * dt; f.y += f.vy * dt;
    if (f.y > floor || f.t > 6) { run.fly.splice(i, 1); continue; }
    ctx.save();
    ctx.translate(Math.round(f.x), Math.round(f.y));
    if (open) ctx.rotate(Math.sin(f.t * 3) * 0.18); else ctx.rotate(Math.round(f.t * 8) * (Math.PI / 4));
    ctx.drawImage(flySprite(f.face, open), -6, -11);
    ctx.restore();
  }
}
// 名牌是疊在畫布上的文字（像素字型沒有中文）。人多就上下錯開
export function placeTags(run, px, dt, hide) {
  const rows = run.people.length > 7 ? 3 : 2;
  run.tags.forEach((el, k) => {
    if (run.yell[k] > 0) run.yell[k] -= dt;
    if (run.yell[k] <= 0 && el.textContent !== run.people[k].n) el.textContent = run.people[k].n;
    const f = run.fly.find((x) => x.who === k), p = f ? { x: f.x, y: f.y - (f.t > 0.6 ? 12 : 6) } : run.pos[k];
    const show = !hide && p && (f || !run.gone.has(k)) && p.x > 2;
    el.classList.toggle('hidden', !show);
    if (!show) return;
    el.classList.toggle('yell', run.yell[k] > 0);
    el.classList.toggle('fly', !!f);
    el.style.transform = `translate(${(p.x * px).toFixed(1)}px, ${((f ? p.y : p.y - 17) * px - (f ? 0 : (k % rows) * 18)).toFixed(1)}px) translate(-50%, -100%)`;
  });
}

// ---------- 結算 ----------
// 期間長的用週資料，跌幅是一整週的，要寫清楚
export const when = (run, x, day) => L(`${day(x.day)}${run.week ? ' 那週' : ' '}${x.chg < 0 ? `跌 ${pct(x.chg).slice(1)}` : '沒跌也滑出去'}`, `${run.week ? 'week of ' : ''}${day(x.day)}, ${x.chg < 0 ? `down ${pct(x.chg).slice(1)}` : 'slipped off anyway'}`);
// 名次由好到壞：[名次, 誰, 發生什麼事]
const ranks = (run) => [...run.stay.map((who) => ({ rank: 1, who })), ...[...run.out].reverse().map((x, i) => ({ rank: run.stay.length + i + 1, ...x }))];
export const winners = (run) => list(run.stay.map((k) => run.people[k].n));
export function headline(run) {
  const w = winners(run);
  return run.solo && run.stay[0] === 0 ? L('🏆 你撐到最後了！', '🏆 You held on to the end!') : L(`🏆 ${w}撐到最後！`, `🏆 ${w} held on to the end!`);
}
const bill = (run) => (run.pay && run.payer >= 0 ? L(`${run.pay.ico} ${run.people[run.payer].n}第一個飛出去，${run.pay.name}`, `${run.pay.ico} ${run.people[run.payer].n} flew off first and ${run.pay.name}`) : '');
export function boardHTML(run, day, sprite) {
  return `${bill(run) ? `<div class="bill">${esc(bill(run))}</div>` : ''}<ol class="ranks">${ranks(run).map((r) => {
    const m = run.people[r.who];
    return `<li class="${r.rank === 1 ? 'win' : r.who === run.payer ? 'last' : ''}"><i>${r.rank === 1 ? '🏆' : r.rank}</i><img alt="" src="${sprite(FACES[m.f])}"><div><b>${esc(m.n)}</b>${m.npc ? `<em>${L('路人', 'stranger')}</em>` : ''}<small>${r.rank === 1 ? L('煞車壞了也沒放手，一路坐到終點', 'No brakes, no problem. Rode it to the end') : `${when(run, r, day)}${L('，', ', ')}${r.land}`}</small></div></li>`;
  }).join('')}</ol>`;
}
export function resultText(run, day) {
  const first = run.out[0], name = (k) => run.people[k].n;
  return L(`🚨 ${app.stock()}失速列車第 ${run.round} 班，名次出爐\n🏆 撐到最後：${winners(run)}`, `🚨 ${app.stock()} runaway train, run ${run.round}\n🏆 Last one on board: ${winners(run)}`)
    + (first ? L(`\n🪂 第一個飛出去：${name(first.who)}（${when(run, first, day)}）`, `\n🪂 First to fly: ${name(first.who)} (${when(run, first, day)})`) : '')
    + (bill(run) ? `\n${bill(run)}` : '') + L('\n不服氣就自己上車，重新洗牌：', '\nThink you can do better? Hop on:');
}
export const cardRows = (run, day) => ranks(run).map((r) => ({ rank: r.rank, name: run.people[r.who].n, face: FACES[run.people[r.who].f], pay: r.who === run.payer && run.pay ? run.pay : null, note: r.rank === 1 ? L('坐到終點', 'to the end') : when(run, r, day) }));

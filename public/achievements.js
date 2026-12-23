// 成就系統（存在瀏覽器 localStorage）
import { L } from './i18n.js';

export const ACHIEVEMENTS = [
  { id: 'first', ico: '🎟️', name: L('初次搭乘', 'First Ride'), desc: L('完成第一趟雲霄飛車', 'Finish your first coaster ride') },
  { id: 'tsmc', ico: '⛰️', name: L('護國神山攻頂', 'Summit of the Silicon Shield'), desc: L('坐完台積電 2330', 'Ride TSMC (2330)') },
  { id: 'etf50', ico: '🇹🇼', name: L('台灣五十巡禮', 'Taiwan Top 50 Tour'), desc: L('坐完 0050', 'Ride the Taiwan 50 ETF (0050)') },
  { id: 'custom', ico: '🧭', name: L('自選玩家', 'Off the Beaten Track'), desc: L('坐一檔非熱門清單的股票', 'Ride a stock that is not on the popular list') },
  { id: 'collector', ico: '🗂️', name: L('集郵達人', 'Collector'), desc: L('累積坐過 5 檔不同股票', 'Ride 5 different stocks') },
  { id: 'drop5', ico: '🪂', name: L('自由落體', 'Free Fall'), desc: L('經歷單日跌超過 5%', 'Live through a one-day drop of more than 5%') },
  { id: 'limitup', ico: '🧨', name: L('漲停尖叫', 'Limit Up!'), desc: L('經歷單日漲 9.5% 以上', 'Live through a one-day gain of 9.5% or more') },
  { id: 'limitdown', ico: '🕳️', name: L('跌停惡夢', 'Limit Down Nightmare'), desc: L('經歷單日跌 9.5% 以上', 'Live through a one-day drop of 9.5% or more') },
  { id: 'highs', ico: '🎆', name: L('煙火大會', 'Fireworks Show'), desc: L('一趟內看到 10 次創新高煙火', 'See 10 new-high fireworks in one ride') },
  { id: 'speed', ico: '⚡', name: L('光速列車', 'Light Speed'), desc: L('時速突破 100 km/h', 'Go faster than 100 km/h') },
  { id: 'gforce', ico: '🛩️', name: L('戰鬥機飛行員', 'Fighter Pilot'), desc: L('承受 3.5G 以上', 'Pull more than 3.5 G') },
  { id: 'float', ico: '🪶', name: L('失重漂浮', 'Weightless'), desc: L('G 力低於 0（屁股離開座位）', 'Drop below 0 G (you left your seat)') },
  { id: 'marathon', ico: '🏃', name: L('五年馬拉松', 'Five-Year Marathon'), desc: L('坐完 5 年期間', 'Finish a 5-year ride') },
  { id: 'prophet', ico: '🎯', name: L('盤感很準', 'Good Instincts'), desc: L('發車前猜對終點方向', 'Guess the direction before departure') },
  { id: 'prophet3', ico: '🧠', name: L('盤感大師', 'Market Whisperer'), desc: L('累積猜對 3 次', 'Guess right 3 times') },
  { id: 'diamond', ico: '💎', name: L('鑽石手', 'Diamond Hands'), desc: L('經歷 30% 以上回檔仍坐到終點', 'Sit through a 30% drawdown to the finish') },
  { id: 'chicken', ico: '🐔', name: L('我要下車！', 'Let Me Off!'), desc: L('一趟內按 5 次暫停', 'Hit pause 5 times in one ride') },
  { id: 'leek', ico: '🥬', name: L('韭菜之心', 'Bag Holder'), desc: L('坐完一趟報酬 < -20%', 'Finish a ride down more than 20%') },
  { id: 'rich', ico: '🤑', name: L('財富自由', 'Financial Freedom'), desc: L('坐完一趟報酬 > +50%', 'Finish a ride up more than 50%') },
  { id: 'zen', ico: '🧘', name: L('心如止水', 'Inner Peace'), desc: L('整趟報酬在 ±2% 以內', 'Finish a ride within ±2%') },
  { id: 'future', ico: '🛸', name: L('穿越未來', 'Back to the Future'), desc: L('駛入 AI 預測軌道', 'Enter the AI projection track') },
  { id: 'allpax', ico: '👨‍👩‍👧‍👦', name: L('全員到齊', 'Full House'), desc: L('每位乘客都坐過', 'Ride with every passenger') },
  { id: 'night', ico: '🌙', name: L('夜盤戰士', 'Night Shift'), desc: L('在凌晨 0–5 點搭乘', 'Ride between midnight and 5 a.m.') },
  { id: 'coins50', ico: '🪙', name: L('錢滾錢', 'Compound Interest'), desc: L('遊戲模式一趟吃到 50 枚金幣', 'Grab 50 coins in one game ride') },
  { id: 'combo20', ico: '🔥', name: L('連擊大師', 'Combo Master'), desc: L('遊戲模式達成 20 連擊', 'Reach a 20-hit combo in game mode') },
  { id: 'flawless', ico: '🛡️', name: L('毫髮無傷', 'Untouched'), desc: L('遊戲模式沒被炸到就抵達終點', 'Finish a game ride without hitting a bomb') },
  { id: 'score5000', ico: '👑', name: L('股神', 'Legendary Trader'), desc: L('遊戲模式單趟 5,000 分', 'Score 5,000 in one game ride') },
  { id: 'derail', ico: '💥', name: L('出軌了', 'Derailed'), desc: L('遊戲模式愛心用光', 'Run out of hearts in game mode') },
  { id: 'crowd', ico: '🚃', name: L('人氣爆棚', 'Standing Room Only'), desc: L('列車接到 10 節車廂', 'Grow the train to 10 cars') },
  { id: 'liftoff', ico: '🚀', name: L('一飛衝天', 'Liftoff'), desc: L('終點選擇直接飛出軌道', 'Choose to blast off at the finish') },
  { id: 'freefall', ico: '🕳️', name: L('自由落體', 'Into the Void'), desc: L('終點選擇直接掉下去', 'Choose to drop at the finish') },
  { id: 'duel', ico: '⚔️', name: L('雙股對決', 'Head to Head'), desc: L('讓兩檔股票同一天出發', 'Send two stocks off on the same day') },
  { id: 'detective', ico: '🕵️', name: L('走勢偵探', 'Chart Detective'), desc: L('猜中一次每日神秘股', 'Solve a Daily Mystery Stock') },
  { id: 'detective7', ico: '🔎', name: L('名偵探', 'Master Detective'), desc: L('連續 7 天猜中每日神秘股', 'Solve the mystery 7 days in a row') },
  { id: 'wallst', ico: '🗽', name: L('進軍華爾街', 'Hello, Wall Street'), desc: L('坐完一檔美股', 'Ride a US stock') },
  { id: 'allmaps', ico: '🗺️', name: L('環遊大玩家', 'World Tour'), desc: L('六張地圖都坐過一次', 'Ride on all six maps') },
  { id: 'photo', ico: '📸', name: L('打卡留念', 'Say Cheese'), desc: L('做一張成績圖卡', 'Make a result card') },
  { id: 'timewarp', ico: '⏩', name: L('時光跳躍', 'Time Warp'), desc: L('點小地圖跳到別的日子', 'Jump to another day on the minimap') },
  { id: 'runaway', ico: '🚨', name: L('煞車是裝飾品', 'Brakes Are Optional'), desc: L('坐完一趟失速列車', 'Finish a runaway train ride') },
  { id: 'fullcrew', ico: '👯', name: L('揪團主', 'Party Starter'), desc: L('找齊 5 個人坐同一班失速列車', 'Get 5 people on one runaway train') },
  { id: 'laststand', ico: '🧲', name: L('屁股有磁鐵', 'Glued to the Seat'), desc: L('在失速列車上撐到最後', 'Be the last one on the runaway train') },
  { id: 'firstfly', ico: '🧋', name: L('今天我請客', 'Drinks Are on Me'), desc: L('第一個被失速列車甩飛', 'Be the first one thrown off') },
  { id: 'moon', ico: '🚀', name: 'To the Moon', desc: L('？？？（找找彩蛋）', '??? (there is a secret)') },
  { id: 'curious', ico: '🐣', name: L('好奇寶寶', 'Curious Cat'), desc: L('？？？（logo 好像可以點）', '??? (the logo looks clickable)') },
];

const KEY = 'stockcoaster.v1';

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}
function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 隱私模式 */ } }

export const store = (() => {
  const s = Object.assign({ got: {}, stocks: [], pax: [], maps: [], correct: 0, rides: 0 }, load());
  return {
    get state() { return s; },
    has: (id) => !!s.got[id],
    unlock(id) {
      if (s.got[id]) return null;
      s.got[id] = Date.now();
      save(s);
      return ACHIEVEMENTS.find((a) => a.id === id) || null;
    },
    addStock(code) { if (!s.stocks.includes(code)) s.stocks.push(code); save(s); return s.stocks.length; },
    addPax(p) { if (!s.pax.includes(p)) s.pax.push(p); save(s); return s.pax.length; },
    addMap(m) { if (!s.maps.includes(m)) s.maps.push(m); save(s); return s.maps.length; },
    addCorrect() { s.correct++; save(s); return s.correct; },
    addRide() { s.rides++; save(s); return s.rides; },
    count: () => Object.keys(s.got).length,
  };
})();

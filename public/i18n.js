// 語言：/en/ 底下的頁面是英文版（<html lang="en">）。中英文寫在同一行 L('中文', 'English')，改一邊才不會忘了另一邊。
export const EN = globalThis.document?.documentElement.lang === 'en';
export const L = (zh, en) => (EN ? en : zh);
export const LOCALE = L('zh-TW', 'en-US');
// 台灣紅漲綠跌；英文版照國際習慣綠漲紅跌。S 開頭是比較亮的版本，用在深色圖卡
const pick = (red, green) => (EN ? [green, red] : [red, green]);
export const [UP, DOWN] = pick('#ff4757', '#2ed573');
export const [SUP, SDOWN] = pick('#ff5a68', '#34d980');
// 英文複數：n(3, 'day') → 3 days
export const n = (k, word) => `${k.toLocaleString('en-US')} ${word}${k === 1 ? '' : 's'}`;

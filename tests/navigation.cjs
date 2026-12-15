// 由 test_navigation.py 呼叫，使用實際建置的程式碼，無須連線到股價 API。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const [, , output, site] = process.argv;
const read = file => fs.readFileSync(path.join(output, file), 'utf8');

// 單獨執行網址處理，略過畫布、背景音樂和資料請求。
const app = read('app.js');
const navigation = app.slice(app.indexOf('const ui ='), app.indexOf('let mode ='))
  .replace('import.meta.url', JSON.stringify(site + 'app.js'));
for (const [file, entry, share] of [
  ['', '?utm_source=test#top', '2330/'],
  ['2330/', '2330/?range=5y', '2330/?range=5y'],
  ['', '?code=9999&range=5y', '9999/?range=5y'],
  ['ride/2020-covid-crash/', 'ride/2020-covid-crash/', 'ride/2020-covid-crash/'],
]) {
  const html = read(file + 'index.html');
  const dataset = Object.fromEntries([...html.matchAll(/data-(code|start|end|ride)="([^"]+)"/g)]
    .map(([, k, v]) => [k, v]));
  const location = new URL(site + entry);
  const document = { title: '原標題', documentElement: { dataset } };
  const calls = [];
  const history = { replaceState(_, __, href) { location.href = href; calls.push(href); } };
  const { ui, shareURL, syncPreviewURL } = vm.runInNewContext(
    navigation + '\n({ ui, shareURL, syncPreviewURL })',
    { URL, URLSearchParams, document, location, history, KNOWN: {}, RANGES: { '5y': {} } });
  const initial = { ...ui };
  syncPreviewURL(ui);
  assert.deepEqual(calls, []);
  assert.equal(shareURL(), site + share);
  Object.assign(ui, { code: '2412', range: '1y' });
  syncPreviewURL(ui);
  assert.equal(location.href, site + '2412/');
  Object.assign(ui, initial);
  syncPreviewURL(ui);
  assert.equal(location.href, site + entry);
  assert.equal(document.title, '原標題');
}

function redirect(file, route) {
  const html = read(file);
  const link = { href: new URL(html.match(/<a [^>]*href="([^"]+)"/)[1], site).href };
  const location = new URL(site + route);
  let destination;
  location.replace = href => { destination = href; };
  vm.runInNewContext(html.match(/<script>([^]*?)<\/script>/)[1], {
    location, URL, document: { getElementById: () => link, querySelector: () => link },
  });
  return destination;
}
assert.equal(redirect('2330/2412/index.html', '2330/2412/?range=5y#go'), site + '2412/?range=5y#go');
assert.equal(redirect('404.html', '9999/?range=5y'), site + '?range=5y&code=9999');
assert.equal(redirect('404.html', '0050/9999/?code=0050'), site + '?code=9999');
assert.equal(redirect('404.html', 'missing/file.html'), site);

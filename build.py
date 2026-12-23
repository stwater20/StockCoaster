#!/usr/bin/env python3
"""產生 GitHub Pages 靜態網站：首頁 + 每檔上市櫃股票/ETF 一頁 + sitemap + robots + 404。

用法：python3 build.py --site-url https://<user>.github.io/StockCoaster/ --out _site
"""
import argparse
import datetime
import html
import json
import os
import re
import shutil
import subprocess
import time

import cards
import content
import en
import official
import prices
import seo
import tools
import us

# 模組 import：from './x.js' → from './x.js?v=版本'
IMPORT_RE = re.compile(r"(from\s+)(['\"])\./([\w-]+\.js)\2")
# 頁面引用的 css、js：任何一層目錄都要加版本
ASSET_RE = re.compile(r'((?:href|src)="(?!https?:)[^"?]*?(?:style|page|app|dca|limit|hours)\.(?:css|js))"')


def version():
    try:
        return subprocess.check_output(["git", "rev-parse", "--short", "HEAD"], text=True).strip()
    except Exception:  # noqa: BLE001
        return str(int(time.time()))


def write_legacy_links(out, site, stocks, extras):
    """舊版首頁預覽 2330 時曾把相對連結解析到 /2330/ 底下。僅替已知目的地產生跳轉。"""
    links = [f"{code}/" for code in seo.POPULAR if code in stocks]
    links.extend(path for path in extras if path.count("/") == 1 or path.startswith(("ride/", "theme/")))
    for path in links:
        directory = os.path.join(out, "2330", path)
        os.makedirs(directory, exist_ok=True)
        target = html.escape(seo.app_root(site) + path)
        canonical = html.escape(site + path)
        with open(os.path.join(directory, "index.html"), "w", encoding="utf-8") as f:
            f.write(f"""<!doctype html><html lang="zh-Hant"><meta charset="utf-8">
<title>股市雲霄飛車｜頁面已移動</title>
<link rel="canonical" href="{canonical}">
<noscript><meta http-equiv="refresh" content="0;url={target}"></noscript>
<a href="{target}">前往新網址</a>
<script>location.replace(document.querySelector('a').href + location.search + location.hash);</script>
</html>""")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--site-url", default=seo.SITE_DEFAULT)
    ap.add_argument("--out", default="_site")
    ap.add_argument("--prices", action="store_true", help="抓熱門股股價來算報酬表（需要連線，CI 用；股價本身不會放進網站）")
    a = ap.parse_args()
    site = a.site_url if a.site_url.endswith("/") else a.site_url + "/"
    out = a.out

    if os.path.exists(out):
        shutil.rmtree(out)
    shutil.copytree(seo.PUBLIC, out)

    # 快取破除：Cloudflare／瀏覽器會把 CSS、JS 快取好幾個小時，每次部署都換新版本號，
    # 否則手機會拿到新 HTML 配舊 CSS，版面就亂掉
    ver = version()
    for name in os.listdir(out):
        if name.endswith(".js"):
            fp = os.path.join(out, name)
            with open(fp, encoding="utf-8") as f:
                js = f.read()
            js = IMPORT_RE.sub(lambda m: f"{m.group(1)}{m.group(2)}./{m.group(3)}?v={ver}{m.group(2)}", js)
            with open(fp, "w", encoding="utf-8") as f:
                f.write(js)

    stocks = {**seo.load_stocks(refresh=True), **us.STOCKS}
    content.SNAPS = prices.load(stocks) if a.prices else {}
    if a.prices:
        try:
            tools.TWSE_CLOSED.update(official.holidays())
        except (OSError, ValueError, KeyError) as e:
            print(f"holidays: 沿用內建清單（{e!r}）")
    seo.CARDS = cards.build(out, stocks, content.SNAPS)
    tpl = seo.read_template()

    def write(path, page):
        d = os.path.join(out, path)
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, "index.html"), "w", encoding="utf-8") as f:
            f.write(ASSET_RE.sub(rf'\1?v={ver}"', page))

    write("", seo.render(tpl, site, None, stocks))
    write("en/", en.render_home(tpl, site, stocks))
    for code in stocks:
        write(f"{code}/", seo.render(tpl, site, code, stocks))
        write(f"en/{code}/", en.render_stock(tpl, site, code, stocks))

    # 長青內容頁：經典名場面、主題、產業、小教室、工具
    extras, abroad = content.extra_pages(tpl, site, stocks), en.pages(tpl, site, stocks)
    for path, page in {**extras, **abroad}.items():
        write(path, page)

    # 前端用：名場面清單、代號 → 名稱（自動完成、顯示名稱）
    for path, rides, names in (("", content.rides_json(), {c: v["name"] for c, v in stocks.items()}), ("en/", en.rides_json(), {c: en.name(c, stocks) for c in stocks})):
        with open(os.path.join(out, path, "rides.json"), "w", encoding="utf-8") as f:
            f.write(rides)
        with open(os.path.join(out, path, "stocks.json"), "w", encoding="utf-8") as f:
            json.dump(names, f, ensure_ascii=False, separators=(",", ":"))

    today = datetime.date.today().isoformat()
    weight = lambda p: "0.8" if p.count("/") == 1 or p.startswith(("ride/", "theme/", "vs/")) else "0.5"  # noqa: E731
    urls = [(site, "1.0"), (site + "en/", "1.0")] + [(site + p, weight(p.removeprefix("en/"))) for p in (*extras, *abroad)]
    urls += [(f"{site}{c}/", "0.9" if c in seo.POPULAR else "0.6") for c in stocks] + [(f"{site}en/{c}/", "0.7") for c in stocks if en.curated(c)]
    with open(os.path.join(out, "sitemap.xml"), "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
        for u, p in urls:
            f.write(f"  <url><loc>{u}</loc><lastmod>{today}</lastmod><changefreq>daily</changefreq><priority>{p}</priority></url>\n")
        f.write("</urlset>\n")
    with open(os.path.join(out, "robots.txt"), "w", encoding="utf-8") as f:
        f.write(f"User-agent: *\nAllow: /\n\nSitemap: {site}sitemap.xml\n")

    # 舊網址不列入 sitemap。未預先產生的代號（例如新上市）一律交給部署根目錄處理。
    write_legacy_links(out, site, stocks, extras)
    with open(os.path.join(out, "404.html"), "w", encoding="utf-8") as f:
        f.write(r"""<!doctype html><html lang="zh-Hant"><meta charset="utf-8">
<title>找不到頁面｜股市雲霄飛車</title>
<a id="home" href="%s">回到股市雲霄飛車首頁</a>
<script>
const home = new URL(document.getElementById('home').href);
let path = location.pathname.startsWith(home.pathname) ? location.pathname.slice(home.pathname.length) : '';
if (/^en(\/|$)/.test(path)) { path = path.slice(3); home.pathname += 'en/'; } // 英文版
const match = path.match(/^(?:\d[A-Z0-9]{3,5}\/)?(\d[A-Z0-9]{3,5})\/?$/i);
const abroad = path.match(/^([A-Za-z]{1,5}(?:[-.][A-Za-z])?)\/?$/); // 美股：/aapl/、/BRK.B/
const ticker = abroad && abroad[1].toUpperCase().replace('.', '-');
if (abroad && %s.includes(ticker)) {
  home.pathname += ticker + '/';
  home.search = location.search;
  home.hash = location.hash;
} else if (match || (abroad && abroad[1] === abroad[1].toUpperCase())) {
  home.search = location.search;
  home.searchParams.set('code', match ? match[1].toUpperCase() : ticker);
  home.hash = location.hash;
}
location.replace(home.href);
</script></html>""" % (html.escape(seo.app_root(site)), json.dumps(list(us.STOCKS))))
    with open(os.path.join(out, ".nojekyll"), "w") as f:
        f.write("")
    print(f"built {len(urls)} sitemap pages → {out}")


if __name__ == "__main__":
    main()

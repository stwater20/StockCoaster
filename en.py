"""英文版（/en/）：文案在 en_data.py，這裡負責把它們排成頁面。個股名稱跟前端共用 public/names.js。

中文版每一頁的英文版網址都是前面加 en/；shared() 列出兩種語言都有、要互相標 hreflang 的頁面。
"""
import functools
import json
import os
import re

import content
import en_data as D
import seo
import us
from seo import SECTOOLS, _e, app_root, meta_head

with open(os.path.join(seo.PUBLIC, "names.js"), encoding="utf-8") as _f:
    NAMES = {c: n.replace("\\'", "'") for c, n in re.findall(r"'(\w+)': '((?:[^'\\]|\\.)+)'", _f.read())}
NAMES |= {c: v["en"] + (" ADR" if v["industry"] == "台股 ADR" else "") for c, v in us.STOCKS.items()}
RIDES = [{**r, **D.RIDES[r["slug"]]} for r in content.RIDES]
_PAIR = {k.lower(): v for k, v in D.PAIRS.items()}
PAIRS = [{**p, "tag": _PAIR[p["slug"]][0], "text": _PAIR[p["slug"]][1]} for p in content.PAIRS]
THEMES = [{**t, "name": D.THEMES[t["slug"]][0], "intro": D.THEMES[t["slug"]][1]} for t in content.THEMES]
TW_THEMES = [t for t in THEMES if t["codes"][0][:1].isdigit()]
GROUPS = [(name, codes) for name, (_, codes) in zip(D.US_GROUPS, us.GROUPS)]
MARKET = {"twse": "Taiwan Stock Exchange", "tpex": "Taipei Exchange", "us": "US"}
SOURCE = "Price data: FinMind (original source for Taiwan stocks: Taiwan Stock Exchange and Taipei Exchange)."

NAV = [("daily/", "Daily puzzle"), ("runaway/", "Runaway"), ("taiwan/", "Taiwan"), ("us/", "US"), ("ride/", "Rides"), ("vs/", "Compare"), ("dca/", "DCA"), ("learn/", "Learn"), ("about/", "About")]
FOOTER = """<p>""" + SOURCE + """ The AI projection is a statistical estimate for entertainment. Nothing here is investment advice.</p>
    <p><a href="{p}about/">About</a> · <a href="{p}disclaimer/">Disclaimer</a> · <a href="{p}privacy/">Privacy</a> · <a href="{alt}" hreflang="zh-Hant" lang="zh-Hant">中文版</a></p>
    <p><a href="{sectools}" target="_blank" rel="noopener">🧰 SecTools.tw</a>: a train simulator, a flight simulator and more free browser games, no sign-up</p>"""


def curated(code):
    """有寫英文簡介的才給搜尋引擎收錄；其他約 2,000 檔照樣能玩，但不列入 sitemap。"""
    return code in NAMES


@functools.lru_cache(maxsize=1)
def shared():
    pages = {"", "about/", "disclaimer/", "privacy/", "learn/", "daily/", "runaway/", "us/", "ride/", "vs/", "theme/", "dca/", "limit/", "hours/", "crashes/"}
    pages |= {f"ride/{r['slug']}/" for r in RIDES} | {f"vs/{p['slug']}/" for p in PAIRS} | {f"theme/{t['slug']}/" for t in THEMES}
    return pages | {f"{c}/" for c in NAMES}


ACRONYMS = {"MSCI", "FTSE", "NYSE", "TAIEX", "NASDAQ", "TOPIX", "REIT", "TIPS"}


def calm(s):
    """官方英文簡稱常整串大寫（LUCKY CEMENT）。四個字母以下當縮寫留著，其餘改成一般寫法。"""
    if s != s.upper():
        return s
    least = 4 if " " in s else 5
    return re.sub(r"[A-Z]+", lambda m: m[0] if len(m[0]) < least or m[0] in ACRONYMS or not re.search("[AEIOUY]", m[0]) else m[0].capitalize(), s).replace("'S", "'s")


def name(code, stocks=None):
    return NAMES.get(code) or calm(((stocks or {}).get(code) or {}).get("en") or "") or code


def label(code, stocks=None):
    n = name(code, stocks)
    return n if n == code else f"{n} ({code})"


def _short(code, stocks):
    return code if code.startswith("00") or us.STOCKS.get(code, {}).get("industry") == "美股 ETF" else name(code, stocks)


def pair_name(p, stocks=None):
    return " vs ".join(_short(c, stocks) for c in p["codes"])


def _list(items, cls="stock-links"):
    return f'<ul class="{cls}">' + "".join(f'<li><a href="{u}">{t}</a></li>' for u, t in items) + "</ul>"


def _links(codes, stocks, p):
    return _list([(f"{p}{c}/", _e(name(c, stocks)) + ("" if name(c, stocks) == c else f" <small>{c}</small>")) for c in codes if c in stocks])


def _ld_page(title, desc, url, kind="WebPage", **more):
    return {"@context": "https://schema.org", "@type": kind, "name": title, "url": url, "description": desc, "inLanguage": "en", **more}


def _qa(pairs, tag="p"):
    return "".join(f"<h3>{_e(q)}</h3><p>{_e(a)}</p>" if tag == "h3" else f"<p><b>{_e(q)}</b><br>{_e(a)}</p>" for q, a in pairs)


# ---------- 遊戲頁範本：把 index.html 的中文換成英文 ----------
APP_TEXT = [
    ('<html lang="zh-Hant">', '<html lang="en">'),
    ("<b>股市雲霄飛車</b><span>台股・美股</span>", "<b>StockCoaster</b><span>Taiwan · US</span>"),
    ('title="成就"', 'title="Achievements"'), ('title="白天／夜晚模式" aria-label="切換白天／夜晚模式"', 'title="Day / night" aria-label="Switch between day and night"'),
    ('title="音效"', 'title="Sound"'), ('title="回選單"', 'title="Back to menu"'),
    ('<a class="icon glass round" id="btnLang" href="en/" hreflang="en" lang="en" title="English version">EN</a>', '<a class="icon glass round" id="btnLang" href="" hreflang="zh-Hant" lang="zh-Hant" title="中文版">中</a>'),
    ("今天想坐哪一檔？", "Which stock will you ride today?"),
    ("把台股、美股走勢鋪成雲霄飛車：紅漲綠跌、漲停衝天、跌停俯衝。放著自動看很療癒，切到遊戲模式還能邊坐邊撿紅包。", "Real Taiwan and US stock charts, turned into pixel roller coasters. Green climbs, red drops. Sit back and watch, or switch to game mode and grab coins on the way."),
    ("每日神秘股", "Daily mystery stock"), ("遮住名字的真實走勢，坐完猜是哪一檔", "A real chart with the name hidden. Ride it, then guess the stock"), ("開始猜", "Play"),
    ("失速列車：揪朋友一起坐", "Runaway train: ride with friends"), ("煞車壞了！看誰先被甩飛，第一個請喝珍奶", "The brakes are gone! First one thrown off buys the drinks"), ("揪團</span>", "Invite</span>"),
    ("熱門路線</div>", "Popular rides</div>"), ("🇹🇼 台股", "🇹🇼 Taiwan"), ("🇺🇸 美股", "🇺🇸 US"),
    ("自己挑一檔", "Pick your own"), ('placeholder="輸入代號或名稱，例如 2603、00878" maxlength="20" aria-label="股票代號或名稱"', 'placeholder="Ticker or name, e.g. 2603, MediaTek" maxlength="20" aria-label="Ticker or company name"'),
    ("⚔️ 雙股 PK：同一天出發，看誰跑得遠（可不選）", "⚔️ Head-to-head: same start, who goes further? (optional)"),
    ('placeholder="或自己填對手代號，例如 0056" maxlength="20" aria-label="PK 對手代號或名稱"', 'placeholder="Or type a rival, e.g. 0056" maxlength="20" aria-label="Rival ticker or name"'), ("不比了", "Clear"),
    ("經典名場面：一鍵重溫", "Famous moments"), ("要坐多久", "How long"),
    ("3 個月</button>", "3 mo</button>"), ("半年</button>", "6 mo</button>"), ("今年</button>", "YTD</button>"), ("1 年</button>", "1 yr</button>"), ("2 年</button>", "2 yr</button>"), ("5 年</button>", "5 yr</button>"), ("10 年</button>", "10 yr</button>"), ("自訂…</button>", "Custom…</button>"),
    ('aria-label="開始日期"', 'aria-label="Start date"'), ('aria-label="結束日期"', 'aria-label="End date"'), ("套用</button>", "Apply</button>"),
    ("誰陪你坐", "Ride with"), ("🗺️ 地圖", "🗺️ Map"), ("模式</div>", "Mode</div>"),
    ("🎢 自動觀賞：放著看就好", "🎢 Auto: sit back and watch"), ("🎮 遊戲模式：撿紅包、躲炸彈", "🎮 Game: grab coins, dodge bombs"), ("🚨 失速列車：看誰先被甩飛", "🚨 Runaway: who flies off first?"),
    ("發車前猜猜看：抵達終點時，股價會比出發時……", "Before you go: will the price end higher or lower?"),
    ("📈 漲上去", "📈 Higher"), ("📉 跌下來", "📉 Lower"), ("🤷 不猜，純坐", "🤷 Just riding"), ("發車！", "Ride!"),
    ("這是什麼？常見問題・熱門路線", "What is this? FAQ and popular rides"),
    ("utm_campaign=menu", "utm_campaign=menu-en"), ("<b>SecTools.tw</b>：火車駕駛、飛行模擬、資安扭蛋機……更多免費小遊戲，免註冊隨點即玩", "<b>SecTools.tw</b>: a train simulator, a flight simulator and more free browser games, no sign-up"),
    ('<a href="dca/">定期定額試算</a>・<a href="about/">關於本站</a>・<a href="disclaimer/">免責聲明</a>・<a href="privacy/">隱私權說明</a>', '<a href="en/dca/">DCA calculator</a> · <a href="en/about/">About</a> · <a href="en/disclaimer/">Disclaimer</a> · <a href="en/privacy/">Privacy</a>'),
    ("小額贊助", "Support us"),
    ("累積 <b", "Total <b"), ("<span>時速</span>", "<span>Speed</span>"), ("<span>G 力</span>", "<span>G-force</span>"), ("尖叫指數", "Screams"),
    ('title="點一下或拖曳，跳到任一天"', 'title="Tap or drag to jump to any day"'), ('aria-label="走勢小地圖：點一下或拖曳跳到任一天"', 'aria-label="Price minimap. Tap or drag to jump to any day"'),
    ("🏁 終點到了！最後要怎麼下車？", "🏁 End of the line! How do you want to get off?"), ("🚀 一飛衝天", "🚀 Blast off"), ("🕳️ 直接掉下去", "🕳️ Drop"),
    ("🕵️ 這是哪一檔？", "🕵️ Which stock is it?"), ("再看一下走勢", "Look at the chart again"), ("我要下車", "Let me off"),
    ("成就牆", "Achievements"), ("正在鋪軌道…", "Laying track…"),
]


@functools.lru_cache(maxsize=4)
def template(tpl):
    """中文範本 → 英文範本。每句都要剛好出現一次；漏翻的話 tests/ 會抓到。"""
    out = re.sub(r"(<!--SEO:HEAD-->).*?(<!--/SEO:HEAD-->)", r"\1\2", tpl, flags=re.S)
    for zh, text in APP_TEXT:
        if out.count(zh) != 1:
            raise ValueError(f"index.html 有改過，英文對照要跟著改：{zh!r} 出現 {out.count(zh)} 次")
        out = out.replace(zh, text)
    return out


def _app(tpl, site, path, stocks, *, title, desc, kw, ld, about, h1=None, sub=None, attrs="", index=True, crumbs=()):
    url = f"{site}en/{path}"
    if crumbs:
        ld = ld + [content._breadcrumb(site, [("StockCoaster", f"{site}en/"), *((n, f"{site}en/{u}") for n, u in crumbs)])]
    return seo.render_app(template(tpl), head=meta_head(site, title, desc, url, kw, ld, index=index), about=about, prefix=app_root(site),
                          h1=h1, sub=sub, attrs=attrs, path="en/" + path)


# ---------- 首頁與個股頁 ----------
FAQ = [
    ("Which stocks can I ride?", "Every stock and ETF listed in Taiwan, such as TSMC (2330), Foxconn (2317) and the Yuanta Taiwan 50 ETF (0050). US stocks and ETFs work too: type a ticker such as NVDA, TSLA, AAPL, VOO or QQQ."),
    ("Where do the prices come from?", "From FinMind, a public market data service. Taiwan prices originally come from the Taiwan Stock Exchange and the Taipei Exchange and update in the evening, Taipei time. US prices update after each close. Splits are adjusted, and ex-dividend gaps are labeled."),
    ("Is it free?", "Yes. There is nothing to install and no account to create. It runs in any phone or desktop browser."),
    ("Why is green up on this page but red up on the Chinese version?", "Taiwan uses red for gains and green for losses, the opposite of the US and Europe. The English version follows the international habit, the Chinese version follows the local one."),
    ("How does the AI projection work?", "It combines moving averages, RSI and recent momentum with 600 Monte Carlo simulations to estimate a median and an 80% range for the next 30 trading days. It is a statistical estimate for fun, not a forecast and not investment advice."),
    ("Can I compare two stocks?", "Yes. Add a rival and both trains leave on the same day from the same height, with dividends added back. You can also race a Taiwan stock against a US one."),
]


def nav_html(p, stocks):
    return ("<h3>Head-to-head</h3>" + _list([(f"{p}vs/{x['slug']}/", f"{x['emoji']} {_e(pair_name(x, stocks))}") for x in PAIRS])
            + "<h3>Famous market moments</h3>" + _list([(f"{p}ride/{r['slug']}/", f"{r['emoji']} {_e(r['short'])}") for r in RIDES])
            + "<h3>Themes</h3>" + _list([(f"{p}theme/{t['slug']}/", f"{t['emoji']} {_e(t['name'])}") for t in THEMES])
            + "<h3>Tools and guides</h3>" + _list([(f"{p}{u}", t) for u, t in TOOLS])
            + f'<p class="legal"><a href="{p}about/">About</a> · <a href="{p}disclaimer/">Disclaimer</a> · <a href="{p}privacy/">Privacy</a></p>')


TOOLS = [("dca/", "💧 DCA calculator"), ("crashes/", "📉 Every big crash, side by side"), ("hours/", "🕘 Taiwan and US market hours"), ("limit/", "🧮 Taiwan price limit calculator"),
         ("taiwan/", "🇹🇼 Taiwan stocks by theme"), ("us/", "🇺🇸 US stocks and ETFs"), ("daily/", "🕵️ Daily mystery stock"), ("runaway/", "🚨 Runaway train with friends"), ("learn/", "📖 Stock market terms")]


def _tail(p, stocks, code=None):
    return ("<h3>Popular Taiwan stocks</h3>" + _links([c for c in seo.POPULAR if c != code], stocks, p)
            + "<h3>Popular US stocks</h3>" + _links([c for c in us.POPULAR if c != code], stocks, p) + nav_html(p, stocks)
            + f'<h3>More free browser games</h3><p><a href="{SECTOOLS}" target="_blank" rel="noopener">SecTools.tw</a> also makes a '
              '<a href="https://train.sectools.tw/en/?utm_source=stockcoaster" target="_blank" rel="noopener">train simulator</a> and a '
              '<a href="https://airplane.sectools.tw/en/?utm_source=stockcoaster" target="_blank" rel="noopener">flight simulator from Taoyuan to Tokyo</a>. Free, no install, no sign-up.</p>'
            + f'<p>{SOURCE} Prices may be delayed or wrong. Not investment advice. <a href="{p}about/">About this site</a></p>')


def render_home(tpl, site, stocks):
    p = app_root(site) + "en/"
    title = "StockCoaster: Ride Stock Charts as Pixel Roller Coasters"
    desc = ("Type a ticker and ride its price chart as a pixel roller coaster. Every Taiwan stock plus US stocks and ETFs, custom dates, "
            "head-to-head races with dividends included, and a daily guess-the-stock puzzle. Free, no sign-up.")
    app = _ld_page("StockCoaster", desc, f"{site}en/", "WebApplication", applicationCategory="GameApplication", operatingSystem="Any", isAccessibleForFree=True,
                   offers={"@type": "Offer", "price": "0", "priceCurrency": "USD"}, publisher={"@type": "Organization", "name": "SecTools.tw", "url": "https://sectools.tw/"})
    about = ("<h2>A stock chart you can feel</h2>"
             "<p>StockCoaster turns real price history into a pixel-art roller coaster. Gains are slow, clanking climbs. Losses are screaming drops. Trading volume becomes the city below, "
             "so the busier the day, the taller the building. Maps include Taipei, Alishan, Kenting, Pingxi, New York and the Moon.</p>"
             "<p>Every stock and ETF listed in Taiwan is here, from TSMC to the smallest company, along with US names such as NVIDIA, Tesla, Apple, VOO and QQQ. "
             "Pick anything from three months to ten years, set your own dates, or send TSMC and NVIDIA off at the same time.</p>"
             "<h3>What you learn from a ride</h3><p>Return over the period, maximum drawdown, how many new highs there were, the best and worst day, and how often you screamed.</p>"
             "<h3>FAQ</h3>" + _qa(FAQ) + _tail(p, stocks))
    return _app(tpl, site, "", stocks, title=title, desc=desc, kw="stock chart game,stock market game,Taiwan stocks,TSMC stock,stock roller coaster,guess the stock,NVDA,VOO", ld=[app, content._faq(FAQ)], about=about)


def _periods(p, code):
    return "<p>Try another period: " + " · ".join(f'<a href="{p}{code}/?range={r}">{t}</a>' for r, t in
                                                  (("3mo", "3 months"), ("ytd", "this year"), ("1y", "1 year"), ("5y", "5 years"), ("10y", "10 years"))) + "</p>"


def stock_faq(code, stocks):
    n, info, note = name(code, stocks), stocks.get(code) or {}, D.NOTES.get(code)
    abroad = us.is_us(code)
    where = "in the US" if abroad else f"on the {MARKET.get(info.get('market'), 'Taiwan market')}"
    qs = [(f"What is the ticker of {n}?" if n != code else f"What is {code}?", f"{n} trades {where} under the ticker {code}." + (f" In short: {note}." if note else ""))]
    if abroad:
        qs.append((f"Is there a daily price limit on {n}?", "No. US stocks can move any amount in a day. Only the whole market pauses, when the S&P 500 falls 7%, 13% or 20%."))
        if info.get("industry") == "台股 ADR":
            qs.append(("How is the ADR different from the Taipei shares?", "An ADR stands for a fixed number of Taipei shares and trades in US dollars at US hours. The two prices often differ after conversion. The gap is called a premium or a discount."))
    else:
        etf = info.get("industry") == "ETF" or code.startswith("00")
        qs.append((f"How much can {n} move in one day?", "Taiwan limits most stocks and domestic ETFs to 10% up or down from the reference price. ETFs that hold foreign stocks have no limit." if etf else
                   "Taiwan limits most stocks to 10% up or down from the reference price each day. New listings have no limit for the first five days."))
        qs.append((f"When does {n} trade?", "Monday to Friday from 9:00 a.m. to 1:30 p.m. Taipei time (UTC+8), except on Taiwan market holidays."))
    qs.append((f"Will {n} go up or down?", f"Nobody knows. After today the train enters an AI projection, a median and an 80% range from 600 simulations covering 30 trading days. It is for entertainment and is not investment advice."))
    return qs


def render_stock(tpl, site, code, stocks):
    info, n, lab = stocks[code], name(code, stocks), label(code, stocks)
    p, abroad, good, note = app_root(site) + "en/", us.is_us(code), curated(code), D.NOTES.get(code)
    title = f"{lab} Stock Chart: Ride the Price History | StockCoaster"
    desc = (f"Ride the {lab} stock chart as a pixel roller coaster. See its return, maximum drawdown, new highs and best and worst day over any period since 2000"
            + (", or race it against another stock. Free, no sign-up." if good else ". Free, no sign-up."))
    ind = D.INDUSTRY.get(info.get("industry") or "", "")
    about = f"<h2>{_e(lab)} stock chart, as a ride</h2><p>" + (f"{_e(note)}. " if note else f"{_e(n)} is listed {'in the US' if abroad else 'on the ' + MARKET.get(info.get('market'), 'Taiwan market')}{f' ({ind})' if ind and ind != 'Other' else ''}. ")
    about += ("Press Ride and the last year of closing prices becomes one long track. Green climbs are gains, red drops are losses, and the buildings below show trading volume. "
              + ("There is no daily limit in the US, so earnings days can be very steep." if abroad else "Taiwan caps daily moves at 10%, so a crash often comes as several drops in a row.") + "</p>" + _periods(p, code))
    if good:
        table = content.perf_table([code], stocks, lambda c: name(c, stocks))
        about += f"<h3>{_e(n)} total return by period</h3>" + table if table else ""
        vs = [x for x in PAIRS if code in x["codes"]]
        about += f"<h3>Compare {_e(n)}</h3>" + _list([(f"{p}vs/{x['slug']}/", f"{x['emoji']} {_e(pair_name(x, stocks))}") for x in vs]) if vs else ""
        rd = [r for r in RIDES if r["code"] == code]
        about += f"<h3>Famous moments for {_e(n)}</h3>" + _list([(f"{p}ride/{r['slug']}/", f"{r['emoji']} {_e(r['short'])}") for r in rd]) if rd else ""
        th = [t for t in THEMES if code in t["codes"]]
        about += "<h3>Part of these themes</h3>" + _list([(f"{p}theme/{t['slug']}/", f"{t['emoji']} {_e(t['name'])}") for t in th]) if th else ""
        peers = [c for t in th for c in t["codes"] if c != code] or [c for g, codes in GROUPS if code in codes for c in codes if c != code]
        about += "<h3>Similar rides</h3>" + _links(list(dict.fromkeys(peers))[:12], stocks, p) if peers else ""
        faq = stock_faq(code, stocks)
        about += "<h3>FAQ</h3>" + _qa(faq) + _tail(p, stocks, code)
    else:
        faq = []
        about += (f'<p><a href="{p}">🎢 All rides</a> · <a href="{p}taiwan/">🇹🇼 Taiwan stocks by theme</a> · <a href="{p}about/">About</a> · <a href="{p}disclaimer/">Disclaimer</a></p>'
                  f"<p>{SOURCE} Prices may be delayed or wrong. Not investment advice.</p>")
    ld = [_ld_page(f"{lab} on StockCoaster", desc, f"{site}en/{code}/", "WebApplication", applicationCategory="GameApplication", operatingSystem="Any", isAccessibleForFree=True)]
    return _app(tpl, site, f"{code}/", stocks, title=title, desc=desc, kw=f"{n} stock,{code} stock,{n} stock chart,{n} stock price history,{code}", ld=ld + ([content._faq(faq)] if faq else []), about=about,
                h1=f"{_e(lab)}: ride the chart", sub=(f"{_e(note)}. " if note else "") + "Green climbs, red drops. Press Ride and see the return, the maximum drawdown and every new high.",
                attrs=f'data-code="{code}"', index=good, crumbs=[(lab, f"{code}/")])


# ---------- 名場面、PK、每日神秘股（遊戲頁） ----------
def render_ride(tpl, site, r, stocks):
    p, n = app_root(site) + "en/", name(r["code"], stocks)
    desc = f"{r['lede']} Ride the {n} chart from {r['start']} to {r['end']} as a pixel roller coaster."
    about = (f"<h2>{_e(r['title'])}</h2>" + "".join(f"<p>{_e(t)}</p>" for t in r["story"]) + "<h3>What to watch for</h3><ul>" + "".join(f"<li>{_e(w)}</li>" for w in r["watch"]) + "</ul>"
             + f'<p>Period: {r["start"]} to {r["end"]}. <a href="{p}{r["code"]}/">Ride the last year of {_e(n)}</a> · <a href="{p}crashes/">Compare every big crash</a></p>'
             + "<h3>Other famous moments</h3>" + _list([(f"{p}ride/{o['slug']}/", f"{o['emoji']} {_e(o['short'])}") for o in RIDES if o is not r]))
    return _app(tpl, site, f"ride/{r['slug']}/", stocks, title=f"{r['title']} | StockCoaster", desc=desc, kw=f"{r['short']},{n},{r['code']},stock market history", ld=[_ld_page(r["title"], desc, f"{site}en/ride/{r['slug']}/")],
                about=about, h1=_e(r["title"]), sub=_e(r["lede"]), attrs=f'data-code="{r["code"]}" data-start="{r["start"]}" data-end="{r["end"]}" data-ride="{r["slug"]}"', crumbs=[("Famous moments", "ride/"), (r["short"], f"ride/{r['slug']}/")])


def render_vs(tpl, site, x, stocks):
    p, (a, b) = app_root(site) + "en/", x["codes"]
    na, nb = name(a, stocks), name(b, stocks)
    title = f"{a if a == na else f'{na} ({a})'} vs {b if b == nb else f'{nb} ({b})'}: Which Returned More?"
    desc = f"{na} or {nb}? Compare total return with dividends and maximum drawdown over 1, 3, 5 and 10 years, then race the two charts as roller coasters. Free, no sign-up."
    about = (f"<h2>{_e(title)}</h2>" + "".join(f"<p>{_e(t)}</p>" for t in x["text"]) + content.perf_table([a, b], stocks, lambda c: name(c, stocks))
             + "<h3>How the race works</h3><p>Both trains leave on the same day from the same height. Yours runs on the main track, the rival follows the blue dashed line. "
               "Dividends are added back first, so the question is simply who has more money today after investing the same amount. If one was listed later, the race starts on the first day both have prices.</p>"
             + f'<p>Ride them one at a time: <a href="{p}{a}/">{_e(label(a, stocks))}</a> · <a href="{p}{b}/">{_e(label(b, stocks))}</a></p>'
             + "<h3>Other match-ups</h3>" + _list([(f"{p}vs/{o['slug']}/", f"{o['emoji']} {_e(pair_name(o, stocks))}") for o in PAIRS if o is not x]))
    return _app(tpl, site, f"vs/{x['slug']}/", stocks, title=f"{title} | StockCoaster", desc=desc, kw=f"{a} vs {b},{na} vs {nb},total return comparison,maximum drawdown", ld=[_ld_page(title, desc, f"{site}en/vs/{x['slug']}/")],
                about=about, h1=f"⚔️ {_e(na)} vs {_e(nb)}", sub=f"{_e(x['tag'])}. Same start date, dividends included. Press Ride and see who goes further.",
                attrs=f'data-code="{a}" data-vs="{b}" data-pair="{x["slug"]}"', crumbs=[("Head-to-head", "vs/"), (f"{a} vs {b}", f"vs/{x['slug']}/")])


DAILY_FAQ = [
    ("How do I play?", "You get one year of a real Taiwan stock with its name, dates and prices hidden. The start is set to 100. Ride it, then pick the stock from five choices. You have three tries, and each miss gives you a hint."),
    ("When does the puzzle change?", "Every day at midnight Taipei time (UTC+8). Everyone in the world gets the same stock."),
    ("Does sharing spoil the answer?", "No. The share text only has the puzzle number, how many tries you used and your streak."),
    ("Where is my streak stored?", "Only in your browser. There is no account. Clearing your browser data resets it."),
]


def render_daily(tpl, site, stocks):
    p = app_root(site) + "en/"
    title, desc = "Daily Mystery Stock: Guess the Stock From Its Chart | StockCoaster", "A real one-year stock chart with the name hidden. Ride it as a roller coaster and guess the stock in three tries. One new puzzle every day, free, no sign-up."
    about = ("<h2>Can you name the stock from its chart?</h2>" + _qa(DAILY_FAQ, "h3") + "<h3>Tips</h3><ul><li>Look at the size of the moves. Wild ones are often shipping lines or small chip companies. Slow climbs tend to be banks, telecoms or ETFs.</li>"
             "<li>A spike that later halves usually belongs to one hot year in one industry.</li><li>Not sure? Use a guess. The first hint tells you the industry.</li></ul>" + nav_html(p, stocks))
    return _app(tpl, site, "daily/", stocks, title=title, desc=desc, kw="guess the stock,stock chart game,daily stock puzzle,stock wordle", ld=[_ld_page(title, desc, f"{site}en/daily/"), content._faq(DAILY_FAQ)],
                about=about, h1="Daily mystery stock: which one is it?", sub="A real Taiwan stock with its name hidden. One puzzle a day, three tries.", attrs='data-code="2330" data-daily="1"', crumbs=[("Daily mystery stock", "daily/")])


RUNAWAY_FAQ = [
    ("How do I invite friends?", "Add nicknames, press Copy invite link and paste it in your group chat. Friends who open it see everyone on the same train. They can add themselves too, then send the new link back to the group."),
    ("Who gets thrown off first?", "The game finds the worst days in the period you picked and throws one passenger off on each, until one is left. The dates and losses are real. The order is a draw based on the ticket, so everyone has the same chance."),
    ("Does everyone see the same result?", "Yes. The passenger list, stock, dates and run number are all in the link, so the same link always ends the same way. Adding a passenger or pressing Run it again reshuffles the order."),
    ("Do friends show up on my screen when they join?", "Only after they send you their new link. There is no database, so nothing syncs by itself. If two friends joined separately, open one link after the other and the game offers to merge them."),
    ("Are the nicknames stored?", "Not by us. They are only in the link and in your own browser. Anyone with the link can read them, so use nicknames."),
    ("Can I ride alone?", "Yes, four strangers will keep you company. One train holds up to ten people."),
]


def render_runaway(tpl, site, stocks):
    p = app_root(site) + "en/"
    title, desc = "Runaway Train: Ride a Stock Chart With Friends, Last One On Wins | StockCoaster", "The brakes are gone. Add your friends' nicknames, send one link and see who gets thrown off the stock chart coaster first. Up to 10 people, free, no sign-up."
    about = ("<h2>No brakes, and your friends are on board</h2><p>Pick a stock, add your friends and put everyone on one roller coaster. Halfway up the brakes fail, the train speeds up, and every big loss in the real price history throws somebody off. They might land in a bubble tea stand or on the tip of Taipei 101.</p>"
             "<p>It is a quick way to decide who buys the drinks or does the dishes. Pick the forfeit before you leave.</p>" + _qa(RUNAWAY_FAQ, "h3")
             + "<h3>For a wilder ride</h3><ul><li>Pick a volatile stock or a period with a crash in it.</li><li>More people means more flying. Five or more works best.</li><li>Tap the screen during the ride to make everyone scream.</li></ul>" + nav_html(p, stocks))
    return _app(tpl, site, "runaway/", stocks, title=title, desc=desc, kw="party game,who pays,random picker game,group game link,stock chart game", ld=[_ld_page(title, desc, f"{site}en/runaway/"), content._faq(RUNAWAY_FAQ)],
                about=about, h1="Runaway train: who flies off first?", sub="The brakes are gone and your friends are on board. Add nicknames, send the link, and the first one off buys the bubble tea.", attrs='data-code="2330" data-runaway="1"', crumbs=[("Runaway train", "runaway/")])


# ---------- 一般內容頁 ----------
def more(p):
    items = [("", "🎢 Pick any stock and ride"), ("ride/", "🎬 Famous market moments"), ("vs/", "⚔️ Head-to-head"), ("theme/", "🗂️ Themes")] + TOOLS
    return "<h2>Keep exploring</h2>" + _list([(p + u, t) for u, t in items], "links")


def page(site, path, title, desc, kw, h1, lede, body, crumb, ld=(), parent=None, script=""):
    p = "../" * path.count("/")
    crumbs = [("StockCoaster", "en/")] + ([(parent[0], "en/" + parent[1])] if parent else []) + [(crumb, "en/" + path)]
    return content._page(site, "en/" + path, p, f"{title} | StockCoaster", desc, kw, h1, _e(lede), body + more(p) + script, crumbs, list(ld))


def _card(url, head, small, text="", go="Ride →"):
    return f'<a class="card" href="{url}"><b>{head}</b><small>{_e(small)}</small>' + (f"<span>{_e(text)}</span>" if text else "") + f'<span class="go">{go}</span></a>'


def _stock_cards(codes, stocks, p):
    return '<div class="grid">' + "".join(_card(f"{p}{c}/", _e(name(c, stocks)), " · ".join(x for x in ("" if name(c, stocks) == c else c, D.NOTES.get(c)) if x)) for c in codes if c in stocks) + "</div>"


def _items(site, named):
    return {"@context": "https://schema.org", "@type": "ItemList", "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": n, "url": f"{site}en/{u}"} for i, (n, u) in enumerate(named)]}


def render_ride_index(site, stocks):
    cards = "".join(_card(f"{r['slug']}/", f"{r['emoji']} {_e(r['short'])}", f"{name(r['code'], stocks)} · {r['start'][:7]} to {r['end'][:7]}", r["lede"]) for r in RIDES)
    return page(site, "ride/", "Famous Stock Market Moments You Can Ride", "The dot-com bubble, the 2008 crisis, the Covid crash, GameStop, Tesla, NVIDIA and Taiwan's wildest years. Sixteen real price charts, rebuilt as pixel roller coasters.",
                "stock market crashes,dot-com bubble,GameStop short squeeze,2008 financial crisis,market history", "Famous market moments",
                "The wildest stretches of US and Taiwan stock history. Ride one and you will remember it better than any article.", f'<div class="grid">{cards}</div>', "Famous moments", [_items(site, [(r["title"], f"ride/{r['slug']}/") for r in RIDES])])


def render_vs_index(site, stocks):
    cards = "".join(_card(f"{x['slug']}/", f"{x['emoji']} {_e(pair_name(x, stocks))}", x["tag"], x["text"][0], "Race →") for x in PAIRS)
    return page(site, "vs/", "Compare Two Stocks: VOO vs QQQ, NVDA vs AMD, TSMC vs NVIDIA", "Which returned more, VOO or QQQ? NVIDIA or AMD? TSMC or NVIDIA? Total returns with dividends, maximum drawdowns, and a roller coaster race between the two charts.",
                "compare stocks,VOO vs QQQ,VOO vs VTI,NVDA vs AMD,TSMC vs NVIDIA,total return comparison", "Head-to-head", "Two stocks leave on the same day with dividends added back. See who goes further and who falls harder. Any other pair works too: enter two tickers on the home page.",
                f'<div class="grid">{cards}</div>', "Head-to-head", [_items(site, [(pair_name(x, stocks), f"vs/{x['slug']}/") for x in PAIRS])])


def render_theme(site, t, stocks):
    p, codes = "../../", [c for c in t["codes"] if c in stocks]
    others = _list([(f"../{o['slug']}/", f"{o['emoji']} {_e(o['name'])}") for o in THEMES if o is not t], "links")
    body = (f'<p class="cta"><a class="btn" href="{p}{codes[0]}/">🎢 Start with {_e(name(codes[0], stocks))}</a></p>' + _stock_cards(codes, stocks, p)
            + "<h2>How to compare them</h2><p>Ride a few of them over the same period and note the return, the maximum drawdown and the worst day. That tells you quickly which ones are calm and which ones are not.</p><h2>Other themes</h2>" + others)
    return page(site, f"theme/{t['slug']}/", f"{t['name']}: {', '.join(name(c, stocks) for c in codes[:3])} and More", f"{t['intro']} {len(codes)} charts to ride, including {', '.join(label(c, stocks) for c in codes[:4])}.",
                f"{t['name']}," + ",".join(name(c, stocks) for c in codes[:6]), t["name"], t["intro"], body, t["name"], [_items(site, [(label(c, stocks), f"{c}/") for c in codes])], ("Themes", "theme/"))


def render_theme_index(site, stocks):
    cards = "".join(_card(f"{t['slug']}/", f"{t['emoji']} {_e(t['name'])}", ", ".join(name(c, stocks) for c in t["codes"][:4] if c in stocks) + "…", t["intro"], "See the list →") for t in THEMES)
    return page(site, "theme/", "Stock Themes: Taiwan Semiconductors, AI Servers, Dividend ETFs, Magnificent Seven", "Hand-picked lists of Taiwan and US stocks by theme: semiconductors, AI servers, shipping, financials, high-dividend ETFs, the Magnificent Seven and Taiwan ADRs.",
                "Taiwan semiconductor stocks,AI server stocks,Taiwan ETF,Magnificent Seven,Taiwan ADR", "Stock themes", "Not sure what to ride? Pick a theme, take a few rides, and see which ones are calm and which ones are wild.", f'<div class="grid">{cards}</div>', "Themes")


def render_taiwan(site, stocks):
    p = "../"
    faq = [("How do Taiwan tickers work?", "They are numbers. Ordinary shares have four digits, such as 2330 for TSMC. ETFs start with 00, such as 0050. On Yahoo Finance, add .TW for the Taiwan Stock Exchange or .TWO for the Taipei Exchange."),
           ("Can foreigners buy Taiwan stocks?", "It is possible, but it usually requires registration and a local broker or a global broker with access to Taiwan. Many overseas investors use ADRs such as TSM, or US-listed ETFs that hold Taiwanese companies. Check the rules that apply to you."),
           ("Why do charts from Taiwan look upside down in color?", "Taiwan shows gains in red and losses in green. This English version uses green for gains so it matches what you are used to."),
           ("What is the daily price limit?", "Most Taiwan stocks can move at most 10% per day from the reference price. New listings are exempt for five days, and ETFs that hold foreign stocks have no limit.")]
    body = (f'<p class="cta"><a class="btn" href="{p}2330/">🎢 Start with TSMC</a></p>'
            + "".join(f'<h2>{t["emoji"]} {_e(t["name"])}</h2><p>{_e(t["intro"])}</p>' + _stock_cards(t["codes"], stocks, p) for t in TW_THEMES)
            + f'<h2>Good to know</h2>{_qa(faq, "h3")}<p>More: <a href="{p}hours/">trading hours and holidays</a> · <a href="{p}limit/">price limit calculator</a> · <a href="{p}theme/taiwan-adr/">Taiwan ADRs in New York</a></p>')
    codes = list(dict.fromkeys(c for t in TW_THEMES for c in t["codes"] if c in stocks))
    return page(site, "taiwan/", "Taiwan Stocks in English: TSMC, Foxconn, MediaTek, 0050 and More", f"An English guide to {len(codes)} well-known Taiwan stocks and ETFs, grouped by theme, with tickers and one-line descriptions. Tap any of them to ride its price chart.",
                "Taiwan stocks,Taiwan stock list,TSMC stock 2330,Foxconn stock 2317,MediaTek stock,Taiwan ETF 0050,Taiwan stock ticker", "Taiwan stocks, in English",
                "The companies behind your phone, your laptop and most AI chips. Tickers, plain descriptions, and a roller coaster for each one.", body, "Taiwan stocks", [_items(site, [(label(c, stocks), f"{c}/") for c in codes]), content._faq(faq)])


def render_us(site, stocks):
    p = "../"
    faq = [("Can I ride a US stock that is not listed here?", "Yes. Go to the home page, switch to US and type the ticker. Most stocks and ETFs on the major US exchanges work."),
           ("Are dividends included?", "The single-stock track shows prices without cash or stock dividends, adjusted for splits. Head-to-head races, the return tables and the DCA calculator add dividends back."),
           ("How often do US prices update?", "After every trading day, a few hours after the close. Periods longer than three years use weekly prices, which makes the track smoother.")]
    body = (f'<p class="cta"><a class="btn" href="{p}NVDA/">🎢 Start with NVIDIA</a></p>' + "".join(f"<h2>{_e(g)}</h2>" + _stock_cards(codes, stocks, p) for g, codes in GROUPS)
            + "<h2>Match-ups</h2>" + _list([(f"{p}vs/{x['slug']}/", f"{x['emoji']} {_e(pair_name(x, stocks))}") for x in PAIRS if any(us.is_us(c) for c in x["codes"])], "links") + "<h2>FAQ</h2>" + _qa(faq, "h3"))
    return page(site, "us/", "US Stock Charts as Roller Coasters: NVIDIA, Tesla, Apple, VOO", f"Ride {len(us.STOCKS)} popular US stocks and ETFs as pixel roller coasters: NVIDIA, Tesla, Apple, Microsoft, VOO, QQQ and more. Compare them with each other or with Taiwan stocks.",
                "US stocks,NVIDIA stock chart,Tesla stock chart,VOO,QQQ,stock chart game", "US stocks and ETFs", "No daily limit means steeper drops. Pick one and ride, or send two off together.", body, "US stocks",
                [_items(site, [(label(c, stocks), f"{c}/") for c in us.STOCKS]), content._faq(faq)])


def render_learn(site, stocks):
    p = "../"
    faq = [D.GLOSSARY[i] for i in (10, 1, 5, 18, 20)]
    body = ('<nav class="toc">' + "".join(f'<a href="#{a}">{_e(t)}</a>' for t, a, _ in D.GLOSSARY) + "</nav>" + "".join(f'<section class="term" id="{a}"><h2>{_e(t)}</h2><p>{_e(d)}</p></section>' for t, a, d in D.GLOSSARY)
            + f'<h2>See it on a real chart</h2><p><a href="{p}2330/">TSMC</a>, <a href="{p}ride/2020-covid-crash/">the V-shaped recovery of 2020</a>, <a href="{p}ride/2022-rate-hike-bear/">a full-year bear market</a> or <a href="{p}ride/gamestop-short-squeeze/">the GameStop squeeze</a>.</p>')
    ld = [{"@context": "https://schema.org", "@type": "DefinedTermSet", "name": "Stock market terms", "inLanguage": "en", "hasDefinedTerm": [{"@type": "DefinedTerm", "name": t, "description": d, "url": f"{site}en/learn/#{a}"} for t, a, d in D.GLOSSARY]},
          content._faq([(f"What does {t[0].lower() + t[1:] if not t[:2].isupper() else t} mean?", d) for t, _, d in faq])]
    return page(site, "learn/", "Stock Market Terms Explained With a Roller Coaster", "Maximum drawdown, candlesticks, limit up, ex-dividend gaps, circuit breakers, short squeezes and what Taiwanese investors mean by leek. Short, plain explanations.",
                "stock market terms,maximum drawdown,limit up limit down,ex-dividend,short squeeze,circuit breaker,Taiwan stock slang", "Stock market terms", "The words you keep hearing, explained with a roller coaster.", body, "Stock market terms", ld)


def _sec(title, *paras):
    return f"<h2>{_e(title)}</h2>" + "".join(x if x.startswith("<") else f"<p>{_e(x)}</p>" for x in paras)


def render_about(site, stocks):
    import datetime
    p = "../"
    body = (
        _sec("What is this?", "StockCoaster turns the price history of Taiwan and US stocks into a pixel-art roller coaster. Gains are slow climbs, losses are screaming drops. Volume becomes the scenery, and the busiest day gets a landmark such as Taipei 101.",
             "The goal is simple: make numbers like returns and drawdowns something you can feel.")
        + _sec("How to play", f'<ol><li>Pick a stock or ETF, type any ticker or name, or choose one of the <a href="{p}ride/">famous moments</a>.</li><li>Choose a period from three months to ten years, or set your own dates.</li>'
               "<li>Press Ride. Auto mode just runs. Game mode lets you jump, grab coins and dodge bombs.</li><li>Want to compare two stocks? Add a rival. Both leave on the same day, dividends included.</li>"
               "<li>Bring friends: open a <a href='../runaway/'>runaway train</a>, add nicknames and send the link.</li><li>Tap the minimap to jump to any day.</li><li>At the end, blast off or drop, then check your results.</li></ol>")
        + _sec("What you see", "<ul><li><b>Green track</b>: the price rose. <b>Red track</b>: it fell. The Chinese version uses the opposite colors, as is the custom in Taiwan.</li><li><b>Purple track</b>: the AI projection after today. It is simulated, not a real price.</li>"
               "<li><b>Buildings</b>: trading volume that day.</li><li><b>Flags</b>: new highs. <b>More cars</b>: people buying the high. <b>Falling cars</b>: people selling after a drop.</li><li><b>Ex-dividend gaps</b>: labeled, so you do not mistake them for a crash.</li></ul>")
        + _sec("Where the data comes from", SOURCE + " Your browser asks for the stock you pick when you pick it. Prices may be delayed or wrong. The return tables are recalculated after every Taiwan trading day.",
               f'<p>Taiwan stock names, markets, industries, fund names and market holidays come from open data released in {datetime.date.today().year} by the Securities and Futures Bureau, Financial Supervisory Commission (Taiwan Stock Exchange and Taipei Exchange) under the <a href="https://data.gov.tw/en/license" target="_blank" rel="noopener">Open Government Data License</a>. Some English names are our own shorter versions.</p>',
               "Stock splits are adjusted. Periods longer than three years use weekly prices.")
        + _sec("How the AI projection works", "It estimates volatility from recent returns (EWMA), runs 600 Monte Carlo paths and shows the median and the 80% range for the next 30 trading days. Moving averages, RSI and momentum add a short description.",
               "It stretches past volatility into the future. It cannot know about news, earnings or anything unexpected, and it is only for fun.")
        + _sec("Who made it", f'<p>StockCoaster is made by <a href="{SECTOOLS}" target="_blank" rel="noopener">SecTools.tw</a>, a Taiwanese site with free browser tools and games. Found a mistake? Let us know through SecTools.tw.</p>'))
    return page(site, "about/", "About StockCoaster", "What StockCoaster is, how to play, what the track shows, where the prices come from and how the AI projection works. Made by SecTools.tw in Taiwan.",
                "StockCoaster,about,stock chart game,Taiwan stock data", "About StockCoaster", "How it works, where the data comes from, and what the AI does.", body, "About", [_ld_page("About StockCoaster", "About StockCoaster", f"{site}en/about/", "AboutPage")])


def render_disclaimer(site, stocks):
    body = (
        _sec("Not investment advice", "StockCoaster is a visual game for entertainment and learning. Prices, statistics, projections, comments, stock lists, descriptions and stories on this site are general information. They are not investment advice, a recommendation or an offer to buy or sell anything.",
             "This site is not a licensed investment adviser. Make your own decisions, ask a qualified professional when you need one, and accept the risk yourself.")
        + _sec("The AI projection is a simulation", "The purple track after today is a statistical simulation based on past volatility. Real prices may turn out completely different. The blast-off and drop endings are animations and say nothing about the future.")
        + _sec("Data may be wrong", SOURCE + " Data may be late, incomplete or incorrect, and adjustments for splits and dividends may not be exact. Before trading, check the exchange or your broker.", "Calculators on this site use simplified assumptions, which are listed on each page. Lists and descriptions are written by hand and may be out of date.")
        + _sec("Past performance", "Past performance does not predict future results. You can lose money investing.")
        + _sec("Trademarks and links", "Company names, tickers and trademarks belong to their owners and are used only for identification. No partnership or endorsement is implied. Signs and links to SecTools.tw lead to other free games by the same maker."))
    return page(site, "disclaimer/", "Disclaimer: For Entertainment, Not Investment Advice", "StockCoaster and its AI projection are for entertainment and learning. Prices come from third parties and may be delayed or wrong. Nothing here is investment advice.",
                "disclaimer,not investment advice,StockCoaster", "Disclaimer", "This is a game about stock charts. It is not investment advice.", body, "Disclaimer")


def render_privacy(site, stocks):
    body = (
        _sec("No account", "There is nothing to sign up for. We never ask for your name, email or phone number. The site has no third-party ads, only visitor statistics, described below.")
        + _sec("Statistics and cookies", '<ul><li><b>Google Analytics</b> counts page views, referring sites and rough device types, and uses a cookie to recognize a returning browser. Cloudflare forwards the data to Google. It may include your IP address, browser and device details and the pages you view. See <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener">how Google uses this information</a>.</li>'
               '<li><b>Cloudflare Web Analytics</b> counts page views, referring sites and loading speed. See the <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener">Cloudflare privacy policy</a>.</li></ul>',
               "To avoid being recognized, clear your cookies or use a private window. The game works the same, but achievements and scores will not be kept.",
               "This site carried Google ads until December 23, 2026, and other SecTools.tw sites still do. Your browser may hold cookies from them until you clear your site data.")
        + _sec("What stays in your browser", "<p>To remember your progress, the site stores the following in your browser's localStorage. It stays on your device:</p><ul><li>achievements, number of rides, correct guesses and which stocks you rode</li><li>high scores in game mode</li><li>daily puzzle results and streak</li><li>nicknames, characters and the forfeit you set on the runaway train</li>"
               "<li>theme and map settings</li><li>prices you have already loaded, so they open faster next time</li></ul>")
        + _sec("Outside services", "<ul><li><b>FinMind</b>: when you pick a stock, your browser asks FinMind's public API for its prices. The request has only the ticker and the dates. As with any connection, FinMind can see your IP address.</li>"
               "<li><b>GitHub Pages and Cloudflare</b> host and speed up the site and may log normal connection details such as IP addresses.</li><li><b>SecTools.tw links</b> carry utm parameters so we know the visit came from StockCoaster.</li></ul>")
        + _sec("Runaway train invites", "There is no database. Nicknames, characters, the stock and the dates are written into the invite link itself, after the # sign. Anyone with the link can read them, so use nicknames, not real names or phone numbers.",
               "Browsers do not send the part after # to our host, and the page removes it from the address before the statistics tools load, so they do not receive the nicknames.")
        + _sec("Sharing", "Share buttons use your device's own share menu, copy text or save an image. Result cards are drawn on your device and are not uploaded."))
    return page(site, "privacy/", "Privacy: Cookies, Statistics and What Stays on Your Device", "No account and no ads. Achievements and scores stay in your browser. This page lists the statistics tools, cookies and outside services the site uses.",
                "privacy,cookies,Google Analytics,StockCoaster", "Privacy", "No account, no ads. Here is what the site stores, what it counts and which services it talks to.", body, "Privacy")


def pages(tpl, site, stocks):
    """{路徑: HTML}，不含個股頁與首頁。路徑含 en/。"""
    import tools
    out = {"about/": render_about, "disclaimer/": render_disclaimer, "privacy/": render_privacy, "learn/": render_learn, "us/": render_us, "taiwan/": render_taiwan,
           "ride/": render_ride_index, "vs/": render_vs_index, "theme/": render_theme_index}
    out = {k: f(site, stocks) for k, f in out.items()}
    out["daily/"] = render_daily(tpl, site, stocks)
    out["runaway/"] = render_runaway(tpl, site, stocks)
    out |= {f"ride/{r['slug']}/": render_ride(tpl, site, r, stocks) for r in RIDES}
    out |= {f"vs/{x['slug']}/": render_vs(tpl, site, x, stocks) for x in PAIRS}
    out |= {f"theme/{t['slug']}/": render_theme(site, t, stocks) for t in THEMES}
    out |= tools.pages(site, stocks, "en")
    return {"en/" + k: v for k, v in out.items()}


def rides_json():
    return json.dumps([{k: r[k] for k in ("slug", "emoji", "short", "code", "start", "end")} for r in RIDES], ensure_ascii=False)

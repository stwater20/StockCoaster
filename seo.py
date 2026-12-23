"""SEO 頁面產生：每檔股票一個網址（/2330/），各自有標題、描述、結構化資料與內部連結。

server.py（本機即時產生）與 build.py（GitHub Pages 靜態輸出）共用。
"""
import datetime
import html
import json
import os
import re
import time
import urllib.parse

import official
import us

ROOT = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.join(ROOT, "public")
CACHE = os.path.join(ROOT, ".cache", "stocks.json")
SITE_DEFAULT = "https://stockcoaster.sectools.tw/"
SECTOOLS = "https://sectools.tw/tools?utm_source=stockcoaster&utm_medium=referral"
CODE_RE = official.CODE_RE

KNOWN = {
    "2330": "台積電", "0050": "元大台灣50", "2317": "鴻海", "2454": "聯發科", "2603": "長榮", "2382": "廣達",
    "0056": "元大高股息", "00878": "國泰永續高股息", "00919": "群益台灣精選高息", "006208": "富邦台50",
    "2308": "台達電", "2412": "中華電", "2881": "富邦金", "2882": "國泰金", "2891": "中信金", "2886": "兆豐金",
    "3008": "大立光", "2609": "陽明", "2615": "萬海", "3231": "緯創", "2357": "華碩", "2376": "技嘉",
    "3711": "日月光投控", "2303": "聯電", "6505": "台塑化", "1301": "台塑", "2002": "中鋼", "2618": "長榮航",
    "3661": "世芯-KY", "6488": "環球晶", "5274": "信驊", "8299": "群聯", "3529": "力旺", "6669": "緯穎",
    "1216": "統一", "2207": "和泰車", "2912": "統一超", "00940": "元大台灣價值高息", "00929": "復華台灣科技優息",
    "2610": "華航", "2884": "玉山金",
    **{c: v["name"] for c, v in us.STOCKS.items()},
}
POPULAR = ["2330", "0050", "2317", "2454", "2603", "2382", "0056", "00878", "2308", "2881",
           "2412", "3008", "2303", "00919", "006208", "3231", "2357", "3711", "2618", "6505"]
MARKET = {"twse": "上市", "tpex": "上櫃", "us": "美股"}


def label(name, code):
    """名稱（代號）；IBM、Visa 這種名稱就是代號的不重複寫。"""
    return name if name == code else f"{name}（{code}）"


def load_stocks(refresh=False):
    if not refresh and os.path.exists(CACHE):
        with open(CACHE, encoding="utf-8") as f:
            return json.load(f)
    for attempt in range(3 if refresh else 1):
        try:
            stocks = official.stocks()
            if len(stocks) < 1500:
                raise ValueError(f"股票清單只有 {len(stocks)} 檔，不太對")
            os.makedirs(os.path.dirname(CACHE), exist_ok=True)
            with open(CACHE, "w", encoding="utf-8") as f:
                json.dump(stocks, f, ensure_ascii=False)
            return stocks
        except Exception as e:  # noqa: BLE001
            err = e
            time.sleep(5 * attempt)
    if os.path.exists(CACHE):
        with open(CACHE, encoding="utf-8") as f:
            return json.load(f)
    if refresh:  # 正式建置：寧可失敗、讓線上維持舊版，也不要部署一份只剩幾十檔的網站
        raise RuntimeError(f"抓不到股票清單：{err}")
    return {c: us.STOCKS.get(c) or {"name": n, "industry": "", "market": "twse"} for c, n in KNOWN.items()}


def _e(s):
    return html.escape(str(s), quote=True)


def app_root(site):
    """選股會改寫目前網址，遊戲頁的連結固定以部署目錄為準。"""
    return urllib.parse.urlsplit(site).path.rstrip("/") + "/"


CARDS = set()  # build.py 畫好的分享縮圖；沒有專屬縮圖的頁面用共用的 og.png


def og_image(site, url):
    path = url[len(site):]
    key = path.strip("/").replace("/", "-")
    if key not in CARDS and path.startswith("en/"):
        key = "en"
    return f"{site}og/{key}.png?v={datetime.date.today():%Y%m%d}" if key in CARDS else f"{site}og.png"


def other(path):
    """另一種語言的同一頁；沒有對應頁就回那個語言的首頁。英文版的路徑都以 en/ 開頭。"""
    import en
    base = path[3:] if path.startswith("en/") else path
    base = base if base in en.shared() or CODE_RE.match(base[:-1]) or us.CODE_RE.match(base[:-1]) else ""
    return base if path.startswith("en/") else "en/" + base


def _alternates(site, path):
    """中英文互相指到對方，搜尋引擎才會依語言給對的版本；其他語言的人看英文版。"""
    import en
    base = path[3:] if path.startswith("en/") else path
    if base not in en.shared():
        return ""
    return "".join(f'\n  <link rel="alternate" hreflang="{lang}" href="{_e(site + p)}" />' for lang, p in (("zh-Hant", base), ("en", "en/" + base), ("x-default", "en/" + base)))


def head_html(site, code=None, info=None):
    if code and us.is_us(code):
        name, en = info["name"], info.get("en") or code
        title = f"{label(name, code)}股價走勢｜美股坐一趟雲霄飛車看懂漲跌 – 股市雲霄飛車"
        desc = (f"美股{label(name, code)}的股價走勢變成像素雲霄飛車！漲是喀喀喀爬坡、跌是全車尖叫俯衝，"
                f"一趟看懂最大回檔、創新高次數與單日最大漲跌，還能跟台股同時發車 PK。免費免註冊，手機也能玩。")
        url = f"{site}{code}/"
        kw = ",".join(dict.fromkeys([name, code, f"{name}股價", f"{code} 股價", f"{code} 股票", f"{name}走勢圖", en, "美股", info.get("industry") or "美股", "複委託", "股市雲霄飛車"]))
    elif code:
        name = info["name"]
        mk = MARKET.get(info.get("market"), "")
        ind = info.get("industry") or ""
        title = f"{name}股價走勢 {code}｜坐一趟雲霄飛車看懂漲跌 – 股市雲霄飛車"
        desc = (f"{name}（{code}）股價走勢變成像素雲霄飛車！漲是喀喀喀爬坡、跌是全車尖叫俯衝，"
                f"一趟看懂{name}的最大回檔、創新高次數與單日最大漲跌，還有 AI 走勢推演估算未來 30 個交易日的可能區間。免費免註冊，手機也能玩。")
        url = f"{site}{code}/"
        kw = f"{name},{code},{name}股價,{code}股價,{name}股價走勢,{name}走勢圖,{name}K線,台股,{ind or '台股'},股市雲霄飛車"
    else:
        title = "股市雲霄飛車｜台股、美股走勢變成雲霄飛車，台積電、輝達一鍵發車"
        desc = ("看盤太無聊？輸入股票代號，股價走勢立刻變成像素雲霄飛車：紅漲綠跌、漲停衝天、跌停俯衝。"
                "台股上市櫃、ETF 和美股都能坐，可自訂期間、兩檔 PK，附 AI 走勢推演與遊戲模式，免費免註冊。")
        url = site
        kw = "台股,美股,股價走勢,台積電股價,輝達股價,0050,VOO,ETF,存股,K線,股市遊戲,雲霄飛車,AI 股價預測"
    img = og_image(site, url)
    app = {
        "@context": "https://schema.org", "@type": "WebApplication", "name": "股市雲霄飛車 StockCoaster",
        "url": url, "description": desc, "applicationCategory": "GameApplication", "operatingSystem": "Any",
        "inLanguage": "zh-TW", "image": img, "isAccessibleForFree": True,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "TWD"},
        "publisher": {"@type": "Organization", "name": "SecTools.tw", "url": "https://sectools.tw/"},
    }
    ld = [app]
    if not code:
        ld.append(_faq_ld(FAQ))
    if code:
        ld.append({
            "@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "股市雲霄飛車", "item": site},
                {"@type": "ListItem", "position": 2, "name": f"{info['name']} {code}", "item": url},
            ]})
        ld.append(_faq_ld(stock_faq(code, info)))
    return meta_head(site, title, desc, url, kw, ld)


def _faq_ld(pairs):
    return {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in pairs]}


def meta_head(site, title, desc, url, kw, ld, index=True):
    today = datetime.date.today().isoformat()
    img, path = og_image(site, url), url[len(site):]
    name, locale = ("StockCoaster", "en_US") if path.startswith("en/") else ("股市雲霄飛車 StockCoaster", "zh_TW")
    return f"""<title>{_e(title)}</title>
  <meta name="description" content="{_e(desc)}" />
  <meta name="keywords" content="{_e(kw)}" />
  <link rel="canonical" href="{_e(url)}" />{_alternates(site, path)}
  <meta name="robots" content="{'index' if index else 'noindex'},follow,max-image-preview:large" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="{name}" />
  <meta property="og:locale" content="{locale}" />
  <meta property="og:title" content="{_e(title)}" />
  <meta property="og:description" content="{_e(desc)}" />
  <meta property="og:url" content="{_e(url)}" />
  <meta property="og:image" content="{_e(img)}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="{_e(title)}" />
  <meta name="twitter:description" content="{_e(desc)}" />
  <meta name="twitter:image" content="{_e(img)}" />
  <meta name="theme-color" content="#141633" />
  <meta name="dcterms.modified" content="{today}" />
  <script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>"""


def stock_faq(code, info):
    """個股頁常見問題：只寫不會過期的事實（代號、市場、產業、玩法）。"""
    import content
    if us.is_us(code):
        return us_faq(code, info)
    name = info["name"]
    mk = MARKET.get(info.get("market"), "")
    ind = info.get("industry") or ""
    is_etf = "ETF" in ind or code.startswith("00")
    note = content.NOTES.get(code)
    what = f"{name}的股票代號是 {code}" + (f"，在台股{mk}交易" if mk else "") + (f"，產業分類為{ind}" if ind and not is_etf else "") + "。"
    if note:
        what += f"簡單說：{note}。"
    qs = [(f"{name}的股票代號是多少？是上市還是上櫃？", what),
          (f"怎麼看{name}（{code}）的股價走勢？",
           f"打開股市雲霄飛車的 {code} 頁面按「發車」，{name}的歷史收盤價會鋪成雲霄飛車軌道：紅色爬坡是上漲、綠色俯衝是下跌，"
           "坐完會看到期間報酬、最大回檔、創新高次數與單日最大漲跌。"),
          (f"可以看{name}幾年前的股價嗎？",
           f"可以。期間可選近 3 個月、半年、今年以來、1 年、2 年、5 年、10 年，也能自訂起訖日期，最早可以回看到 2000 年（視{name}上市時間而定）。"),
          (f"{name}未來會漲還是跌？",
           f"沒有人能保證。坐到「今天」之後，AI 走勢推演會用均線、RSI、動能和 600 條蒙地卡羅模擬，估算{name}未來 30 個交易日的可能區間，"
           "只是統計推估、純屬娛樂，不構成投資建議。")]
    if is_etf:
        qs.insert(1, (f"{name}是什麼類型的 ETF？", f"{name}（{code}）是在台股{mk or ''}掛牌的 ETF。" + (f"特色：{note}。" if note else "")
                      + "ETF 一次買進一籃子股票，走勢通常比單一個股平穩，可以跟同類型 ETF 各坐一趟比比看。"))
    return qs


def us_faq(code, info):
    name, en, note = info["name"], info.get("en") or code, us.NOTES.get(code)
    adr = info.get("industry") == "台股 ADR"
    qs = [(f"{name}的美股代號是什麼？", f"{name}在美國掛牌的代號是 {code}" + (f"，英文是 {en}" if en not in (name, code) else "") + "。" + (f"簡單說：{note}。" if note else "")),
          (f"{name}股價有漲跌停嗎？", "沒有。美股個股沒有漲跌幅限制，財報當天跌兩三成都有可能，所以軌道會比台股陡。只有大盤單日跌 7%、13%、20% 時會觸發熔斷。"),
          (f"台灣時間幾點看得到{name}的最新收盤？", "美股收盤是台灣時間清晨 4 點（夏令）或 5 點（冬令），這裡的收盤價通常早上會更新，可能有延遲。"),
          (f"{name}未來會漲還是跌？", f"沒有人能保證。坐到「今天」之後，AI 走勢推演會用均線、RSI、動能和 600 條蒙地卡羅模擬，估算{name}未來 30 個交易日的可能區間，只是統計推估、純屬娛樂，不構成投資建議。")]
    if adr:
        qs.insert(1, ("ADR 跟台股有什麼不同？", "ADR 是台灣公司在美國掛牌的存託憑證，代表固定股數的台股。兩邊交易時間和幣別不同，所以價格換算後常有落差，叫做溢價或折價。"))
    return qs


def _links(codes, stocks, prefix):
    items = []
    for c in codes:
        if c in stocks:
            items.append(f'<li><a href="{prefix}{c}/">{_e(stocks[c]["name"])}{"" if stocks[c]["name"] == c else f" <small>{c}</small>"}</a></li>')
    return "<ul class=\"stock-links\">" + "".join(items) + "</ul>"


FAQ = [
    ("股價資料從哪裡來？多久更新一次？",
     "資料來源是 FinMind（台股原始資料：臺灣證券交易所、證券櫃檯買賣中心）。台股每個交易日傍晚更新，美股在台灣時間隔天早上更新。股票分割會自動還原，除權息造成的缺口會特別標示，不會被誤判成跌停。"),
    ("漲跌幅有含股利嗎？", "單檔走勢用實際收盤價，只還原股票分割，不含現金股利和配股，所以配股多的股票會跟還原後的數字差比較多。雙股 PK、歷年報酬表和定期定額試算都有把股利加回去。"),
    ("要付費、下載或註冊嗎？", "完全免費，免安裝、免註冊，用手機或電腦的瀏覽器打開就能玩。"),
    ("哪些股票可以坐？", "台股所有上市、上櫃股票和 ETF 都可以，例如台積電 2330、元大台灣50 0050、鴻海 2317、長榮 2603、國泰永續高股息 00878。美股也可以，例如輝達 NVDA、特斯拉 TSLA、蘋果 AAPL、台積電 ADR TSM、VOO、QQQ，清單裡沒有的美股直接輸入代號就行。"),
    ("AI 走勢推演是怎麼算的？準嗎？", "AI 走勢推演結合均線、RSI、近月動能與 600 條蒙地卡羅模擬，估算未來 30 個交易日的上漲機率、中位數與 80% 可能區間。它是統計推估，不是預測保證，純屬娛樂，不構成投資建議。"),
    ("可以分享給朋友嗎？", "每檔股票都有專屬網址，例如 /2330/、/NVDA/ 或 /0050/?range=5y。坐完按「分享這趟」，就能把報酬、最大回檔和尖叫次數傳給朋友。"),
]


def about_html(stocks, code=None, info=None, prefix=""):
    import content
    parts = []
    if code:
        name = info["name"]
        ind = info.get("industry") or ""
        mk = MARKET.get(info.get("market"), "")
        abroad = us.is_us(code)
        desc_ind = f"{mk}{('的' + _e(ind)) if ind else '股票'}" if mk else "股票"
        parts.append(f"<h2>{_e(label(name, code))}股價走勢雲霄飛車</h2>")
        if abroad:
            note = us.NOTES.get(code)
            parts.append(
                f"<p>{_e(label(name, code))}{('：' + _e(note)) if note else '是美股上市公司'}。按下「發車」，近一年的收盤價會鋪成一整條軌道，場景自動換到紐約。"
                "顏色維持台灣習慣：紅色爬坡是上漲、綠色俯衝是下跌。成交量越大樓越高，爆量那天會蓋出帝國大廈。</p>"
                "<p>美股沒有漲跌停，財報日的軌道常常突然變陡，抓好扶手。坐到「今天」之後，列車會駛入 AI 走勢推演的紫色未來軌道，看看接下來 30 個交易日可能落在哪個區間。</p>")
        else: parts.append(
            f"<p>{_e(name)}是台股{desc_ind}。按下「發車」，{_e(name)}近一年的收盤價會鋪成一整條軌道："
            f"紅色爬坡是上漲、綠色俯衝是下跌，成交量越大，底下的樓就蓋得越高。爆量那天還會蓋出一棟台北 101。</p>"
            f"<p>坐到「今天」之後，列車會駛入 AI 走勢推演的紫色未來軌道，看看{_e(name)}接下來 30 個交易日可能落在哪個區間。"
            f"一路上還會看到散戶追高上車、停損下車，比看 K 線圖有感多了。</p>")
        periods = [("3mo", "近 3 個月"), ("ytd", "今年以來"), ("1y", "近 1 年"), ("5y", "近 5 年"), ("10y", "近 10 年")]
        parts.append("<p>換個期間坐坐看：" + "・".join(
            f'<a href="{prefix}{code}/?range={period}">{label}</a>' for period, label in periods) + "</p>")
        if ind:
            peers = sorted((c for c, v in stocks.items() if v.get("industry") == ind and c != code), key=lambda c: (c not in KNOWN, c))[:16]
            if peers:
                parts.append(f"<h3>{'美股：' if abroad and '美股' not in ind else ''}{_e(ind)}的其他路線</h3>" + _links(peers, stocks, prefix))
            if abroad:
                parts.append(f'<p><a href="{prefix}us/">🇺🇸 看全部美股路線</a></p>')
            slug = content.RAW_TO_IND.get(ind)
            if slug:
                parts.append(f'<p><a href="{prefix}industry/{slug[0]}/">📂 看全部{_e(slug[1])}股票</a></p>')
        th = content.themes_of(code)
        if th:
            parts.append("<h3>收錄在這些主題</h3><ul class=\"stock-links\">" + "".join(
                f'<li><a href="{prefix}theme/{t["slug"]}/">{t["emoji"]} {_e(t["name"])}</a></li>' for t in th) + "</ul>")
        table = content.perf_table([code], stocks)
        if table:
            parts.append(f"<h3>{_e(name)}歷年含息報酬</h3>" + table)
        pk = content.pairs_of(code)
        if pk:
            parts.append(f"<h3>{_e(name)}跟誰比？</h3><ul class=\"stock-links\">" + "".join(
                f'<li><a href="{prefix}vs/{x["slug"]}/">{x["emoji"]} {content._pair_name(x, stocks)}</a></li>' for x in pk) + "</ul>")
        rd = content.rides_of(code)
        if rd:
            parts.append(f"<h3>{_e(name)}的經典名場面</h3><ul class=\"stock-links\">" + "".join(
                f'<li><a href="{content.ride_url(prefix, r)}">{r["emoji"]} {_e(r["short"])}</a></li>' for r in rd) + "</ul>")
        parts.append("<h3>常見問題</h3>" + "".join(f"<p><b>{_e(q)}</b><br>{_e(a)}</p>" for q, a in stock_faq(code, info)))
    else:
        parts.append("<h2>把 K 線坐一遍，比看盤更有感</h2>")
        parts.append(
            "<p>看盤看到眼睛花？股市雲霄飛車把台股和美股的歷史股價直接鋪成像素風雲霄飛車軌道。上漲是喀喀喀慢慢爬坡，"
            "下跌是整車人一起尖叫俯衝；成交量變成底下的街景，量越大樓越高。地圖有台北、阿里山、墾丁、平溪、紐約和月球，路上還有廟宇、超商、夜市燈籠，跟一台亂切車道的三寶機車。</p>"
            "<p>台股上市、上櫃股票和 ETF 全都能坐：台積電、0050、鴻海、長榮、0056、00878……美股的輝達、特斯拉、蘋果、VOO 也行，輸入代號就發車，還能讓台積電跟輝達同時出發。"
            "期間可以選近 3 個月、今年以來、1 年、5 年、10 年，也能自訂起訖日期，回味疫情崩盤、航運狂潮、AI 行情這些經典時刻。</p>"
            "<h3>坐完你會知道</h3><p>期間報酬、最大回檔、創新高次數、單日最大漲跌，還有你尖叫了幾次。"
            "想挑戰的話切到遊戲模式：點畫面跳躍、撿金幣跟紅包、閃過利空炸彈，看誰分數最高。</p>")
        parts.append("<h3>常見問題</h3>" + "".join(f"<p><b>{_e(q)}</b><br>{_e(a)}</p>" for q, a in FAQ))
    parts.append("<h3>熱門台股</h3>" + _links([c for c in POPULAR if c != code], stocks, prefix))
    parts.append("<h3>熱門美股</h3>" + _links([c for c in us.POPULAR if c != code], stocks, prefix))
    parts.append(content.nav_html(prefix))
    parts.append(
        f'<h3>還想玩點別的？</h3><p><a href="{SECTOOLS}" target="_blank" rel="noopener">SecTools.tw</a> 還有'
        '<a href="https://train.sectools.tw/?utm_source=stockcoaster" target="_blank" rel="noopener">火車駕駛模擬</a>、'
        '<a href="https://airplane.sectools.tw/?utm_source=stockcoaster" target="_blank" rel="noopener">桃園飛東京的飛行模擬</a>、'
        '<a href="https://gacha-sho.sectools.tw/?utm_source=stockcoaster" target="_blank" rel="noopener">資安扭蛋機</a>、'
        '<a href="https://tesla-roadster.sectools.tw/?utm_source=stockcoaster" target="_blank" rel="noopener">Roadster Rush 閃三寶賽車</a>、'
        '<a href="https://car.sectools.tw/?utm_source=stockcoaster" target="_blank" rel="noopener">停好停滿停車挑戰</a>'
        "，全部免費、免安裝、免註冊，隨點即玩。</p>")
    parts.append(f'<p>股價資料來源：FinMind（台股原始資料：臺灣證券交易所、證券櫃檯買賣中心），可能有延遲或錯誤，不構成投資建議。<a href="{prefix}about/">關於本站</a></p>')
    return "\n".join(parts)


_ASSET_RE = re.compile(r'(\s(?:href|src))="(?!https?:|#|/|\.\./|data:|mailto:)([^"]*)"')


def render_app(template, *, head, about, prefix, h1=None, sub=None, attrs="", path=""):
    """把 index.html 範本填好 SEO 內容。prefix 是部署目錄（檔案的根目錄），例如 / 或 /StockCoaster/；path 是這一頁的路徑，用來連到另一種語言。"""
    if "FinMind" not in about:  # 每一頁都要標示資料來源
        import en
        about += f"<p>{en.SOURCE} Not investment advice.</p>" if path.startswith("en/") else "<p>股價資料來源：FinMind（台股原始資料：臺灣證券交易所、證券櫃檯買賣中心），可能有延遲或錯誤，不構成投資建議。</p>"
    out = re.sub(r"<!--SEO:HEAD-->.*?<!--/SEO:HEAD-->", lambda m: "<!--SEO:HEAD-->" + head + "<!--/SEO:HEAD-->", template, flags=re.S)
    if h1:
        out = re.sub(r"<!--SEO:H1-->.*?<!--/SEO:H1-->", lambda m: f"<!--SEO:H1-->{h1}<!--/SEO:H1-->", out, flags=re.S)
    if sub:
        out = re.sub(r"<!--SEO:SUB-->.*?<!--/SEO:SUB-->", lambda m: f"<!--SEO:SUB-->{sub}<!--/SEO:SUB-->", out, flags=re.S)
    if attrs:
        out = re.sub(r'<html lang="([\w-]+)"', lambda m: f"{m.group(0)} {attrs}", out, count=1)
    out = re.sub(r'(id="btnLang" href=")[^"]*', lambda m: m.group(1) + _e(other(path)), out)
    if prefix:
        out = _ASSET_RE.sub(lambda m: f'{m.group(1)}="{prefix}{m.group(2)}"', out)
    return re.sub(r"<!--SEO:ABOUT-->.*?<!--/SEO:ABOUT-->", lambda m: "<!--SEO:ABOUT-->" + about + "<!--/SEO:ABOUT-->", out, flags=re.S)


def render(template, site=SITE_DEFAULT, code=None, stocks=None):
    """首頁或個股頁。兩者使用相同的部署目錄。"""
    stocks = stocks or {}
    info = stocks.get(code) if code else None
    if code and not info:
        info = {"name": KNOWN.get(code, code), "industry": "", "market": ""}
    prefix = app_root(site)
    return render_app(template, head=head_html(site, code, info), about=about_html(stocks, code, info, prefix), prefix=prefix,
                      h1=f"{_e(label(info['name'], code))}股價走勢雲霄飛車" if code else None, sub=_stock_sub(code, info) if code else None,
                      attrs=f'data-code="{code}"' if code else "", path=f"{code}/" if code else "")


def _stock_sub(code, info):
    import content
    note = content.NOTES.get(code)
    name = _e(info["name"])
    if us.is_us(code):
        return (f"{name}：{_e(note)}。" if note else f"美股{name}的股價走勢，鋪成一整條雲霄飛車軌道。") + "紅色爬坡是漲、綠色俯衝是跌，沒有漲跌停，坡度比台股更刺激。"
    lead = f"{name}：{_e(note)}。" if note else f"{name}（{code}）的股價走勢，鋪成一整條雲霄飛車軌道。"
    return lead + "紅色爬坡是漲、綠色俯衝是跌，按「發車」坐一趟，坐完告訴你最大回檔和創新高次數。"


def read_template():
    with open(os.path.join(PUBLIC, "index.html"), encoding="utf-8") as f:
        return f.read()

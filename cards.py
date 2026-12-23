"""分享縮圖：熱門個股、雙股 PK、經典名場面各一張 1200×630，貼到 LINE／Threads／FB 時顯示自己的走勢。

需要 Pillow 和一套中文字型（CI 會裝 fonts-noto-cjk）。缺任何一個就整批略過，頁面改用共用的 og.png。
"""
import concurrent.futures
import datetime
import os
import re

import content
import en
import prices
import seo

W, H, K = 240, 126, 5  # 底圖先用小尺寸畫，再放大成像素風；文字用原尺寸疊上去才清楚
UP, DOWN, RIVAL, GOLD = "#ff5a68", "#34d980", "#4cc9ff", "#ffb020"
FONTS = [("/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc", "Noto Sans CJK TC"),
         ("/System/Library/Fonts/STHeiti Medium.ttc", "Heiti TC")]


def _font_file():
    from PIL import ImageFont
    for path, family in FONTS:
        for i in range(12):
            try:
                if ImageFont.truetype(path, 20, index=i).getname()[0] == family:
                    return path, i
            except OSError:
                break
    raise RuntimeError("找不到中文字型")


def _sprites():
    """直接讀 pixel.js 的像素圖，車廂長相跟遊戲裡一樣。"""
    with open(os.path.join(seo.PUBLIC, "pixel.js"), encoding="utf-8") as f:
        js = f.read()
    pal = dict(re.findall(r"(\w): '(#\w+)'", re.search(r"const PAL = \{(.*?)\};", js).group(1)))
    car, chute = (re.findall(r"'([^']+)'", re.search(r"const %s = \[(.*?)\];" % k, js).group(1)) for k in ("CAR", "CHUTE"))

    def make(pax, lead):
        a, c, px = re.search(r"'%s': \{ a: '(#\w+)', c: '(#\w+)', px: \[(.*?)\]" % pax, js).groups()
        body = {"b": "#e83b4e", "t": "#ffd23f", "d": "#9c1c2c"} if lead else {"b": "#ffb020", "t": "#fff1a8", "d": "#b36b00"}
        dots = []
        for rows, extra, ox, oy in ((re.findall(r"'([^']+)'", px), {"a": a, "c": c}, 3, 0), (car, body, 0, 8)):
            for y, row in enumerate(rows):
                dots += [(ox + x, oy + y, _full({**pal, **extra}[ch])) for x, ch in enumerate(row) if ch != "."]
        return dots
    fly = [(1 + x, y - 7, _full(pal[ch])) for y, row in enumerate(chute) for x, ch in enumerate(row) if ch != "."] + [d for d in make("🧓", False) if d[1] < 8]
    return {"lead": make("🐻", True), "car": make("🐻", False), "rival": make("🐸", True), "crew": [make(p, not i) for i, p in enumerate("🐻🐱🐸👵🦖🐧")], "fly": fly}


def _full(c):
    return "#" + "".join(x * 2 for x in c[1:]) if len(c) == 4 else c


def _scene(closes, rival, hot, sprites, colors, crew=False):
    from PIL import Image, ImageDraw
    img = Image.new("RGB", (W, H))
    g = ImageDraw.Draw(img)
    top, mid = (18, 19, 47), ((74, 35, 82) if hot else (18, 59, 74))
    for y in range(H):
        t = min(1, y / 84)
        g.line([(0, y), (W, y)], fill=tuple(int(a + (b - a) * t) for a, b in zip(top, mid)))
    seed = 11

    def rnd():
        nonlocal seed
        seed = (seed * 1664525 + 1013904223) % 2 ** 32
        return seed / 2 ** 32
    for _ in range(60):
        v = int(110 + rnd() * 120)
        g.point((int(rnd() * W), int(rnd() * 80)), fill=(v, v, v))
    ground, x0, x1, y0, y1 = 112, 6, 226, 62, 102
    for x in range(0, W, 9):
        h = 6 + int(rnd() * 16)
        g.rectangle([x, ground - h, x + 7, ground], fill="#20234a")
        for y in range(ground - h + 2, ground - 2, 3):
            for q in range(1, 7, 2):
                if rnd() < 0.3:
                    g.point((x + q, y), fill="#ffd76a")
    both = closes + (rival or [])
    lo, hi = min(both), max(both)

    def rail(arr):
        ys = []
        for x in range(x0, x1 + 1):
            u = (x - x0) / (x1 - x0) * (len(arr) - 1)
            i = int(u)
            v = arr[i] + (arr[min(i + 1, len(arr) - 1)] - arr[i]) * (u - i)
            ys.append(round(y1 - (v - lo) / ((hi - lo) or 1) * (y1 - y0)))
        return ys
    ys = rail(closes)
    for x in range(x0, x1 + 1, 9):
        g.line([(x, ys[x - x0] + 2), (x, ground)], fill="#5b608c")
    g.rectangle([0, ground, W, ground + 1], fill="#1f7a4d")
    g.rectangle([0, ground + 2, W, H], fill="#171a33")
    rs = rail(rival) if rival else None
    if rs:
        for i in range(1, len(rs)):
            if i % 4 < 3:
                g.line([(x0 + i, rs[i - 1]), (x0 + i, rs[i])], fill=RIVAL)
    for i in range(1, len(ys)):
        g.line([(x0 + i, min(ys[i - 1], ys[i])), (x0 + i, max(ys[i - 1], ys[i]) + 1)], fill=colors[0] if ys[i] <= ys[i - 1] else colors[1])

    def car(kind, x, y):
        for dx, dy, col in (sprites[kind] if isinstance(kind, str) else sprites["crew"][kind]):
            if 0 <= x - 7 + dx < W and 0 <= y - 14 + dy < H:
                img.putpixel((x - 7 + dx, y - 14 + dy), tuple(int(col[i:i + 2], 16) for i in (1, 3, 5)))
    back = 0
    if rs:
        car("rival", x1 - 2, rs[-1])
        back = 16 if abs(rs[-1] - ys[-1]) < 16 else 0  # 兩台太近就錯開
    if crew:  # 失速列車：六個人一起坐，有一個已經飛出去
        for k in range(5, -1, -1):
            x = x1 - 2 - k * 15
            car(k, x, ys[x - x0])
        car("fly", 100, 70)
    for k in () if crew else (2, 1, 0):
        x = x1 - 2 - back - k * 15
        car("lead" if k == 0 else "car", x, ys[x - x0])
    return img.resize((W * K, H * K), Image.NEAREST)


def draw(closes, title, sub, big="", rival=None, vs=None, abroad=False, crew=False, _c={}):
    """vs：(甲, 乙) 時畫成 PK 版，只出題不公布結果。abroad：英文版，綠漲紅跌。"""
    from PIL import ImageDraw, ImageFont
    if not _c:
        _c["font"], _c["sprites"] = _font_file(), _sprites()
    up, down = (DOWN, UP) if abroad else (UP, DOWN)
    img = _scene(closes, rival, (closes[-1] >= closes[0]) != abroad, _c["sprites"], (up, down), crew)
    g = ImageDraw.Draw(img)
    path, index = _c["font"]

    def text(s, x, y, size, fill, anchor="ls", room=1100):
        f = ImageFont.truetype(path, size, index=index)
        w = f.getlength(s)
        if w > room:
            f = ImageFont.truetype(path, int(size * room / w), index=index)
        g.text((x, y), s, font=f, fill=fill, anchor=anchor, stroke_width=3, stroke_fill="#12132f")
        return min(w, room)
    if vs:
        text(vs[0], 60, 130, 84, "#ffffff", room=460)
        text("VS", 600, 122, 60, GOLD, "ms")
        text(vs[1], 1140, 130, 84, RIVAL, "rs", room=460)
        text(title, 600, 232, 64, GOLD, "ms")
        text(sub, 600, 288, 32, "#c9cdf0", "ms")
    else:
        used = text(big, 1140, 150, 124, up if big[0] == "+" else down, "rs", room=460) + 50 if big else 0  # 先畫數字，名稱再縮到剩下的寬度
        text(title, 60, 126, 84, "#ffffff", room=1080 - used)
        text(sub, 60, 184, 36, "#c9cdf0", room=1080 - used)
    text("StockCoaster" if abroad else "股市雲霄飛車", 60, 612, 34, GOLD)
    text("stockcoaster.sectools.tw", 1140, 612, 30, "#c9cdf0", "rs")
    return img.quantize(255, dither=0)


def _job(path, a, k):  # 給多核心用：每張圖各自獨立
    draw(*a, **k).save(path)


def _pct(closes):
    return f"{(closes[-1] / closes[0] - 1) * 100:+.1f}%"


def build(out, stocks, snaps):
    """寫出 og/<名稱>.png，回傳名稱集合（seo.og_image 用網址對應）。"""
    if not snaps:
        return set()
    try:
        _font_file()
    except (ImportError, RuntimeError) as e:
        print(f"cards: 略過（{e}）")
        return set()
    folder = os.path.join(out, "og")
    os.makedirs(folder, exist_ok=True)
    today = datetime.datetime.now(prices.TPE).date()
    since = (today - datetime.timedelta(days=365)).isoformat()
    jobs = {}

    def save(key, *a, **k):
        jobs[key] = (os.path.join(folder, f"{key}.png"), a, k)

    def both(key, *a, zh, foreign, **k):  # 中英文各一張
        save(key, *a, *zh, **k)
        save(f"en-{key}", *a, *foreign, abroad=True, **k)

    def name(c):
        return content._name(c, stocks)

    def label(c, name=name):  # IBM 這種名字就是代號的，不要寫兩次
        return c if name(c) == c else f"{name(c)} {c}"
    for code in prices.codes():
        if code in snaps:  # 跟單檔模式一樣：不含股利，只還原分割
            c = [p for d, p in prices.price_only(snaps[code]) if d >= since]
            if len(c) >= 20:
                both(code, c, zh=(label(code), f"近一年股價走勢（到 {snaps[code]['last'].replace('-', '/')}）", _pct(c)), foreign=(label(code, en.name), f"Past year, to {snaps[code]['last']}", _pct(c)))
    seed, wave = 5, [100.0]  # 每日神秘股：編一段假走勢當封面，不透露任何一題
    for i in range(240):
        seed = (seed * 1664525 + 1013904223) % 2 ** 32
        wave.append(wave[-1] * (1 + (seed / 2 ** 32 - 0.5) * 0.05 + (0.006 if i < 90 else -0.007 if i < 150 else 0.006)))
    both("daily", wave, zh=("每日神秘股：這是哪一檔？", "真實走勢，名字遮起來。每天一題，三次機會"), foreign=("Which stock is this?", "A real chart with the name hidden. One puzzle a day, three tries"))
    both("runaway", wave, crew=True, zh=("有人揪你坐失速列車", "煞車壞了，看誰先被甩飛！免註冊，打開就能坐"), foreign=("Runaway train", "Your friends are on board and the brakes are gone"))
    save("en", wave, "Ride stock charts", "Taiwan and US stocks as pixel roller coasters", abroad=True)
    long = [p for _, p in prices.adjusted(snaps["0050"])][::5] if "0050" in snaps else wave
    crash = [p for _, p in prices.price_only(snaps["ride-2020-covid-crash"])] if "ride-2020-covid-crash" in snaps else wave
    both("dca", long, zh=("定期定額試算", "每個月投入一樣的錢，10 年後變多少？"), foreign=("DCA calculator", "The same amount every month. What would it be worth?"))
    both("crashes", crash, zh=("歷次股災比一比", "跌多少、跌多久、多久漲回來"), foreign=("Market crashes compared", "How deep, how long, how fast the recovery"))
    both("limit", wave, zh=("漲停跌停計算機", "輸入昨收，漲停價和跌停價一次算"), foreign=("Taiwan price limits", "Limit up, limit down and tick sizes"))
    both("hours", wave, zh=("美股、台股開盤時間", "現在有沒有開盤？全部換算成台灣時間"), foreign=("Market hours", "Taiwan and US: is it open right now?"))
    for r, e in zip(content.RIDES, en.RIDES):
        s = snaps.get(f"ride-{r['slug']}")
        if s:
            c = [p for _, p in prices.price_only(s)]
            both(f"ride-{r['slug']}", c, zh=(r["short"], f"{label(r['code'])}　{r['start'][:7].replace('-', '/')} → {r['end'][:7].replace('-', '/')}", _pct(c)),
                 foreign=(e["short"], f"{label(r['code'], en.name)}, {r['start'][:7]} to {r['end'][:7]}", _pct(c)))
    for p in content.PAIRS:
        a, b = p["codes"]
        if a in snaps and b in snaps:
            x, y = ({d: v for d, v in prices.adjusted(snaps[c]) if d >= since} for c in (a, b))
            days = sorted(set(x) & set(y))
            if len(days) >= 20:
                k = x[days[0]] / y[days[0]]
                mine, rival = [x[d] for d in days], [y[d] * k for d in days]
                save(f"vs-{p['slug']}", mine, "誰跑得遠？", "近一年，含股利一起比", rival=rival, vs=(name(a), name(b)))
                save(f"en-vs-{p['slug']}", mine, "Who goes further?", "Past year, dividends included", rival=rival, vs=(en.name(a), en.name(b)), abroad=True)
    try:
        with concurrent.futures.ProcessPoolExecutor(min(4, os.cpu_count() or 1)) as pool:
            for f in [pool.submit(_job, *j) for j in jobs.values()]:
                f.result()
    except Exception as e:  # noqa: BLE001  縮圖是加分項目，畫壞了也不能讓整個網站停止更新
        print(f"cards: 失敗，改用共用縮圖（{e!r}）")
        return set()
    print(f"cards: {len(jobs)}")
    return set(jobs)

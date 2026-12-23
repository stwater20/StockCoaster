"""離線測試中英文頁面與試算工具：python3 -m unittest discover -s tests"""
import datetime
import json
from pathlib import Path
import re
import subprocess
import tempfile
import unittest
from unittest.mock import patch

import build
import content
import en
import prices
import seo
import tools

SITE = "https://stockcoaster.sectools.tw/"
CJK = re.compile(r"[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]")


def fake_snap(code, days=2700, drift=0.0004):
    """編一段十年走勢，只用來確認表格算得出來。"""
    last, out, price, seed = datetime.date(2026, 12, 22), [], 100.0, sum(map(ord, code))
    day = last - datetime.timedelta(days=3700)
    while day <= last:
        if day.weekday() < 5:
            seed = (seed * 1664525 + 1013904223) % 2 ** 32
            price *= 1 + drift + (seed / 2 ** 32 - 0.5) * 0.03
            out.append({"date": day.isoformat(), "close": round(price, 2), "adj": round(price, 2), "Trading_Volume": 1000})
        day += datetime.timedelta(days=1)
    return prices.pack(code, code, out, [])


class PagesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.out = Path(cls.tmp.name) / "site"
        codes = set(prices.codes()) | {"9999"}
        stocks = {c: {"name": seo.KNOWN.get(c, f"測試{c}"), "industry": "ETF" if c.startswith("00") else "半導體業", "market": "twse", "en": f"Test {c}"} for c in codes if c[0].isdigit()}
        snaps = {c: fake_snap(c) for c in codes} | {f"ride-{r['slug']}": fake_snap(r["code"]) for r in content.RIDES}
        with patch.object(seo, "load_stocks", return_value=stocks), patch.object(prices, "load", return_value=snaps), patch("official.holidays", side_effect=OSError("offline")), \
                patch("cards.build", return_value={"2330", "en", "en-2330"}), patch("sys.argv", ["build.py", "--site-url", SITE, "--out", str(cls.out), "--prices"]):
            build.main()
        cls.pages = {str(f.relative_to(cls.out).parent).replace(".", "", 1).strip("/") + "/" if f.parent != cls.out else "": f.read_text(encoding="utf-8")
                     for f in cls.out.rglob("index.html") if f.relative_to(cls.out).parts[0] != "2330" or len(f.relative_to(cls.out).parts) == 2}

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_english_pages_have_no_chinese(self):
        for path, page in self.pages.items():
            if path.startswith("en/"):
                text = re.sub(r"<!--(?!/?SEO).*?-->|/\*.*?\*/|//[^\n]*(?=\n)", "", page, flags=re.S)  # 原始碼註解不算
                text = text.replace(">中文<", "").replace(">中文版<", "").replace('title="中文版">中<', "").replace("(韭菜)", "")
                self.assertIsNone(CJK.search(text), f"{path}: {text[max(0, (CJK.search(text) or re.search('', text)).start() - 60):][:120]!r}")
                self.assertIn('<html lang="en"', page)

    def test_hreflang_is_mutual(self):
        """互相標示才有效：中文頁指到英文頁，英文頁也要指回來，而且兩頁都存在。"""
        def links(page):
            return dict(re.findall(r'hreflang="([\w-]+)" href="([^"]+)" />', page))
        paired = {p: links(x) for p, x in self.pages.items() if links(x)}
        self.assertGreater(len(paired), 300)
        for path, got in paired.items():
            zh, abroad = got["zh-Hant"][len(SITE):], got["en"][len(SITE):]
            self.assertEqual(abroad, "en/" + zh)
            self.assertEqual(got["x-default"], got["en"])
            self.assertIn(path, (zh, abroad))
            self.assertEqual(paired[zh], paired[abroad])
        self.assertEqual({p for p in en.shared() if p[:-1] not in seo.us.STOCKS and p in self.pages} - set(paired), set())

    def test_links_and_assets_exist(self):
        for path, page in self.pages.items():
            for url in re.findall(r'<(?:a|link|script|img)\b[^>]*(?:href|src)="([^"]+)"', page):
                target = re.sub(r"[?#].*", "", re.sub("^" + re.escape(SITE), "/", url))
                if re.match(r"https?:|mailto:", target) or not target:
                    continue
                full = (self.out / target[1:] if target.startswith("/") else self.out / path / target).resolve()
                if "/og/" in target:
                    continue  # 縮圖在這個測試裡沒有真的畫
                self.assertTrue((full / "index.html").is_file() if target.endswith("/") or not full.suffix else full.is_file(), f"{path} → {url}")

    def test_sitemap_matches_robots_meta(self):
        listed = set(re.findall(r"<loc>([^<]+)</loc>", (self.out / "sitemap.xml").read_text(encoding="utf-8")))
        for path, page in self.pages.items():
            indexed = 'content="index,follow' in page
            self.assertEqual(SITE + path in listed, indexed, path)
        self.assertIn('content="noindex,follow', self.pages["en/9999/"])
        self.assertIn('content="index,follow', self.pages["9999/"])

    def test_titles_are_unique(self):
        seen = {}
        for path, page in self.pages.items():
            title = re.search(r"<title>(.*?)</title>", page).group(1)
            self.assertNotIn(title, seen, f"{path} 跟 {seen.get(title)} 標題一樣")
            seen[title] = path

    def test_language_link_and_credit(self):
        for path, page in self.pages.items():
            link = re.search(r'<a [^>]*(?:id="btnLang"|class="lang") href="([^"]*)"', page).group(1)
            root = "" if path.startswith("en/") else "en/"
            base = path.removeprefix("en/")
            want = base if base in en.shared() or base == "9999/" else ""
            full = (self.out / link[1:] if link.startswith("/") else self.out / path / link).resolve()
            self.assertEqual(full, (self.out / root / want).resolve(), path)
            self.assertIn("FinMind", page, path)
            self.assertNotRegex(page, r"&lt;/?(a|p|b|li)\b", path)  # 標籤被當成文字印出來

    def test_runaway_page(self):
        for path in ("runaway/", "en/runaway/", "", "2330/"):
            page = self.pages[path]
            strip = page.index("sessionStorage.setItem('stockcoaster.ticket'")
            scripts = [m.start() for m in re.finditer(r"<script\b[^>]*\bsrc=", page)]
            self.assertTrue(scripts and strip < min(scripts), f"{path} 要先把綽號從網址拿掉，才載入其他程式")
        self.assertIn('data-runaway="1"', self.pages["runaway/"])
        self.assertNotIn("data-runaway", self.pages[""])  # 首頁預設還是自動觀賞
        self.assertIn("runaway/", self.pages["privacy/"] + self.pages["about/"])
        self.assertIn("綽號", self.pages["privacy/"])
        self.assertIn("icknames", self.pages["en/privacy/"])

    def test_versioned_assets(self):
        for path in ("dca/", "en/dca/", "en/limit/", "hours/", "en/ride/2020-covid-crash/", "en/theme/semiconductor/"):
            for url in re.findall(r'(?:href|src)="([^"]+\.(?:css|js)[^"]*)"', self.pages[path]):
                self.assertIn("?v=", url, path)
        self.assertRegex((self.out / "dca.js").read_text(encoding="utf-8"), r"from '\./data\.js\?v=")


class NamesTest(unittest.TestCase):
    def test_shouting_names_are_calmed(self):
        for raw, want in (("LUCKY CEMENT", "Lucky Cement"), ("YAGEO", "Yageo"), ("TCC", "TCC"), ("PEC", "PEC"), ("CAPITAL MSCI ETF", "Capital MSCI ETF"),
                          ("SHEN'S ART", "Shen's ART"), ("Uni-President", "Uni-President"), ("", "")):
            self.assertEqual(en.calm(raw), want)


class ToolsTest(unittest.TestCase):
    def test_limits_official_example(self):
        self.assertEqual(tools.limits(40.60), (44.65, 36.55))
        self.assertEqual(tools.limits(1500, day=datetime.date(2027, 7, 2)), (1650, 1350))
        self.assertEqual(tools.limits(1503, day=datetime.date(2027, 7, 2)), (1650, 1355))
        self.assertEqual(tools.limits(1503, day=datetime.date(2027, 7, 5)), (1653, 1353))

    def test_dca(self):
        flat = [((datetime.date(2016, 1, 1) + datetime.timedelta(days=i)).isoformat(), 50.0) for i in range(4000)]
        g = tools.dca(flat, 10, 1000)
        self.assertEqual((g["n"], round(g["value"]), round(g["irr"], 6)), (120, 120000, 0))
        grow = [(d, 50 * 1.08 ** (i / 365.25)) for i, (d, _) in enumerate(flat)]
        self.assertAlmostEqual(tools.dca(grow, 10, 1000)["irr"], 0.08, places=6)
        self.assertIsNone(tools.dca(flat[-900:], 10))

    def test_drawdown(self):
        got = tools.drawdown([("a", 10), ("b", 20), ("c", 12), ("d", 15), ("e", 21), ("f", 18)])
        self.assertEqual(got[:2] + got[3:], ("b", "c", "e"))
        self.assertAlmostEqual(got[2], -0.4)
        self.assertIsNone(tools.drawdown([("a", 10), ("b", 5), ("c", 9)])[3])

    def test_us_daylight_saving(self):
        self.assertEqual(tools.dst(2027), (datetime.date(2027, 3, 14), datetime.date(2027, 11, 7)))

    def test_browser_and_builder_agree(self):
        """網頁上的計算跟建置時寫進頁面的，要算出一樣的數字。"""
        refs = [x / 100 for x in (100, 905, 999, 1000, 1005, 4545, 4950, 5050, 9091, 9995, 10000, 45450, 50500, 90950, 100000, 123500, 214500)]
        days = ["2027-07-02", "2027-07-05"]
        series = prices.adjusted(fake_snap("VOO"))
        want = {"limits": [list(tools.limits(r, p, k, datetime.date.fromisoformat(d))) for r in refs for p, k in ((10, "stock"), (10, "etf"), (20, "etf")) for d in days],
                "dca": [[g["n"], g["value"], g["irr"], g["lump"]] for g in (tools.dca(series, y, 5000) for y in (1, 3, 5, 10))]}
        script = Path(__file__).with_name("tools.mjs")
        r = subprocess.run(["node", script], input=json.dumps({"refs": refs, "days": days, "series": series, "want": want}), text=True, capture_output=True)
        self.assertEqual(r.returncode, 0, r.stderr)

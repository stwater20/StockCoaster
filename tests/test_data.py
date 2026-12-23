"""離線測試股價處理與還原權息（需要 Node）：python3 -m unittest discover -s tests"""
import contextlib
import datetime
import io
import json
import os
from pathlib import Path
import random
import subprocess
import tempfile
import unittest
from unittest import mock
import zipfile

import content
import official
import prices
import seo
import us


def fake_series(seed):
    """隨機走勢 + 除息、減資、分割各一次。"""
    rnd = random.Random(seed)
    c, close = 100.0, []
    days = [0] + [rnd.choice([1, 1, 1, 1, 3]) for _ in range(299)]
    for i in range(300):
        c *= 1 + rnd.uniform(-0.05, 0.05)
        c *= {80: 0.93, 150: 1.4, 220: 0.25}.get(i, 1)
        close.append(round(c, 2))
    snap = {"code": "1111", "base": "2025-01-02", "d": days, "c": close, "v": [1] * 300, "ev": []}
    dates = [d for d, _ in prices.adjusted(snap)]
    snap["ev"] = [[dates[80], 0.93], [dates[150], 1.4]]
    return snap


class DataTest(unittest.TestCase):
    def test_no_price_data_is_published(self):
        """FinMind 條款不允許公開散布原始資料：公開目錄裡不能有任何股價檔。"""
        self.assertEqual([str(p) for p in Path(seo.PUBLIC).rglob("*.json")], [])
        tracked = subprocess.run(["git", "ls-files"], cwd=seo.ROOT, capture_output=True, text=True, check=True).stdout.split("\n")
        self.assertEqual([f for f in tracked if f.endswith((".json", ".csv")) and not f.startswith(".claude/")], [])

    def test_frontend(self):
        snaps = [fake_series(i) for i in range(3)]
        with tempfile.NamedTemporaryFile("w", suffix=".json") as f:
            json.dump({"series": [{"snap": s, "adjusted": prices.adjusted(s)} for s in snaps]}, f)
            f.flush()
            subprocess.run(["node", Path(__file__).with_name("data.mjs"), seo.PUBLIC, f.name], check=True)

    def test_daily(self):
        subprocess.run(["node", Path(__file__).with_name("daily.mjs"), seo.PUBLIC], check=True)

    def test_crew(self):
        subprocess.run(["node", Path(__file__).with_name("crew.mjs"), seo.PUBLIC], check=True)

    def test_event_detection(self):
        rows = [{"date": "2026-01-02", "close": 100.0, "spread": 1.0}, {"date": "2026-01-05", "close": 101.0, "spread": 1.0},
                {"date": "2026-01-06", "close": 95.0, "spread": 0.0}, {"date": "2026-01-07", "close": 24.0, "spread": 0.0}]
        self.assertEqual(prices.event_days(rows), {"2026-01-06", "2026-01-07"})
        self.assertFalse(prices.is_split(rows, "2026-01-06"))
        self.assertTrue(prices.is_split(rows, "2026-01-07"))

    def test_official(self):
        """官方開放資料：民國日期、沒成交的「---」、權證要濾掉；重跑不會重複；資料不完整就不存。"""
        feed = {
            ("twse", "daily"): [{"Date": "1151222", "Code": c, "Name": n, "ClosingPrice": p, "Change": "-50.0000", "TradeVolume": "23,705"}
                                for c, n, p in (("2330", "台積電 ", "2,145.00"), ("0050", "元大台灣50", "90.45"), ("030001", "權證", "1.00"), ("9999", "停牌", ""))],
            ("tpex", "daily"): [{"Date": "1151222", "SecuritiesCompanyCode": c, "CompanyName": c, "Close": p, "Change": "-19.00 ", "TradingShares": "10"}
                                for c, p in (("6488", "550.00"), ("00788B", " ---"))],
            ("twse", "company"): [{"公司代號": "2330", "公司簡稱": "台積電", "產業別": "24", "英文簡稱": " TSMC　"}, {"公司代號": "1234", "公司簡稱": "黑松", "產業別": "02"}],
            ("twse", "fund"): [{"基金代號": "0050", "基金英文名稱": "Taiwan  Top 50 ETF"}],
            ("tpex", "company"): [{"SecuritiesCompanyCode": "6488", "CompanyAbbreviation": "環球晶", "SecuritiesIndustryCode": "24"}],
            ("twse", "ex"): [{"Date": "1160107", "Code": "0050", "CashDividend": "", "Exdividend": "息"}],
            ("tpex", "ex"): [{"Date": "1151223", "SecuritiesCompanyCode": "6488", "CashDividend": "0.392000", "StockDividend": "0.000000"}],
        }
        small = {m: {**f, "least": 1} for m, f in official.FEEDS.items()}
        with mock.patch.object(official, "rows", lambda m, k: feed[m, k]), mock.patch.object(official, "FEEDS", small), tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(official.daily("twse"), ("20261222", [["0050", "90.45", "-50.0000", "23705"], ["2330", "2145.00", "-50.0000", "23705"]]))
            got = official.stocks()
            self.assertEqual(got["2330"], {"name": "台積電", "industry": "半導體業", "market": "twse", "en": "TSMC"})
            self.assertEqual((got["0050"]["industry"], got["0050"]["en"], got["1234"]["name"], sorted(got)), ("ETF", "Taiwan Top 50 ETF", "黑松", ["0050", "00788B", "1234", "2330", "6488", "9999"]))
            for _ in range(2):
                official.save_tw(tmp, "tpex")
            with open(f"{tmp}/tpex/2026/20261222.csv", encoding="utf-8") as f:
                self.assertEqual(f.read(), "code,close,change,volume\n6488,550.00,-19.00,10\n")
            with open(f"{tmp}/tpex/ex.json", encoding="utf-8") as f:
                self.assertEqual(json.load(f), {"20261223 6488": {"SecuritiesCompanyCode": "6488", "CashDividend": "0.392000"}})
            feed["twse", "daily"][0]["Date"] = "1151221"
            with self.assertRaises(ValueError):
                official.save_tw(tmp, "twse")
        self.assertFalse(set(official.INDUSTRY.values()) - set(content.RAW_TO_IND) - {"其他", "存託憑證"})

    def test_sec(self):
        """美國證管會：只留站上的股票、CUSIP 不留、處理過的檔案不重抓。"""
        def zipped(*lines):
            blob = io.BytesIO()
            with zipfile.ZipFile(blob, "w") as z:
                z.writestr("a.txt", "SETTLEMENT DATE|CUSIP|SYMBOL|QUANTITY (FAILS)|DESCRIPTION|PRICE\n" + "\n".join(lines) + "\nTrailer record count 3")
            return blob.getvalue()
        files = {"/files/cnsfails202611a.zip": zipped("20261102|037833100|AAPL|5|APPLE INC|250.10", "20261102|1|ZZZZ|5|X|1.00", "20261102|084670702|BRK.B|5|B|."),
                 "/files/cnsfails202206a.zip": zipped("20220601|30303M102|FB|5|META|193.64", "20220602|084670702|BRKB|5|B|310.00")}
        asked = []

        def fake(url, agent=None, tries=3):
            asked.append((url, agent))
            return "".join(f'<a href="{u}">' for u in files).encode() if url == official.SEC_PAGE else files[url[len(official.SEC):]]
        with mock.patch.object(official, "get", fake), mock.patch.object(official, "SEC_LEAST", 1), tempfile.TemporaryDirectory() as tmp:
            official.save_us(tmp, "me", pause=0)
            official.save_us(tmp, "me", pause=0)
            self.assertEqual(len(asked), 4)  # 列表兩次、檔案各一次
            self.assertEqual({a for _, a in asked}, {"me"})
            self.assertEqual(sorted(os.listdir(tmp + "/us")), ["AAPL.csv", "BRK-B.csv", "META.csv", "files.txt"])
            with open(tmp + "/us/META.csv", encoding="utf-8") as f:
                self.assertEqual(f.read(), "settlement_date,previous_close\n20220601,193.64\n")

    def test_us(self):
        """美股：直接用還原收盤價；沒有漲跌停，單日腰斬不能當成分割。"""
        api = [{"date": f"2021-01-{d}", "stock_id": "GME", "Close": c, "Adj_Close": a, "Volume": 9000} for d, c, a in ((26, 40.0, 20.0), (27, 90.0, 45.0), (28, 45.0, 45.0))]
        with mock.patch.object(prices, "finmind", lambda *q: api if q[0] == "USStockPrice" else self.fail(q)):
            snap = prices.pack("GME", "GameStop", prices.daily("GME", "2021-01-01", "2021-02-01"), [])
        self.assertEqual(prices.adjusted(snap), [["2021-01-26", 20.0], ["2021-01-27", 45.0], ["2021-01-28", 45.0]])
        self.assertEqual([c for _, c in prices.price_only(snap)], [40.0, 90.0, 45.0])
        tpe = lambda *a: datetime.datetime(*a, tzinfo=prices.TPE)  # noqa: E731
        for now, want in ((tpe(2026, 12, 23, 6), tpe(2026, 12, 22, 7)), (tpe(2026, 12, 23, 8), tpe(2026, 12, 23, 7)), (tpe(2026, 12, 21, 20), tpe(2026, 12, 19, 7))):
            self.assertEqual(prices.last_update(now, abroad=True), want.timestamp())
        self.assertFalse([c for c in us.STOCKS if not us.CODE_RE.match(c)] + [c for c in seo.POPULAR if us.is_us(c)])
        self.assertEqual({c for x in us.THEMES + us.PAIRS for c in x["codes"] if us.is_us(c)} - set(us.STOCKS), set())

    def test_build_cache_and_fallback(self):
        rows = [{"date": f"2026-01-{d:02d}", "close": 100.0 + d, "spread": 1.0, "Trading_Volume": 5000} for d in range(1, 21)]
        ride = {"slug": "x", "code": "2330", "start": "2026-01-01", "end": "2026-01-31"}

        def load(api):
            calls = []

            def fake(*q):
                calls.append(q[0])
                if isinstance(api, Exception):
                    raise api
                return api
            with mock.patch.object(prices, "finmind", fake), contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()) as log:
                return prices.load({}), len(calls), log.getvalue()

        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(prices, "CACHE", tmp), \
                mock.patch.object(prices, "codes", lambda: ["2330"]), mock.patch.object(content, "RIDES", [ride]):
            down = OSError("402")
            self.assertEqual(load(down)[0], {})  # 什麼都沒有：略過，不中斷建置
            snaps, n, log = load(rows)
            self.assertEqual((sorted(snaps), n), (["2330", "ride-x"], 2))
            self.assertIn("'new': 2", log)
            self.assertEqual(load(down)[1], 0)  # 夠新：完全不問資料源
            f = Path(tmp) / "2330.json"
            f.write_text(json.dumps({**json.loads(f.read_text()), "built": 1_600_000_000}))
            snaps, n, log = load(down)  # 過期又抓不到：沿用舊的
            self.assertIn("'stale': 1", log)
            self.assertEqual(snaps["2330"]["built"], 1_600_000_000)

    def test_stats(self):
        series = [["2025-01-02", 100.0], ["2025-06-02", 150.0], ["2025-09-01", 120.0], ["2026-01-02", 130.0]]
        self.assertAlmostEqual(prices.stats(series, 1)["ret"], 0.3)
        self.assertAlmostEqual(prices.stats(series, 1)["mdd"], -0.2)
        self.assertIsNone(prices.stats(series, 3))

    def test_source_credit_and_no_ads(self):
        """FinMind 免費版的條件：要標示來源、限非商業用途（不能放廣告）"""
        stocks = {"2330": {"name": "台積電", "market": "TWSE", "industry": "半導體業"}, "NVDA": {"name": "輝達", "market": "US", "industry": "半導體"}}
        pages = []
        for code in (None, "2330", "NVDA"):
            pages.append(seo.about_html(stocks, code, stocks.get(code), "../" if code else ""))
        for html in pages:
            self.assertIn("股價資料來源：FinMind", html)
        root = Path(__file__).resolve().parent.parent
        for f in ["content.py", "seo.py", *[str(x.relative_to(root)) for x in (root / "public").rglob("*") if x.suffix in (".html", ".js")]]:
            self.assertNotIn("adsbygoogle", (root / f).read_text(encoding="utf-8"), f)


if __name__ == "__main__":
    unittest.main()

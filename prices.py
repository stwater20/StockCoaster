"""建置時用的股價：算歷年含息報酬、畫分享縮圖。

FinMind 條款不允許公開散布原始資料，所以股價只留在建置機的 .cache/prices/（不進 git、不進 _site），
網站上只放算出來的結果。訪客看的走勢由瀏覽器自己向 FinMind 查（public/data.js）。
"""
import concurrent.futures
import datetime
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

import content
import seo
import us

API = "https://api.finmindtrade.com/api/v4/data"
CACHE = os.path.join(seo.ROOT, ".cache", "prices")
TPE = datetime.timezone(datetime.timedelta(hours=8))
YEARS = 10


def codes():
    """要抓的代號：選單、主題、PK 頁出現過的都算。"""
    out = set(seo.KNOWN) | set(seo.POPULAR) | {c for t in content.THEMES for c in t["codes"]}
    out |= {c for p in content.PAIRS for c in p["codes"]}  # 美股清單已併進 KNOWN
    return sorted(out)


def _json(url, timeout=40):
    req = urllib.request.Request(url, headers={"User-Agent": "StockCoaster-build"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def finmind(dataset, code, start, end):
    q = {"dataset": dataset, "data_id": code, "start_date": start, "end_date": end}
    if os.environ.get("FINMIND_TOKEN"):
        q["token"] = os.environ["FINMIND_TOKEN"]
    for attempt in range(3):
        try:
            return _json(f"{API}?{urllib.parse.urlencode(q)}")["data"]
        except urllib.error.HTTPError as e:
            if e.code == 402 or attempt == 2:  # 402：這小時的額度用完了，重試也沒用
                raise
        except (OSError, ValueError, KeyError):
            if attempt == 2:
                raise
        time.sleep(2 * (attempt + 1))


def daily(code, start, end):
    if us.is_us(code):  # 美股：歷史價已還原分割，另附還原股利的 Adj_Close
        return [{"date": d["date"], "close": d["Close"], "adj": d["Adj_Close"], "Trading_Volume": d["Volume"]}
                for d in finmind("USStockPrice", code, start, end) if d["Close"] > 0 and d["Adj_Close"] > 0]
    return [d for d in finmind("TaiwanStockPrice", code, start, end) if d["close"] > 0]


def events(code, start, end):
    """除權息與減資：[日期, 參考價 / 前一日收盤]。分割由前端的 adjustSplits 處理，不放這裡。"""
    out = {}
    for d in finmind("TaiwanStockDividendResult", code, start, end):
        if d["before_price"] > 0 and d["after_price"] > 0:
            out[d["date"]] = d["after_price"] / d["before_price"]
    if not code.startswith("00"):
        for d in finmind("TaiwanStockCapitalReductionReferencePrice", code, start, end):
            if d["ClosingPriceonTheLastTradingDay"] > 0 and d["PostReductionReferencePrice"] > 0:
                out[d["date"]] = d["PostReductionReferencePrice"] / d["ClosingPriceonTheLastTradingDay"]
    return [[k, round(v, 6)] for k, v in sorted(out.items())]


def event_days(rows):
    """當天的漲跌價差對不上前一天收盤 → 那天有除權息、減資或分割。"""
    return {b["date"] for a, b in zip(rows, rows[1:])
            if abs(b["close"] - b["spread"] - a["close"]) > max(0.011, a["close"] * 0.0008)}


def is_split(rows, day):
    for a, b in zip(rows, rows[1:]):
        if b["date"] == day:
            return not 0.6 <= b["close"] / a["close"] <= 1.7
    return False


def pack(code, name, rows, ev, built=None):
    """壓成小檔：日期存天數差，成交量存千股。"""
    days = [datetime.date.fromisoformat(r["date"]) for r in rows]
    return {"code": code, "name": name, "built": built or int(time.time()), "base": rows[0]["date"], "last": rows[-1]["date"],
            "d": [0] + [(b - a).days for a, b in zip(days, days[1:])],
            "c": [r["close"] for r in rows], "v": [round(r["Trading_Volume"] / 1000) for r in rows], "ev": ev,
            **({"a": [r["adj"] for r in rows]} if "adj" in rows[0] else {})}


def last_update(now=None, abroad=False):
    """最近一次「資料應該已經更新」的時間（台北）：台股平日 18:30，美股週二到週六早上 7 點。前端 data.js 有同一條規則。"""
    now = now or datetime.datetime.now(TPE)
    t = now.replace(hour=7 if abroad else 18, minute=0 if abroad else 30, second=0, microsecond=0)
    while t > now or t.weekday() in ((6, 0) if abroad else (5, 6)):
        t -= datetime.timedelta(days=1)
    return int(t.timestamp())


def _cached(name):
    try:
        with open(os.path.join(CACHE, f"{name}.json"), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def _save(name, snap):
    os.makedirs(CACHE, exist_ok=True)
    with open(os.path.join(CACHE, f"{name}.json"), "w", encoding="utf-8") as f:
        json.dump(snap, f, ensure_ascii=False, separators=(",", ":"))
    return snap


def load(stocks):
    """回傳 {代號或 ride-<slug>: 股價}。快取夠新就不重抓；抓不到就沿用舊的；連舊的都沒有就略過。"""
    today = datetime.datetime.now(TPE).date()
    start = (today - datetime.timedelta(days=YEARS * 366 + 10)).isoformat()
    end = today.isoformat()
    fresh = {abroad: last_update(abroad=abroad) for abroad in (False, True)}
    stat = {"new": 0, "reused": 0, "stale": 0, "missing": []}

    def ride(r):  # 名場面期間固定，抓過一次就不會再變
        key = f"ride-{r['slug']}"
        old = _cached(key)
        if old and r["start"] <= old["base"] and old["last"] <= r["end"]:
            return key, old, "reused"
        try:
            rows = daily(r["code"], r["start"], r["end"])
            return key, _save(key, pack(r["code"], seo.KNOWN[r["code"]], rows, [])), "new"
        except Exception as e:  # noqa: BLE001
            print(f"prices {key}: {e}", file=sys.stderr)
            return key, None, "missing"

    def stock(code):
        old = _cached(code)
        if old and old["built"] >= fresh[us.is_us(code)]:
            return code, old, "reused"
        try:
            rows = daily(code, start, end)
            if len(rows) < 10:
                return code, old, "stale"
            ev = {d: k for d, k in (old or {}).get("ev", [])}
            if not us.is_us(code) and any(d not in ev and not is_split(rows, d) for d in event_days(rows)):
                ev.update((d, k) for d, k in events(code, start, end))
            name = stocks.get(code, {}).get("name") or seo.KNOWN.get(code, code)
            return code, _save(code, pack(code, name, rows, sorted([d, k] for d, k in ev.items() if d > rows[0]["date"]))), "new"
        except Exception as e:  # noqa: BLE001
            print(f"prices {code}: {e}", file=sys.stderr)
            return code, old, "stale"

    snaps = {}
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        for key, snap, how in [*pool.map(ride, content.RIDES), *pool.map(stock, codes())]:
            if not snap:
                stat["missing"].append(key)
                continue
            stat[how] += 1
            snaps[key] = snap
    print(f"prices: {stat}")
    return snaps


# ---------- 給靜態頁用的統計（含股利） ----------
def adjusted(snap):
    """還原權息後的 [(日期, 收盤)]，跟前端 data.js 的 applyEvents + adjustSplits 同一套算法。"""
    day, out = datetime.date.fromisoformat(snap["base"]), []
    for d, c in zip(snap["d"], snap["c"]):
        day += datetime.timedelta(days=d)
        out.append([day.isoformat(), c])
    if us.is_us(snap["code"]):  # 美股資料本身就還原好了；沒有漲跌停，單日腰斬、翻倍都可能是真的，不能當成分割
        return [[d, a] for (d, _), a in zip(out, snap.get("a") or snap["c"])]
    ev, m = dict(snap["ev"]), 1.0
    raw = [c for _, c in out]
    for i in range(len(out) - 1, 0, -1):
        k = ev.get(out[i][0])
        if k:
            m *= k
        else:
            r = raw[i] / raw[i - 1]
            if r < 0.6 or r > 1.7:
                m *= r
        out[i - 1][1] = raw[i - 1] * m
    return out


def price_only(snap):
    """不含股利、只還原分割，跟單檔模式畫面上的走勢一樣。"""
    return adjusted({**snap, "ev": [], "a": None})


def stats(series, years):
    """近 N 年：報酬與最大回檔。上市不到 N 年回傳 None。"""
    last = datetime.date.fromisoformat(series[-1][0])
    try:
        since = last.replace(year=last.year - years)
    except ValueError:  # 2/29
        since = last.replace(year=last.year - years, day=28)
    if series[0][0] > (since + datetime.timedelta(days=7)).isoformat():
        return None
    part = [c for d, c in series if d >= since.isoformat()]
    top, dd = part[0], 0.0
    for c in part:
        top = max(top, c)
        dd = min(dd, c / top - 1)
    return {"ret": part[-1] / part[0] - 1, "mdd": dd}

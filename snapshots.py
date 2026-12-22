"""股價快照：熱門股票每天收盤後由 CI 抓一次，放成靜態檔 data/<代號>.json。

FinMind 免費額度是「每個 IP 每小時 300 次」，手機用戶共用電信 IP 很容易撞到上限。
熱門股直接讀本站快照，就算資料源掛掉也還有昨天的資料可以坐。

    python3 snapshots.py rides    # 重抓經典名場面的固定期間資料（結果進 git，平常不用跑）
    python3 snapshots.py events   # 重抓除權息／減資紀錄（結果進 git，CI 發現新的會自己補）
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

API = "https://api.finmindtrade.com/api/v4/data"
EVENTS = os.path.join(seo.ROOT, "events.json")
RIDE_DIR = os.path.join(seo.PUBLIC, "data")
TPE = datetime.timezone(datetime.timedelta(hours=8))
YEARS = 10


def codes():
    """要做快照的代號：選單、主題、PK 頁出現過的都算。"""
    out = set(seo.KNOWN) | set(seo.POPULAR) | {c for t in content.THEMES for c in t["codes"]}
    out |= {c for p in content.PAIRS for c in p["codes"]}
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


def prices(code, start, end):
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
            "c": [r["close"] for r in rows], "v": [round(r["Trading_Volume"] / 1000) for r in rows], "ev": ev}


def last_update(now=None):
    """最近一次「資料應該已經更新」的時間：平日 18:30（台北）。前端 data.js 有同一條規則。"""
    now = now or datetime.datetime.now(TPE)
    t = now.replace(hour=18, minute=30, second=0, microsecond=0)
    while t > now or t.weekday() >= 5:
        t -= datetime.timedelta(days=1)
    return int(t.timestamp())


def build(out, site, stocks):
    """寫出 data/<代號>.json 與 data/index.json。抓不到的沿用線上舊快照；連舊的都沒有就略過。"""
    folder = os.path.join(out, "data")
    os.makedirs(folder, exist_ok=True)
    today = datetime.datetime.now(TPE).date()
    start = (today - datetime.timedelta(days=YEARS * 366 + 10)).isoformat()
    end = today.isoformat()
    seed = json.load(open(EVENTS, encoding="utf-8")) if os.path.exists(EVENTS) else {}
    fresh = last_update()
    stat = {"new": 0, "reused": 0, "stale": 0, "missing": []}

    def one(code):
        try:
            live = _json(f"{site}data/{code}.json?t={int(time.time())}", 15)
        except Exception as e:  # noqa: BLE001  新加入的股票還沒有舊快照（404）；其他狀況要看得到，否則備援失效也不會發現
            live = None
            print(f"live snapshot {code}: {e}", file=sys.stderr)
        if live and live["built"] >= fresh:
            return code, live, "reused"
        try:
            rows = prices(code, start, end)
            if len(rows) < 10:
                return code, live, "stale"
            ev = {d: k for d, k in seed.get(code, []) + (live or {}).get("ev", [])}
            if any(d not in ev and not is_split(rows, d) for d in event_days(rows)):
                ev.update((d, k) for d, k in events(code, start, end))
            name = stocks.get(code, {}).get("name") or seo.KNOWN.get(code, code)
            return code, pack(code, name, rows, sorted([d, k] for d, k in ev.items() if d > rows[0]["date"])), "new"
        except Exception as e:  # noqa: BLE001
            print(f"snapshot {code}: {e}", file=sys.stderr)
            return code, live, "stale"

    snaps = {}
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        for code, snap, how in pool.map(one, codes()):
            if not snap:
                stat["missing"].append(code)
                continue
            stat[how] += 1
            snaps[code] = snap
            with open(os.path.join(folder, f"{code}.json"), "w", encoding="utf-8") as f:
                json.dump(snap, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(folder, "index.json"), "w", encoding="utf-8") as f:
        json.dump({"built": {c: s["built"] for c, s in snaps.items()}}, f, separators=(",", ":"))
    print(f"snapshots: {stat}")
    return snaps


# ---------- 給靜態頁用的統計（含股利） ----------
def adjusted(snap):
    """還原權息後的 [(日期, 收盤)]，跟前端 data.js 的 applyEvents + adjustSplits 同一套算法。"""
    day, out = datetime.date.fromisoformat(snap["base"]), []
    for d, c in zip(snap["d"], snap["c"]):
        day += datetime.timedelta(days=d)
        out.append([day.isoformat(), c])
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


def make_rides():
    os.makedirs(RIDE_DIR, exist_ok=True)
    for r in content.RIDES:
        rows = prices(r["code"], r["start"], r["end"])
        snap = pack(r["code"], seo.KNOWN[r["code"]], rows, events(r["code"], r["start"], r["end"]))
        path = os.path.join(RIDE_DIR, f"ride-{r['slug']}.json")
        with open(path, "w", encoding="utf-8") as f:
            json.dump(snap, f, ensure_ascii=False, separators=(",", ":"))
        print(r["slug"], len(rows), snap["base"], snap["last"], os.path.getsize(path))


def make_events():
    """已經抓過的保留，額度用完也能分次補齊。"""
    end = datetime.datetime.now(TPE).date()
    start = (end - datetime.timedelta(days=YEARS * 366 + 10)).isoformat()
    out = json.load(open(EVENTS, encoding="utf-8")) if os.path.exists(EVENTS) else {}
    try:
        for c in codes():
            if c not in out:
                out[c] = events(c, start, end.isoformat())
    finally:
        with open(EVENTS, "w", encoding="utf-8") as f:
            f.write("{\n" + ",\n".join(f'"{c}": {json.dumps(v, separators=(",", ":"))}' for c, v in sorted(out.items())) + "\n}\n")
        print(f"events: {len(out)}/{len(codes())} codes")


if __name__ == "__main__":
    {"rides": make_rides, "events": make_events}[sys.argv[1]]()

"""官方開放資料：台股清單與每日收盤（證交所、櫃買中心），美股收盤（美國證管會）。

證交所與櫃買中心的 OpenAPI 採「政府資料開放授權條款-第1版」，可商用、可再散布，要標示來源；
但只提供最新一天，所以由 .github/workflows/market-data.yml 每天存一份到 market-data 分支，慢慢累積成歷史。

用法：python3 official.py <輸出資料夾>
"""
import csv
import io
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor

import us

CODE_RE = re.compile(r"^(\d{4}|00\d{2,4}[A-Z]?)$")  # 一般股票與 ETF；不含權證、ETN、REITs、特別股
TWSE, TPEX = "https://openapi.twse.com.tw/v1/", "https://www.tpex.org.tw/openapi/v1/"
FEEDS = {
    "twse": {"daily": TWSE + "exchangeReport/STOCK_DAY_ALL", "company": TWSE + "opendata/t187ap03_L", "ex": TWSE + "exchangeReport/TWT48U_ALL",
             "fund": TWSE + "opendata/t187ap47_L", "code": "Code", "name": "Name", "close": "ClosingPrice", "change": "Change", "volume": "TradeVolume", "ex_code": "Code",
             "cid": "公司代號", "cname": "公司簡稱", "cind": "產業別", "cen": "英文簡稱", "least": 900},
    "tpex": {"daily": TPEX + "tpex_mainboard_daily_close_quotes", "company": TPEX + "mopsfin_t187ap03_O", "ex": TPEX + "tpex_exright_daily",
             "code": "SecuritiesCompanyCode", "name": "CompanyName", "close": "Close", "change": "Change", "volume": "TradingShares",
             "ex_code": "SecuritiesCompanyCode", "cid": "SecuritiesCompanyCode", "cname": "CompanyAbbreviation", "cind": "SecuritiesIndustryCode", "cen": "Symbol", "least": 700},
}
INDUSTRY = {  # 官方的產業別代碼
    "01": "水泥工業", "02": "食品工業", "03": "塑膠工業", "04": "紡織纖維", "05": "電機機械", "06": "電器電纜", "08": "玻璃陶瓷", "09": "造紙工業",
    "10": "鋼鐵工業", "11": "橡膠工業", "12": "汽車工業", "14": "建材營造", "15": "航運業", "16": "觀光餐旅", "17": "金融保險", "18": "貿易百貨",
    "20": "其他", "21": "化學工業", "22": "生技醫療業", "23": "油電燃氣業", "24": "半導體業", "25": "電腦及週邊設備業", "26": "光電業",
    "27": "通信網路業", "28": "電子零組件業", "29": "電子通路業", "30": "資訊服務業", "31": "其他電子業", "32": "文化創意業", "33": "農業科技業",
    "35": "綠能環保", "36": "數位雲端", "37": "運動休閒", "38": "居家生活", "91": "存託憑證",
}
SEC = "https://www.sec.gov"
SEC_PAGE = SEC + "/data-research/sec-markets-data/fails-deliver-data"
SEC_LEAST = 400  # 2004 年起累積的檔案數；少於這個代表頁面改版了


def get(url, agent="static-site-builder/1.0", tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": agent}), timeout=40) as r:
                return r.read()
        except OSError:
            if i == tries - 1:
                raise
            time.sleep(5 * (i + 1))


def rows(market, kind):
    return json.loads(get(FEEDS[market][kind]).decode("utf-8"))


def roc(s):
    """1151222（民國）→ 20261222"""
    return f"{int(s[:-4]) + 1911}{s[-4:]}"


def number(s):
    """「2,145.00」「-19.00 」→ 去掉逗號的數字字串；「---」或空白 → 空字串。"""
    s = s.strip().replace(",", "")
    return s if re.fullmatch(r"[+-]?\d+(\.\d+)?", s) else ""


def daily(market):
    """（日期, [[代號, 收盤, 漲跌, 成交股數]]）。沒成交的不收；筆數太少或日期不一致就報錯，寧可晚點再抓。"""
    f, data = FEEDS[market], rows(market, "daily")
    dates = {r["Date"] for r in data}
    out = [[r[f["code"]], number(r[f["close"]]), number(r[f["change"]]), number(r[f["volume"]])] for r in data if CODE_RE.match(r[f["code"]])]
    out = sorted(r for r in out if r[1] and float(r[1]) > 0)
    if len(dates) != 1 or len(out) < f["least"]:
        raise ValueError(f"{market} 資料不完整：{len(out)} 檔、日期 {sorted(dates)[:3]}")
    return roc(dates.pop()), out


def stocks():
    """全部上市櫃股票與 ETF：{代號: {name, industry, market, en}}。en 是官方的英文簡稱，不一定有。"""
    with ThreadPoolExecutor(4) as pool:
        jobs = {(m, k): pool.submit(rows, m, k) for m in FEEDS for k in ("company", "daily")}
        fund = pool.submit(rows, "twse", "fund")
        got = {key: job.result() for key, job in jobs.items()}
        try:
            funds = fund.result()
        except (OSError, ValueError):  # 只是少了 ETF 的英文名稱，不影響清單
            funds = []
    out = {}
    tidy = lambda s: re.sub(r"\s+", " ", s).strip()  # noqa: E731  官方資料常夾全形空白
    for market, f in FEEDS.items():
        for r in got[market, "company"]:  # 停牌中的公司不在當日行情裡，所以先用公司基本資料打底
            code = r[f["cid"]].strip()
            if CODE_RE.match(code):
                out[code] = {"name": r[f["cname"]].strip(), "industry": INDUSTRY.get(r[f["cind"]].strip(), "其他"), "market": market, "en": tidy(r.get(f["cen"]) or "")}
        for r in got[market, "daily"]:
            code = r[f["code"]]
            if CODE_RE.match(code):
                old = out.get(code, {"industry": "ETF" if code.startswith("00") else "", "market": market})
                out[code] = {**old, "name": r[f["name"]].strip()}
    for r in funds:
        if r["基金代號"].strip() in out:
            out[r["基金代號"].strip()]["en"] = tidy(r["基金英文名稱"])
    return out


def holidays():
    """證交所公告的休市日：{日期: 名稱}。清單裡也夾著「最後交易日」「開始交易日」，那幾天有開盤，要排除。"""
    out = {}
    for r in json.loads(get(TWSE + "holidaySchedule/holidaySchedule").decode("utf-8")):
        d = roc(r["Date"])
        if not re.search("開始交易|最後交易", r["Name"]) and r["Weekday"] not in "六日":
            out[f"{d[:4]}-{d[4:6]}-{d[6:]}"] = r["Name"].strip().rstrip("。")
    if len(out) < 10:
        raise ValueError(f"休市日只有 {len(out)} 天，不太對")
    return out


def _write(path, header, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(header)
        w.writerows(data)


def save_tw(out, market):
    day, data = daily(market)
    _write(os.path.join(out, market, day[:4], day + ".csv"), ["code", "close", "change", "volume"], data)
    # 除權息：證交所是預告表（日後會補上金額），櫃買是當天的計算結果；同一檔同一天以最新的為準
    path = os.path.join(out, market, "ex.json")
    known = {}
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            known = json.load(f)
    for r in rows(market, "ex"):
        code = r[FEEDS[market]["ex_code"]]
        if CODE_RE.match(code):
            known[f"{roc(r['Date'])} {code}"] = {k: v.strip() for k, v in r.items() if k != "Date" and v.strip().strip("0.")}
    with open(path, "w", encoding="utf-8") as f:
        json.dump(known, f, ensure_ascii=False, indent=0, sort_keys=True)
    return f"{market} {day}：{len(data)} 檔"


def sec_symbols():
    """站上的美股代號 → 證管會檔案裡可能的寫法。"""
    out = {}
    for c in us.STOCKS:
        for s in {c, c.replace("-", "."), c.replace("-", "")}:
            out[s] = c
    return {**out, "FB": "META"}  # Meta 在 2022 年 6 月以前的代號


def sec_rows(blob, symbols):
    """一個 zip → [(代號, 交割日, 前一日收盤價)]。CUSIP 不留。"""
    out = []
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        for line in z.read(z.namelist()[0]).decode("latin-1").splitlines():
            p = line.split("|")
            if len(p) >= 6 and p[2] in symbols and re.fullmatch(r"\d{8}", p[0]) and number(p[-1]):
                out.append((symbols[p[2]], p[0], number(p[-1])))
    return out


def save_us(out, contact, pause=0.5):
    """補齊還沒處理過的檔案。證管會要求自動程式標明身分，contact 由 SEC_CONTACT 提供。"""
    page = get(SEC_PAGE, contact).decode("utf-8")
    links = sorted(set(re.findall(r'href="([^"]+/cns[^"/]*\.zip)"', page)))
    if len(links) < SEC_LEAST:
        raise ValueError(f"證管會檔案列表只有 {len(links)} 個，不太對")
    done_path, done = os.path.join(out, "us", "files.txt"), set()
    if os.path.exists(done_path):
        with open(done_path, encoding="utf-8") as f:
            done = set(f.read().split())
    prices, symbols, new = {}, sec_symbols(), [u for u in links if os.path.basename(u) not in done]
    for u in new:
        for code, day, price in sec_rows(get(urllib.parse.urljoin(SEC, u), contact), symbols):
            prices.setdefault(code, {})[day] = price
        done.add(os.path.basename(u))
        time.sleep(pause)
    for code, got in prices.items():
        path = os.path.join(out, "us", code + ".csv")
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                got = {**dict(list(csv.reader(f))[1:]), **got}
        _write(path, ["settlement_date", "previous_close"], sorted(got.items()))
    if new:
        with open(done_path, "w", encoding="utf-8") as f:
            f.write("\n".join(sorted(done)) + "\n")
    return f"us：新增 {len(new)} 個檔案、{len(prices)} 檔股票"


def main(out):
    jobs = [("twse", lambda: save_tw(out, "twse")), ("tpex", lambda: save_tw(out, "tpex"))]
    contact = os.environ.get("SEC_CONTACT", "").strip()
    if contact:
        jobs.append(("us", lambda: save_us(out, contact)))
    else:
        print("us：沒有設定 SEC_CONTACT，略過")
    failed = 0
    pool = ThreadPoolExecutor(len(jobs))
    for name, job in [(name, pool.submit(job)) for name, job in jobs]:  # 同時抓；其中一個來源掛了，不影響其他的
        try:
            print(job.result())
        except Exception as e:  # noqa: BLE001
            failed += 1
            print(f"{name} 失敗：{type(e).__name__} {e}", file=sys.stderr)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))

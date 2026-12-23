"""四個工具／整理頁，中英文各一份：定期定額試算、漲跌停計算、開盤時間、歷次股災。

互動計算在 public/dca.js、limit.js、hours.js；這裡先把常用結果算好寫進頁面，沒開 JavaScript 或搜尋引擎也讀得到。
"""
import calendar
import datetime
import json

import content
import en
import prices
import us
from content import _faq, _more, _page
from seo import _e


def _today():
    return datetime.datetime.now(prices.TPE).date()


# ---------- 定期定額 ----------
DCA_CODES = ["0050", "006208", "0056", "00878", "2330", "VOO", "QQQ", "NVDA"]


def dca_start(last, years):
    """N 年前的下個月 1 號，剛好買 12×N 次。dca.js 的 startOf 是同一條規則。"""
    y, m = last.year - years, last.month + 1
    return datetime.date(y + (m > 12), m % 12 or 12, 1)


def dca(series, years, amount=1.0):
    """每月第一個交易日買一次，股利再投入。series 是還原權息後的 [(日期, 收盤)]。上市不夠久回傳 None。"""
    last = datetime.date.fromisoformat(series[-1][0])
    start = dca_start(last, years).isoformat()
    if series[0][0] > start:
        return None
    units, buys, month = 0.0, [], ""
    for d, c in series:
        if d >= start and d[:7] != month:
            month = d[:7]
            units += amount / c
            buys.append((last - datetime.date.fromisoformat(d)).days / 365.25)
    paid, value = amount * len(buys), units * series[-1][1]
    first = next(c for d, c in series if d >= start)
    return {"paid": paid, "value": value, "ret": value / paid - 1, "irr": irr(buys, amount, value), "lump": series[-1][1] / first - 1, "n": len(buys)}


def irr(ages, amount, value):
    """年化報酬：讓每一筆投入各自複利到今天，加起來等於現值。二分法求解。"""
    lo, hi = -0.99, 10.0
    for _ in range(80):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if sum(amount * (1 + mid) ** t for t in ages) < value else (lo, mid)
    return (lo + hi) / 2


def _dca_table(stocks, zh):
    name = (lambda c: content._name(c, stocks)) if zh else (lambda c: en.name(c, stocks))
    rows, last = "", ""
    for c in DCA_CODES:
        if c not in content.SNAPS:
            continue
        s = prices.adjusted(content.SNAPS[c])
        got = [dca(s, y) for y in (3, 5, 10)]
        if any(got):
            rows += f'<tr><th><a href="{{p}}{c}/">{_e(name(c))}{"" if name(c) == c else f" <small>{c}</small>"}</a></th>' + "".join(
                f"<td>{content._pct(g and g['ret'])}</td><td>{content._pct(g and g['irr'])}</td>" for g in got) + "</tr>"
            last = max(last, s[-1][0])
    if not rows:
        return "", ""
    head = "".join(f'<th colspan="2">{f"{y} 年" if zh else f"{y} years"}</th>' for y in (3, 5, 10))
    cols = ("<th>總報酬</th><th>年化</th>" if zh else "<th>Total</th><th>Per year</th>") * 3
    return f'<div class="perf"><table><thead><tr><th></th>{head}</tr><tr><th></th>{cols}</tr></thead><tbody>{rows}</tbody></table></div>', last


def render_dca(site, stocks, lang):
    zh, p, a = lang == "zh", "../", "../" if lang == "zh" else "../../"
    T = lambda x, y: x if zh else y  # noqa: E731
    table, last = _dca_table(stocks, zh)
    lead = ""
    if "0050" in content.SNAPS:
        g = dca(prices.adjusted(content.SNAPS["0050"]), 10, 5000)
        if g:
            lead = T(f"<p>先看一個例子：每個月 5,000 元買 0050，連續 10 年，總共投入 {g['paid']:,.0f} 元，到 {last} 變成<b>大約 {g['value'] / 1e4:,.0f} 萬元</b>，年化報酬 {g['irr'] * 100:.1f}%。這是已經發生的過去，不代表接下來 10 年也會這樣。</p>",
                     f"<p>One example: NT$5,000 a month into the Taiwan 50 ETF (0050) for ten years adds up to NT${g['paid']:,.0f} invested. By {last} it was worth <b>about NT${round(g['value'], -3):,.0f}</b>, or {g['irr'] * 100:.1f}% a year. That is what happened in the past. The next ten years may look nothing like it.</p>")
    chips = "".join(f'<button type="button" data-code="{c}"{" class=on" if c == T("0050", "VOO") else ""}>{_e(T(content._name(c, stocks) if not c.startswith("00") and not us.is_us(c) else c, en._short(c, stocks)))}</button>' for c in DCA_CODES)
    years = "".join(f'<button type="button" data-years="{y}"{" class=on" if y == 10 else ""}>{T(f"{y} 年", f"{y} yr")}</button>' for y in (1, 3, 5, 10))
    form = f"""<section class="tool" id="dca">
      <div class="seg" id="dcaCodes">{chips}</div>
      <div class="fields"><label>{T("股票或 ETF 代號", "Ticker")}<input id="dcaCode" value="{T("0050", "VOO")}" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
      <label>{T("每月投入", "Monthly amount")} <span id="dcaCur">{T("（台幣）", "(US$)")}</span><input id="dcaAmount" type="number" inputmode="numeric" min="1" max="100000000" value="{T(5000, 200)}"></label></div>
      <div class="seg" id="dcaYears">{years}</div>
      <button type="button" class="btn" id="dcaGo">{T("開始試算", "Calculate")}</button>
      <p class="msg" id="dcaMsg" role="status"></p>
      <div id="dcaOut" hidden><div class="stats" id="dcaStats"></div><div class="chart" id="dcaChart"></div><details><summary>{T("看每年的數字", "Yearly numbers")}</summary><div class="perf" id="dcaTable"></div></details>
      <p><a class="btn alt" id="dcaRide" href="{p}">{T("🎢 把這段走勢坐一遍", "🎢 Ride this chart")}</a></p></div>
    </section>"""
    faq = [(T("這個試算怎麼算的？", "How is this calculated?"),
            T("每個月第一個交易日用收盤價買進固定金額，可以買零碎股；股利當天全部再買回去。沒有扣手續費、稅和匯差，所以實際拿到的會少一點。台股以台幣計算，美股以美元計算。",
              "It buys a fixed amount at the close on the first trading day of every month, fractional shares allowed, and reinvests all dividends. Fees, taxes and exchange rates are not included, so real results would be a little lower. Taiwan stocks are in Taiwan dollars, US stocks in US dollars.")),
           (T("年化報酬跟總報酬差在哪？", "What is the difference between total and yearly return?"),
            T("總報酬是「現在多了幾成」。但定期定額的錢是一筆一筆放進去的，最後一筆可能才放一個月，直接除以年數會算錯。這裡的年化報酬把每一筆放了多久都算進去，也就是內部報酬率（IRR）。",
              "Total return is how much more you have than you put in. But the money went in one month at a time, and the last payment has had no time to grow. The yearly figure takes the age of every payment into account. It is the internal rate of return, or IRR.")),
           (T("定期定額跟一次投入，哪個比較好？", "Is monthly investing better than a lump sum?"),
            T("看那段時間的走勢。長期往上的市場，早點全部投入通常賺比較多，因為錢在市場裡待得比較久；中途大跌過的話，分批買可以買到便宜的價位。分批的好處主要是心理上比較撐得住，不用猜哪天進場。",
              "It depends on the period. In a market that rises for years, investing everything at the start usually wins because the money is at work longer. If there is a big drop along the way, spreading it out buys some shares cheaply. The main benefit is that you do not have to guess the right day.")),
           (T("定期定額會賠錢嗎？", "Can you lose money this way?"),
            T("會。結果區會顯示「最慘的時候帳面賠多少」，就算最後賺錢的標的，中間也常常有一段是負的。單一個股還可能一路跌下去，分批買並不能避免。",
              "Yes. The results show the worst paper loss along the way, and even the winners usually have one. A single company can also keep falling, and spreading out your purchases does not prevent that."))]
    body = (form + lead + (f"<h2>{T('常見標的試算結果', 'Results for popular choices')}</h2>{table.replace('{p}', p)}<p><small>{T(f'每月第一個交易日買進，股利再投入，未扣手續費和稅，資料到 {last}。— 代表上市還不到那麼久。過去表現不代表未來。', f'Bought on the first trading day of each month, dividends reinvested, before fees and taxes. Data to {last}. A dash means it has not been listed that long. Past performance does not predict the future.')}</small></p>" if table else "")
            + f"<h2>{T('常見問題', 'FAQ')}</h2>" + "".join(f"<h3>{_e(q)}</h3><p>{_e(x)}</p>" for q, x in faq)
            + f"<p><small>{T('本頁是歷史資料試算，不構成投資建議，也不推薦任何標的。', 'This page is a calculation on past data. It is not investment advice and does not recommend anything.')}</small></p>")
    script = f'<script type="module" src="{a}dca.js"></script>'
    if zh:
        return _page(site, "dca/", p, "定期定額試算：0050、00878、台積電、VOO 每月投入，10 年變多少？ – 股市雲霄飛車",
                     "每個月 5,000 元買 0050，10 年後會變多少？輸入代號、金額和年數，用真實歷史股價試算定期定額的總報酬、年化報酬（IRR）和最慘帳面虧損，股利再投入，還能跟一次投入比較。免費免註冊。",
                     "定期定額試算,定期定額計算機,0050 定期定額,00878 定期定額,VOO 定期定額,定期定額報酬率,IRR,一次投入 定期定額,0050 10年",
                     "定期定額試算", "選一檔、填每月金額，用真實的歷史股價算給你看。台股、ETF、美股都可以。", body + _more(p) + script, [("股市雲霄飛車", ""), ("定期定額試算", "dca/")], [_faq(faq)])
    return en.page(site, "dca/", "DCA Calculator With Real Prices: VOO, QQQ, NVDA, TSMC, 0050", "What would $200 a month in VOO have become after 10 years? Dollar-cost averaging on real price history with dividends reinvested: total return, yearly return (IRR), worst paper loss and a lump-sum comparison.",
                   "DCA calculator,dollar cost averaging calculator,VOO DCA,QQQ DCA,lump sum vs DCA,TSMC DCA,IRR", "DCA calculator", "Pick a stock or ETF, set a monthly amount, and see what really would have happened. US and Taiwan tickers both work.", body, "DCA calculator", [_faq(faq)], script=script)


# ---------- 漲停跌停 ----------
NEW_TICK = datetime.date(2027, 7, 5)  # 千元以上股票的跳動單位從 5 元改成 1 元
TICKS = {"stock": [(10, 10), (50, 50), (100, 100), (500, 500), (1000, 1000), (None, 5000)], "etf": [(50, 10), (None, 50)]}  # (低於幾元, 跳動單位)；單位是 0.001 元


def tick(milli, kind="stock", day=None):
    for top, t in TICKS[kind]:
        if top is None or milli < top * 1000:
            return 1000 if t == 5000 and (day or _today()) >= NEW_TICK else t


def limits(ref, pct=10, kind="stock", day=None):
    """參考價（元）→ (漲停, 跌停)。用整數算，避免浮點誤差；取到跳動單位後不能超過 10%。limit.js 是同一套。"""
    cents = round(ref * 100)
    up, down = cents * (100 + pct), cents * (100 - pct)  # 單位 0.0001 元
    tu, td = tick(up / 10, kind, day) * 10, tick(down / 10, kind, day) * 10
    return up // tu * tu / 10000, -(-down // td) * td / 10000


def _money(x):
    return f"{x:,.2f}"


def render_limit(site, stocks, lang):
    zh, p, a, today = lang == "zh", "../", "../" if lang == "zh" else "../../", _today()
    T = lambda x, y: x if zh else y  # noqa: E731
    new = today >= NEW_TICK
    form = f"""<section class="tool" id="limit">
      <div class="fields"><label>{T("昨天收盤價（參考價）", "Previous close (reference price)")}<input id="limRef" type="number" inputmode="decimal" min="1" max="100000" step="0.01" value="100"></label>
      <label>{T("或輸入台股代號帶入", "Or load it from a Taiwan ticker")}<span class="pair"><input id="limCode" placeholder="2330" maxlength="6" autocomplete="off"><button type="button" id="limLoad">{T("帶入", "Load")}</button></span></label></div>
      <div class="seg" id="limKind"><button type="button" data-kind="stock" data-pct="10" class="on">{T("股票", "Stock")}</button><button type="button" data-kind="etf" data-pct="10">{T("國內 ETF", "Domestic ETF")}</button><button type="button" data-kind="etf" data-pct="20">{T("2 倍槓桿 ETF", "2x leveraged ETF")}</button></div>
      <p class="msg" id="limMsg" role="status"></p>
      <div class="stats" id="limStats" aria-live="polite"></div>
      <div class="perf" id="limTable"></div>
    </section>"""
    u = d = 100.0
    rows = ""
    for i in range(1, 11):
        u, d = limits(u, day=today)[0], limits(d, day=today)[1]
        rows += f"<tr><th>{T(f'第 {i} 根', f'Day {i}')}</th><td>{_money(u)}</td><td>{content._pct(u / 100 - 1)}</td><td>{_money(d)}</td><td>{content._pct(d / 100 - 1)}</td></tr>"
    streak = f'<div class="perf"><table><thead><tr><th></th><th>{T("連續漲停", "Limit up")}</th><th>{T("累積", "Total")}</th><th>{T("連續跌停", "Limit down")}</th><th>{T("累積", "Total")}</th></tr></thead><tbody>{rows}</tbody></table></div>'
    back = '<div class="perf"><table><thead><tr><th>' + T("跌了", "Loss") + "</th><th>" + T("要漲多少才回本", "Gain needed to break even") + "</th></tr></thead><tbody>" + "".join(
        f"<tr><th>{x}%</th><td>{100 / (100 - x) * 100 - 100:.1f}%</td></tr>" for x in (5, 10, 20, 30, 40, 50, 60, 70, 80, 90)) + "</tbody></table></div>"
    big = T("1 元" if new else "5 元（2027/7/5 起改成 1 元）", "NT$1" if new else "NT$5 (NT$1 from July 5, 2027)")
    unit = T(lambda t: f"{t} 元", lambda t: f"NT${t}")
    ticks = '<div class="perf"><table><thead><tr><th>' + T("股價", "Price") + "</th><th>" + T("股票", "Stocks") + "</th><th>ETF</th></tr></thead><tbody>" + "".join(f"<tr><th>{r}</th><td>{s}</td><td>{e}</td></tr>" for r, s, e in (
        (T("未滿 10 元", "Under 10"), unit("0.01"), unit("0.01")), (T("10～未滿 50 元", "10 to under 50"), unit("0.05"), unit("0.01")), (T("50～未滿 100 元", "50 to under 100"), unit("0.1"), unit("0.05")),
        (T("100～未滿 500 元", "100 to under 500"), unit("0.5"), unit("0.05")), (T("500～未滿 1000 元", "500 to under 1,000"), unit("1"), unit("0.05")), (T("1000 元以上", "1,000 and above"), big, unit("0.05")))) + "</tbody></table></div>"
    faq = [(T("漲停價為什麼常常不到 10%？", "Why is the limit often slightly less than 10%?"),
            T("因為價格要落在跳動單位上，而且不能超過 10%。證交所的例子：參考價 40.60 元，漲 10% 是 44.66 元，但 10 到 50 元的股票一次跳 0.05 元，所以漲停是 44.65 元，跌停是 36.55 元。",
              "The price has to land on a valid tick and may not go beyond 10%. The exchange's own example: with a reference price of 40.60, ten percent up is 44.66. Stocks between 10 and 50 move in steps of 0.05, so the limit is 44.65 on the way up and 36.55 on the way down.")),
           (T("哪些股票沒有漲跌停？", "Which stocks have no limit?"),
            T("新上市櫃的普通股，掛牌前五個交易日沒有漲跌幅限制。成分有國外股票的 ETF（例如追蹤美股的台股 ETF）也沒有。美股個股沒有漲跌停，只有大盤跌 7%、13%、20% 會觸發熔斷。",
              "Newly listed ordinary shares have no limit for their first five trading days. ETFs that hold foreign stocks have none either. Individual US stocks have no daily limit of this kind; the whole US market pauses when the S&P 500 falls 7%, 13% or 20%.")),
           (T("除權息那天的漲跌停怎麼算？", "What happens on an ex-dividend day?"),
            T("除權息當天的參考價不是昨收，而是昨收扣掉股利之後的價格，漲跌停以這個參考價往上往下各 10%。這時候請直接填參考價，不要填昨收。",
              "The reference price is no longer the previous close. The dividend is taken off first, and the 10% applies to the result. On such a day, enter the reference price instead of the previous close.")),
           (T("台股漲跌幅一直都是 10% 嗎？", "Has the limit always been 10%?"),
            T("不是。2015 年 6 月 1 日起才從 7% 放寬到 10%。看更早以前的走勢時，跌停是跌 7%。", "No. It was 7% until June 1, 2015. On older charts, limit down means a loss of 7%."))]
    body = (form + f"<h2>{T('連續漲停、連續跌停會變多少？', 'What do ten limit days in a row look like?')}</h2><p>{T('以 100 元的股票為例，每一天都照跳動單位取價：', 'Starting at NT$100, rounded to a valid tick every day:')}</p>{streak}"
            f"<h2>{T('跌多少，要漲多少才回本？', 'How much do you need to break even?')}</h2><p>{T('跌掉一半，要漲一倍才回得來。這就是最大回檔很重要的原因。', 'Lose half and you need to double. That is why maximum drawdown matters.')}</p>{back}"
            f"<h2>{T('台股跳動單位', 'Tick sizes in Taiwan')}</h2>{ticks}" + f"<h2>{T('常見問題', 'FAQ')}</h2>" + "".join(f"<h3>{_e(q)}</h3><p>{_e(x)}</p>" for q, x in faq)
            + f'<p><small>{T("規則來源：", "Source: ")}<a href="https://www.twse.com.tw/{T("zh", "en")}/products/system/trading.html" target="_blank" rel="noopener">{T("臺灣證券交易所交易制度", "Taiwan Stock Exchange trading rules")}</a>{T("。實際價格以交易所公布為準。", ". The exchange has the final word on actual prices.")}</small></p>'
            + f'<p>{T("想看漲停跌停長什麼樣子？", "Want to see limit days on a real chart? ")}<a href="{p}ride/2025-tariff-crash/">{T("坐一趟 2025 關稅股災", "Ride the 2025 tariff crash")}</a>{T("、", " or ")}<a href="{p}ride/2021-shipping-boom/">{T("2021 航海王", "the 2021 shipping boom")}</a>{T("。", ".")}</p>')
    script = f'<script type="module" src="{a}limit.js"></script>'
    if zh:
        return _page(site, "limit/", p, "漲停跌停計算機：輸入昨收，漲停價、跌停價、連續漲停一次算 – 股市雲霄飛車",
                     "輸入昨天收盤價或台股代號，馬上算出今天的漲停價和跌停價，照升降單位取價。附連續漲停 10 根的漲幅表、跌多少要漲多少才回本，還有股票與 ETF 的跳動單位。",
                     "漲停計算機,跌停計算,漲停價怎麼算,連續漲停,漲跌幅限制,升降單位,跳動單位,回本計算,台股漲停",
                     "漲停跌停計算機", "輸入昨收，算出今天的漲停價和跌停價，還有連續漲停、跌停會變多少。", body + _more(p) + script, [("股市雲霄飛車", ""), ("漲停跌停計算機", "limit/")], [_faq(faq)])
    return en.page(site, "limit/", "Taiwan Stock Price Limit Calculator: Limit Up, Limit Down and Tick Sizes", "Enter a previous close or a Taiwan ticker to get the 10% limit-up and limit-down prices, rounded to valid ticks. Includes streak tables, break-even math and the tick size table.",
                   "Taiwan limit up,Taiwan limit down,price limit calculator,Taiwan tick size,break-even calculator", "Taiwan price limit calculator", "Most Taiwan stocks can move 10% a day at most. Enter the previous close to see exactly where trading stops.", body, "Price limit calculator", [_faq(faq)], script=script)


# ---------- 開盤時間 ----------
TWSE_CLOSED = {"2026-12-25": "行憲紀念日", "2027-01-01": "中華民國開國紀念日", "2027-02-02": "僅辦理結算交割", "2027-02-03": "僅辦理結算交割", **{f"2027-02-{d:02}": "農曆除夕及春節" for d in (4, 5, 8, 9, 10)},
               "2027-03-01": "和平紀念日", "2027-04-05": "兒童節及民族掃墓節", "2027-04-06": "兒童節及民族掃墓節", "2027-04-30": "勞動節", "2027-06-09": "端午節", "2027-09-15": "中秋節", "2027-09-28": "教師節",
               "2027-10-11": "國慶日", "2027-10-25": "臺灣光復節", "2027-12-24": "行憲紀念日", "2027-12-31": "中華民國開國紀念日"}
TWSE_EN = {"結算": "No trading, settlement only", "開國": "New Year's Day (Founding Day)", "春節": "Lunar New Year", "和平": "Peace Memorial Day", "掃墓": "Children's Day and Tomb Sweeping Day", "勞動": "Labor Day", "端午": "Dragon Boat Festival",
           "中秋": "Mid-Autumn Festival", "教師": "Teachers' Day", "國慶": "National Day", "光復": "Taiwan Retrocession Day", "行憲": "Constitution Day"}
NYSE_CLOSED = {"2026-12-25": ("聖誕節", "Christmas Day"), "2027-01-01": ("元旦", "New Year's Day"), "2027-01-18": ("馬丁路德金恩日", "Martin Luther King Jr. Day"), "2027-02-15": ("總統日", "Washington's Birthday"), "2027-03-26": ("耶穌受難日", "Good Friday"),
               "2027-05-31": ("陣亡將士紀念日", "Memorial Day"), "2027-06-18": ("六月節（補假）", "Juneteenth (observed)"), "2027-07-05": ("國慶日（補假）", "Independence Day (observed)"), "2027-09-06": ("勞動節", "Labor Day"), "2027-11-25": ("感恩節", "Thanksgiving Day"), "2027-12-24": ("聖誕節（補假）", "Christmas Day (observed)"),
               "2028-01-17": ("馬丁路德金恩日", "Martin Luther King Jr. Day"), "2028-02-21": ("總統日", "Washington's Birthday"), "2028-04-14": ("耶穌受難日", "Good Friday"), "2028-05-29": ("陣亡將士紀念日", "Memorial Day"), "2028-06-19": ("六月節", "Juneteenth"),
               "2028-07-04": ("國慶日", "Independence Day"), "2028-09-04": ("勞動節", "Labor Day"), "2028-11-23": ("感恩節", "Thanksgiving Day"), "2028-12-25": ("聖誕節", "Christmas Day")}
NYSE_HALF = ["2026-12-24", "2027-11-26", "2028-07-03", "2028-11-24"]


def dst(year):
    """美國夏令時間：三月第二個星期日到十一月第一個星期日。"""
    sun = lambda m, n: [d for d in calendar.Calendar().itermonthdates(year, m) if d.month == m and d.weekday() == 6][n]  # noqa: E731
    return sun(3, 1), sun(11, 0)


def _day(iso, zh):
    d = datetime.date.fromisoformat(iso)
    return f"{d.month}/{d.day}（{'一二三四五六日'[d.weekday()]}）" if zh else f"{d:%a, %b} {d.day}"


def render_hours(site, stocks, lang):
    zh, p, a, today = lang == "zh", "../", "../" if lang == "zh" else "../../", _today()
    T = lambda x, y: x if zh else y  # noqa: E731
    closed = TWSE_CLOSED  # build.py 會先用證交所的開放資料更新
    tw = {d: n if zh else next((e for k, e in TWSE_EN.items() if k in n), "Market holiday") for d, n in closed.items()}
    ny = {d: n[0 if zh else 1] for d, n in NYSE_CLOSED.items()}
    data = json.dumps({"tw": sorted(closed), "us": sorted(NYSE_CLOSED), "half": NYSE_HALF})

    def holidays(days, year, half=()):
        rows = sorted([(d, n) for d, n in days.items() if d[:4] == str(year)] + [(d, T("提早收盤（台灣時間隔天凌晨 2 點）", "Early close at 1:00 p.m. ET")) for d in half if d[:4] == str(year)])
        return '<div class="perf"><table><tbody>' + "".join(f"<tr><th>{_day(d, zh)}</th><td>{_e(n)}</td></tr>" for d, n in rows) + "</tbody></table></div>"
    years = sorted({int(d[:4]) for d in closed} & set(range(today.year, today.year + 2)))
    lists = ""
    for y in years:
        part = T("（年底）", " (rest of the year)") if y == 2026 else ""
        lists += (f"<h2>{T(f'{y} 年台股休市日{part}', f'Taiwan market holidays {y}{part}')}</h2>{holidays(tw, y)}"
                  + (f"<p>{T('農曆年前最後交易日是 2/1（一），2/11（四）開紅盤。', 'The last trading day before Lunar New Year is Monday, February 1. Trading resumes on Thursday, February 11.')}</p>" if y == 2027 else "")
                  + f"<h2>{T(f'{y} 年美股休市日{part}', f'US market holidays {y}{part}')}</h2>{holidays(ny, y, NYSE_HALF)}")
    s = [dst(y) for y in (today.year, today.year + 1)]
    span = [f"{b.year}/{b.month}/{b.day} ～ {e.year}/{e.month}/{e.day}" if zh else f"{b:%b} {b.day} to {e:%b} {e.day}, {e.year}" for b, e in s if e >= today]
    live = f"""<section class="tool" id="hours"><div class="stats two"><div class="stat" id="hTw"><span>🇹🇼 {T("台股", "Taiwan (TWSE)")}</span><b>—</b><small></small></div><div class="stat" id="hUs"><span>🇺🇸 {T("美股", "US (NYSE, Nasdaq)")}</span><b>—</b><small></small></div></div>
      <script type="application/json" id="hoursData">{data}</script></section>"""
    th = T(("", "台股", "美股（夏令）", "美股（冬令）"), ("Taipei time (UTC+8)", "Taiwan", "US in summer time", "US in winter time"))
    rows = [(T("盤前", "Pre-market"), T("8:30 開始收單", "Orders from 8:30"), "16:00–21:30", "17:00–22:30"), (T("正常交易", "Regular session"), "9:00–13:30", T("21:30–隔天 4:00", "21:30–4:00 next day"), T("22:30–隔天 5:00", "22:30–5:00 next day")),
            (T("盤後", "After hours"), T("14:00–14:30 定價交易", "14:00–14:30, fixed price"), T("隔天 4:00–8:00", "4:00–8:00 next day"), T("隔天 5:00–9:00", "5:00–9:00 next day")),
            (T("零股", "Odd lots"), T("盤中 9:00–13:30，盤後 13:40–14:30", "9:00–13:30, then 13:40–14:30"), "—", "—")]
    table = '<div class="perf"><table><thead><tr>' + "".join(f"<th>{x}</th>" for x in th) + "</tr></thead><tbody>" + "".join(f"<tr><th>{r[0]}</th>" + "".join(f"<td>{x}</td>" for x in r[1:]) + "</tr>" for r in rows) + "</tbody></table></div>"
    faq = [(T("美股台灣時間幾點開盤？", "What time does the Taiwan stock market open?"),
            T("夏令時間是晚上 9:30 開盤、隔天清晨 4:00 收盤；冬令時間晚一小時，晚上 10:30 開盤、隔天清晨 5:00 收盤。", "Regular trading runs from 9:00 a.m. to 1:30 p.m. Taipei time (UTC+8), Monday to Friday, with no lunch break. In New York that is 8:00 p.m. to 12:30 a.m. in winter and 9:00 p.m. to 1:30 a.m. in summer.")),
           (T("美股夏令、冬令時間什麼時候換？", "When does US daylight saving time change?"),
            T(f"三月第二個星期日換成夏令，十一月第一個星期日換回冬令。最近的夏令期間：{'、'.join(span)}。", f"It starts on the second Sunday of March and ends on the first Sunday of November. Next: {'; '.join(span)}. Taiwan does not change its clocks.")),
           (T("台股有午休嗎？", "Is there a closing auction?"), T("沒有。台股從 9:00 一路交易到 13:30，最後 5 分鐘（13:25–13:30）是收盤集合競價，這段時間只收單不成交，13:30 一次撮合。", "Yes. From 1:25 to 1:30 p.m. the Taiwan Stock Exchange only collects orders, then matches them all at once at 1:30 p.m.")),
           (T("颱風假股市會開嗎？", "What happens when a typhoon hits?"), T("臺北市政府宣布停止上班時，台股當天通常會休市，這種臨時休市不會出現在這頁的清單裡，請看證交所公告。", "When Taipei City closes offices for a typhoon, the market normally closes too. Those days are not in the list on this page, so check the exchange's announcements."))]
    if not zh:
        faq.insert(1, ("When does the US market open in Taiwan time?", "At 9:30 p.m. in summer and 10:30 p.m. in winter, and it closes at 4:00 a.m. or 5:00 a.m. the next morning."))
    src = T('資料來源：<a href="https://www.twse.com.tw/zh/products/system/trading.html" target="_blank" rel="noopener">臺灣證券交易所</a>、<a href="https://www.nyse.com/trade/hours-calendars" target="_blank" rel="noopener">紐約證券交易所</a>。盤前盤後時段各券商不一樣，臨時休市以交易所公告為準。',
            'Sources: <a href="https://www.twse.com.tw/en/products/system/trading.html" target="_blank" rel="noopener">Taiwan Stock Exchange</a> and <a href="https://www.nyse.com/trade/hours-calendars" target="_blank" rel="noopener">New York Stock Exchange</a>. Extended hours depend on your broker. The exchanges have the final word on unscheduled closures.')
    body = (live + f"<h2>{T('交易時間一覽（台灣時間）', 'Trading hours at a glance')}</h2>{table}{lists}<h2>{T('常見問題', 'FAQ')}</h2>" + "".join(f"<h3>{_e(q)}</h3><p>{_e(x)}</p>" for q, x in faq) + f"<p><small>{src}</small></p>"
            + f'<p>{T("等開盤的時候", "Waiting for the bell? ")}<a href="{p}daily/">{T("猜一題每日神秘股", "Guess today’s mystery stock")}</a>{T("，或", " or ")}<a href="{p}us/">{T("挑一檔美股坐一趟", "ride a US stock")}</a>{T("。", ".")}</p>')
    script = f'<script type="module" src="{a}hours.js"></script>'
    y = max(years or [today.year])
    if zh:
        return _page(site, "hours/", p, f"美股開盤時間（台灣時間）{y}：夏令、冬令、休市日，台股一起看 – 股市雲霄飛車",
                     f"美股台灣時間幾點開盤？夏令 21:30、冬令 22:30。這頁直接告訴你台股和美股現在有沒有開盤、還要等多久，附 {y} 年台股休市日、美股休市日和夏令時間切換日期。",
                     f"美股開盤時間,美股開盤時間 台灣,美股夏令時間,美股冬令時間,{y} 台股休市日,{y} 美股休市,台股開盤時間,盤後交易時間,零股交易時間",
                     "美股、台股開盤時間", "現在有沒有開盤？還要等多久？全部換算成台灣時間。", body + _more(p) + script, [("股市雲霄飛車", ""), ("開盤時間", "hours/")], [_faq(faq)])
    return en.page(site, "hours/", f"Taiwan Stock Market Hours and Holidays {y} (and US Hours)", f"Is the Taiwan stock market open right now? Live status, trading hours in Taipei time and yours, the full {y} TWSE holiday calendar, and US market hours and holidays.",
                   f"Taiwan stock market hours,TWSE trading hours,TWSE holidays {y},is Taiwan stock market open,Taiwan market holiday calendar", "Taiwan and US market hours", "Is it open right now? How long until the bell? Live status for both markets.", body, "Market hours", [_faq(faq)], script=script)


# ---------- 歷次股災 ----------
CRASHES = {"market": ["dotcom-bubble", "us-2008-lehman", "2008-financial-crisis", "us-2020-circuit-breaker", "2020-covid-crash", "2022-rate-hike-bear", "2025-tariff-crash", "2026-record-swings"], "single": ["2021-shipping-boom", "gamestop-short-squeeze", "tesla-to-the-moon", "meta-comeback"]}


def drawdown(series):
    """最大回檔：高點日、低點日、幅度、之後第一次漲回高點的日子（期間內沒漲回就是 None）。"""
    top, worst = series[0], (series[0], series[0], 0.0)
    for d, c in series:
        if c > top[1]:
            top = (d, c)
        if c / top[1] - 1 < worst[2]:
            worst = (top, (d, c), c / top[1] - 1)
    a, b, dd = worst
    return a[0], b[0], dd, next((d for d, c in series if d > b[0] and c >= a[1]), None)


def render_crashes(site, stocks, lang):
    zh, p = lang == "zh", "../"
    T = lambda x, y: x if zh else y  # noqa: E731
    rides = {r["slug"]: r for r in (content.RIDES if zh else en.RIDES)}
    days = lambda x, y: (datetime.date.fromisoformat(y) - datetime.date.fromisoformat(x)).days  # noqa: E731

    def table(slugs):
        rows = ""
        for g in slugs:
            r, snap = rides[g], content.SNAPS.get(f"ride-{g}")
            if not snap:
                continue
            a, b, dd, back = drawdown(prices.price_only(snap))
            who = content._name(r["code"], stocks) if zh else en.name(r["code"], stocks)
            rows += (f'<tr><th><a href="{p}ride/{g}/">{r["emoji"]} {_e(r["short"])}</a><br><small>{_e(who)}{"" if who == r["code"] else " " + r["code"]}</small></th>'
                     f'<td><span class="bar" style="--w:{-dd * 100:.0f}%">{content._pct(dd)}</span></td><td>{a}<br>→ {b}</td><td>{T(f"{days(a, b)} 天", f"{days(a, b)} days")}</td>'
                     f"<td>{T(f'{days(b, back)} 天', f'{days(b, back)} days') if back else T('這段期間內沒漲回', 'Not in this period')}</td></tr>")
        head = T(("事件", "最大跌幅", "高點 → 低點", "跌了多久", "多久漲回"), ("Event", "Drop", "Peak → low", "Fall took", "Recovery took"))
        return '<div class="perf"><table class="wide"><thead><tr>' + "".join(f"<th>{h}</th>" for h in head) + f"</tr></thead><tbody>{rows}</tbody></table></div>" if rows else ""
    market, single = table(CRASHES["market"]), table(CRASHES["single"])
    cards = "".join(f'<a class="card" href="{p}ride/{g}/"><b>{rides[g]["emoji"]} {_e(rides[g]["short"])}</b><span>{_e(rides[g]["lede"])}</span><span class="go">{T("重溫", "Ride")} →</span></a>' for g in CRASHES["market"])
    faq = [(T("台股史上單日跌最多點是哪一天？", "What was Taiwan's biggest one-day point drop?"),
            T("加權指數 2026 年 7 月 17 日跌了 2,954 點，是目前最大的跌點，不過換算成幅度是 6.47%。2025 年 4 月 7 日跌 2,066 點，幅度 9.7%，其實跌得更重。指數越高，同樣的點數代表的幅度越小，所以看百分比比較準。",
              "On July 17, 2026 the TAIEX lost 2,954 points, the most ever. As a percentage that was 6.47%. The 2,066 points lost on April 7, 2025 were a 9.7% drop, which hurt more. The higher the index, the less each point means, so look at percentages.")),
           (T("台股史上單日漲最多點是哪一天？", "And the biggest one-day gain?"),
            T("2026 年 11 月 24 日，加權指數漲了 3,310 點，幅度 8.99%。最大的漲點常常出現在大跌之後沒幾天，所以很難只躲掉下跌、又不錯過反彈。",
              "On November 24, 2026 the index rose 3,310 points, or 8.99%. The biggest gains often come within days of the biggest drops, which is why it is so hard to dodge one without missing the other.")),
           (T("股災多久會發生一次？", "How often do crashes happen?"),
            T("沒有固定週期。光是這頁列的，2020 年之後就有 2020、2022、2025、2026 四次明顯的下跌，原因分別是疫情、升息、關稅和 AI 股修正，每次都不一樣。", "There is no schedule. This page alone has four since 2020: the pandemic, rate hikes, tariffs and an AI sell-off. The cause was different every time.")),
           (T("股災來了該賣還是該買？", "Should you sell or buy in a crash?"),
            T("這要看你的資金什麼時候要用、能承受多大的波動，沒有一個答案適合所有人，本站也不提供投資建議。這頁能告訴你的是：過去跌了多深、多久，還有等了多久才漲回來。", "That depends on when you need the money and how much you can stand to lose. There is no answer that fits everyone, and this site does not give investment advice. What this page can show is how deep and how long past drops were, and how long the recovery took."))]
    note = T("依收盤價計算，只還原股票分割、不含股利。天數是日曆天。2022 年用台積電，其餘大盤事件用追蹤大盤的 ETF（0050、SPY、QQQ）代表。", "Based on closing prices, adjusted for splits, without dividends. Days are calendar days. TSMC stands in for 2022; the other market events use index ETFs (0050, SPY, QQQ).")
    body = ((f"<h2>{T('大盤股災比一比', 'Market crashes compared')}</h2>{market}" if market else "") + (f"<h2>{T('個股可以跌得更兇', 'Single stocks can fall harder')}</h2>{single}<p><small>{note}</small></p>" if single else "")
            + f"<h2>{T('坐一趟就懂', 'Feel it for yourself')}</h2><div class=\"grid\">{cards}</div>"
            + f"<h2>{T('常見問題', 'FAQ')}</h2>" + "".join(f"<h3>{_e(q)}</h3><p>{_e(x)}</p>" for q, x in faq)
            + f'<p>{T("跌多少要漲多少才回本？看", "How much do you need to gain to break even? See the ")}<a href="{p}limit/">{T("回本對照表", "break-even table")}</a>{T("。", ".")}</p>')
    if zh:
        return _page(site, "crashes/", p, "台股、美股歷次股災整理：跌多少、跌多久、多久漲回來？ – 股市雲霄飛車",
                     "網路泡沫、2008 金融海嘯、2020 疫情、2022 升息、2025 關稅、2026 年七月和十一月的大震盪，一張表看完每次股災的最大跌幅、跌了幾天、多久漲回來，還能坐成雲霄飛車重溫。",
                     "股災,歷次股災,台股股災,美股股災,台股最大跌點,台股單日最大跌幅,2008金融海嘯,2020股災,2025關稅股災,股災多久漲回來",
                     "歷次股災：跌多少、跌多久、多久漲回來", "台股和美股最痛的幾次下跌，放在一起比。數字都用真實收盤價算出來的。", body + _more(p), [("股市雲霄飛車", ""), ("歷次股災", "crashes/")], [_faq(faq)])
    return en.page(site, "crashes/", "Stock Market Crashes Compared: How Deep, How Long, How Fast the Recovery", "The dot-com bubble, 2008, Covid, the 2022 rate hikes, the 2025 tariff crash and Taiwan's record swings of 2026. Peak-to-trough losses, how long each fall took and how long the recovery took.",
                   "stock market crashes,crash recovery time,2008 crash drawdown,Covid crash recovery,dot-com bubble drawdown,Taiwan stock market crash", "Stock market crashes, side by side", "How deep, how long, and how long until it came back. All figures are calculated from real closing prices.", body, "Market crashes", [_faq(faq)])


def pages(site, stocks, lang):
    return {"dca/": render_dca(site, stocks, lang), "limit/": render_limit(site, stocks, lang), "hours/": render_hours(site, stocks, lang), "crashes/": render_crashes(site, stocks, lang)}

# 官方收盤資料（每日累積）

這個分支由 `.github/workflows/market-data.yml` 自動更新，程式在 `main` 分支的 `official.py`。

| 路徑 | 內容 |
|---|---|
| `twse/年/日期.csv` | 上市股票與 ETF：代號、收盤、漲跌、成交股數 |
| `tpex/年/日期.csv` | 上櫃股票與 ETF：同上 |
| `twse/ex.json`、`tpex/ex.json` | 除權息（上市為預告表，上櫃為計算結果），數值為 0 的欄位省略 |
| `us/代號.csv` | 美股：交割日、前一日收盤價（未還原分割） |

只篩選與換格式，沒有改動數值。可能有缺漏或錯誤，不構成投資建議。

## 資料來源與授權

- 金融監督管理委員會證券期貨局（臺灣證券交易所）2026「個股日成交資訊」「上市股票除權除息預告表」
- 金融監督管理委員會證券期貨局（證券櫃檯買賣中心）2026「上櫃股票行情」「上櫃股票除權除息計算結果表」

  此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。
  政府資料開放授權條款：https://data.gov.tw/license
- U.S. Securities and Exchange Commission, [Fails-to-Deliver Data](https://www.sec.gov/data-research/sec-markets-data/fails-deliver-data)

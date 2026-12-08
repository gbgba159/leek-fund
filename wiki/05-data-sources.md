# 05 · 外部数据源与 API 清单

> 插件所有行情与资讯均来自公开网络接口，接口地址与调用点如下（行号为源码实际位置）。接口变更请对照 [document.md](../document.md) / [development.md](../development.md) 的调研笔记与 [demo/](../demo) 调试脚本。

## 1. 基金

| 用途 | 接口 | 调用位置 |
| --- | --- | --- |
| 基金实时估值（主数据源） | `https://fundgz.1234567.com.cn/js/{code}.js?rt=...`（JSONP `jsonpgz(...)`，字段 `fundcode/name/gsz/gszzl/dwjz/jzrq/gztime`） | [fundService.ts L194](../src/explorer/fundService.ts#L194) |
| 基金排行榜 | `http://vip.stock.finance.sina.com.cn/fund_center/data/jsonp.php/.../NetValueReturn_Service.NetValueReturnOpen?...`（JSONP） | [fundService.ts L16](../src/explorer/fundService.ts#L16)（[getRankFund L209](../src/explorer/fundService.ts#L209)） |
| 基金历史净值 | `http://fund.eastmoney.com/f10/F10DataApi.aspx?type=lsjz&code=...`（HTML 表格） | [fundHistory.ts L8](../src/webview/fundHistory.ts#L8) |
| 基金持仓/基本资料 | `http://fundf10.eastmoney.com/FundArchivesDatas.aspx?type=jjcc&...` + `http://j5.dfcfw.com/js/f10/...` | [fundPosition.ts L8](../src/webview/fundPosition.ts#L8)、[fundTrend.ts L87](../src/webview/fundTrend.ts#L87) |
| 基金走势图 | `http://fund.eastmoney.com/pingzhongdata/{code}.js`、图片 `http://j4.dfcfw.com/charts/pic6/{code}.png`、`https://image.sinajs.cn/newchart/v5/fund/nav/ss/{code}.gif` | [fundTrend.ts L85-102](../src/webview/fundTrend.ts#L85-L102)、[allFundTrend.ts L138-160](../src/webview/allFundTrend.ts#L138-L160) |
| 基金代码搜索（静态数据） | `http://fund.eastmoney.com/js/fundcode_search.js`（已内置于 [data/fundcodeSearch.ts](../src/data/fundcodeSearch.ts)） | [registerCommand.ts L122](../src/registerCommand.ts#L122) |

## 2. 股票 / 期货 / 指数

| 用途 | 接口 | 调用位置 |
| --- | --- | --- |
| A股/期货/美股行情（主数据源） | `https://hq.sinajs.cn/list=...`（需 `Referer: http://finance.sina.com.cn/`，GB18030 解码；代码中 `.` ↔ `$` 互转） | [stockService.ts L103-119](../src/explorer/stockService.ts#L103-L119) |
| 港股行情 | `https://qt.gtimg.cn/q=r_hkXXXXX&fmt=json`（GBK 解码） | [tencentStock.ts L6](../src/shared/tencentStock.ts#L6)（[getTencentHKStockData L29](../src/shared/tencentStock.ts#L29)） |
| 股票搜索建议 | `https://proxy.finance.qq.com/ifzqgtimg/appstock/smartbox/search/get?q=` | [tencentStock.ts L5](../src/shared/tencentStock.ts#L5)（[searchStockList L7](../src/shared/tencentStock.ts#L7)） |
| 雪球凭证 | `http://xueqiu.com/`（抓 set-cookie） | [xueqiu-helper.ts L21](../src/shared/xueqiu-helper.ts#L21) |
| 雪球行情（备用） | `https://stock.xueqiu.com/v5/stock/batch/quote.json`（见 [development.md](../development.md)） | 未在主流程使用 |
| 个股 AI 分析日线（A股） | `http://q.stock.sohu.com/hisHq?code=cn_XXXXXX&...`（前复权历史） | [aiStockHistoryData.ts L71](../src/shared/aiStockHistoryData.ts#L71) |
| 个股 AI 分析日线（港股） | `https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param={sym},day,..,qfq` | [aiStockHistoryData.ts L85](../src/shared/aiStockHistoryData.ts#L85) |
| 股票走势网页/图片 | `https://finance.sina.com.cn/futures/quotes/...`、TradingView `https://s3.tradingview.com/tv.js` | [stockTrend.ts L47](../src/webview/stockTrend.ts#L47)、[binanceTrend.ts L35](../src/webview/binanceTrend.ts#L35) |

## 3. 板块资金流（东财）

| 用途 | 接口 | 调用位置 |
| --- | --- | --- |
| 板块/概念/行业资金流 | `https://data.eastmoney.com/dataapi/bkzj/getbkzj?key=f174&code=m%3A90%2Bt%3A{1|2|3}`（f174 主力净流入，换算亿元） | [eastmoney.ts L68](../src/service/eastmoney.ts#L68)、[L133](../src/service/eastmoney.ts#L133)、[L234](../src/service/eastmoney.ts#L234) |
| 本地聚合服务 | `http://localhost:18100/api/stock/data`（插件内起 HTTP 服务） | [eastmoney.ts L314-349](../src/service/eastmoney.ts#L314-L349) |
| 行情中继 | `https://quote.eastmoney.com`（反代至 `localhost:16100+`） | [proxyService.ts L16-18](../src/webview/proxyService/proxyService.ts#L16-L18) |

## 4. Binance（虚拟币）

| 用途 | 接口 | 调用位置 |
| --- | --- | --- |
| 交易对列表 | `https://data-api.binance.vision/api/v3/exchangeInfo` | [binanceService.ts L18](../src/explorer/binanceService.ts#L18) |
| 24h 行情 | `https://data-api.binance.vision/api/v3/ticker/24hr?symbols=[...]`（20 个/批） | [binanceService.ts L19](../src/explorer/binanceService.ts#L19)（[getData L58](../src/explorer/binanceService.ts#L58)） |

## 5. 外汇

| 用途 | 接口 | 调用位置 |
| --- | --- | --- |
| 中国银行外汇牌价 | `https://www.boc.cn/sourcedb/whpj/index.html`（HTML，cheerio 解析） | [forexService.ts L126](../src/explorer/forexService.ts#L126) |

## 6. 快讯

| 用途 | 接口 | 调用位置 |
| --- | --- | --- |
| 金十快讯（WebSocket 流） | `wss://wss-flash-2.jin10.com/`（二进制消息） | [Jin10FlushService.ts L24-39](../src/output/flash-news/impl/Jin10FlushService.ts#L24-L39) |
| 选股宝快讯（OUTPUT 轮询） | 选股宝快讯 API（`NEWS_FLASH_URL`，subjectIds + `next_cursor` 翻页） | [XuanGuBaoFLushServices.ts L17-39](../src/output/flash-news/impl/XuanGuBaoFLushServices.ts#L17-L39) |
| 选股宝快讯（韭菜中心） | `https://baoer-api.xuangubao.com.cn/api/v6/message/newsflash`（最新 20 条 + 当日 100 条） | [flash-news-service.ts L8](../src/webview/leek-center/flash-news-service.ts#L8) |
| 韭研公社文章搜索（AI 分析上下文） | `https://app.jiuyangongshe.com/jystock-app/api/v2/article/search` | [jiuyangongshe-news.ts L45](../src/webview/jiuyangongshe-news.ts#L45) |

## 7. 雪球动态（News 视图）

| 用途 | 接口 | 调用位置 |
| --- | --- | --- |
| 关注用户信息 | `https://xueqiu.com/statuses/original/show.json?user_id=...` | [newsService.ts L32](../src/explorer/newsService.ts#L32) |
| 用户时间线 | `https://xueqiu.com/v4/statuses/user_timeline.json?page=1&user_id=...` | [newsService.ts L65](../src/explorer/newsService.ts#L65) |

> 均需携带 `defaultXueQiuHeaders` + 自动获取的 cookie（[xueqiu-helper.ts](../src/shared/xueqiu-helper.ts)）；防爬失败时可手动配置 `leek-fund.xueqiuCookie`（`leek-fund.setXueqiuCookie` 命令，[registerCommand.ts L432](../src/registerCommand.ts#L432)）。

## 8. 其它

| 用途 | 接口 | 调用位置 |
| --- | --- | --- |
| 中国节假日（休市判断） | `https://timor.tech/api/holiday/info/{date|year}` | [holidayHelper.ts L13](../src/shared/holidayHelper.ts#L13)、[L60](../src/shared/holidayHelper.ts#L60) |
| 版本更新检查（已停用） | `https://api.github.com/repos/giscafer/leek-fund/tags` | [update.ts L11](../src/shared/update.ts#L11) |
| 遥测上报 | Amplitude（`amplitude` SDK，默认关闭） | [telemetry.ts L31](../src/shared/telemetry.ts#L31) |
| AI 大模型 | 任意 OpenAI 兼容 API（`leek-fund.aiConfig` 的 apiKey/baseUrl/model，推荐心流 iflow.cn 免费额度） | [ai-service.ts L95-111](../src/webview/leek-center/ai-service.ts#L95-L111) |
| 股票详情（韭菜中心前端） | 东方财富 F10、同花顺热度/研报/诊股等（在子应用内解析） | [fund-info-panel/services.ts](../template-packages/leek-center/src/components/fund-info-panel/services.ts)、[stock-info-panel/services.ts](../template-packages/leek-center/src/components/stock-info-panel/services.ts) |

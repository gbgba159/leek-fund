# 03 · 主要模块职责

## 1. 插件主进程（src/）

### 1.1 入口与全局

| 文件 | 职责 |
| --- | --- |
| [extension.ts](../src/extension.ts) | `activate`/`deactivate`：初始化 globalState/遥测/节假日 → 创建 Service、Provider、TreeView、StatusBar → 定时轮询 → 配置监听 → 命令注册 → 启动两个本地 HTTP 服务。详见 [02-architecture.md](02-architecture.md#2-插件激活流程activate) |
| [globalState.ts](../src/globalState.ts) | 全局内存状态单例（default export 对象）：`context`、`telemetry`、`deviceId`、`iconType`、`fundAmount`/`fundAmountCacheDate`、`stocksRemind`、`showEarnings`、`remindSwitch`、`kLineChartSwitch`、`labelFormat`、`fundGroups`/`fundLists`、`stockPrice`、A/US/HK/期货计数、`isHolidayChina`、`forexList`、`xuanGuBaoNews` 等。所有模块共享读写 |
| [registerCommand.ts](../src/registerCommand.ts) | 两大部分：`registerViewEvent`（L58-997）注册基金/股票/新闻/Binance/外汇/设置/快讯/AI/导入导出等命令；`registerCommandPaletteEvent`（L999-1020）注册状态栏可见性切换命令。还包含 `getDefaultSettingsPath`（设置导入导出默认路径） |

### 1.2 shared/ —— 共享基础层

| 文件 | 职责 |
| --- | --- |
| [leekConfig.ts](../src/shared/leekConfig.ts) | `BaseConfig`（L11-61）：`getConfig/setConfig/updateConfig/removeConfig`，统一读写 VSCode 全局配置（优先 globalValue）。`LeekFundConfig`（L63 起）：基金/股票/币安/状态栏配置的业务级 CRUD，如 `addFundCfg`、`removeFundGroupCfg`、`setStockTopCfg`、`addStockToBarCfg`、`updateStockCfg` 等，操作后回调刷新 Provider |
| [leekTreeItem.ts](../src/shared/leekTreeItem.ts) | `LeekTreeItem extends TreeItem`（L8-257）：树视图节点模型。根据 `FundInfo` 生成展示文本（走 `labelFormat` 模板）、涨跌图标（arrow/food 系列，按涨跌幅 ≥2 换图标）、持仓高亮（`（持仓）` description）、tooltip 行情详情，并把点击行为绑定为 `stockItemClick/fundItemClick/binanceItemClick` 命令 |
| [typed.ts](../src/shared/typed.ts) | 类型与枚举中心：`SortType`（L4，含持仓金额排序）、`IconType`（L12）、`TreeItemType`（L23：FUND/STOCK/BINANCE/FOREX）、`FundInfo`（L45，行情数据统一承载结构）、`StockCategory`（L100：A/US/HK/Future/OverseaFuture/NODATA）、`HeldData`、`ForexData`、`ProfitStatusBarInfo`、AI 分析区间枚举（L136-157） |
| [constant.ts](../src/shared/constant.ts) | `DEFAULT_LABEL_FORMAT`（状态栏/侧栏各视图标签模板）、`TIPS_LOSE/TIPS_WIN`（盈亏提示语） |
| [utils.ts](../src/shared/utils.ts) | 工具集（30+ 导出）：`events`（L508 事件总线）、`isStockTime`（L289 交易时段判断）、`allStockTimes/allMarkets/allHolidays`（市场时段/休市日表）、`sortData`（L150 按 SortType 排序）、`caculateEarnings`（L182 盈亏计算）、`toFixed`（L92 精度修复）、`formatLabelString`（L510 模板变量替换）、`formatTreeText`、`randHeader`（随机 UA）、`getTemplateFileContent`（L478 读 template HTML 并注入 webview 资源 URI）、`formatHTMLWebviewResourcesUrl`、`colorOptionList/randomColor`、`multi1000` |
| [tencentStock.ts](../src/shared/tencentStock.ts) | 腾讯数据源封装：`searchStockList`（L7，smartbox 搜索建议）、`getTencentHKStockData`（L29，`qt.gtimg.cn` 港股行情，GBK 解码，`r_` 前缀） |
| [xueqiu-helper.ts](../src/shared/xueqiu-helper.ts) | 雪球防爬封装：`defaultXueQiuHeaders`、`getXueQiuToken()`（访问 xueqiu.com 抓取 set-cookie 作为凭证） |
| [holidayHelper.ts](../src/shared/holidayHelper.ts) | `HolidayHelper`：按年/按日查询 timor.tech 节假日 API，`isHolidayInChina` 判断当天是否休市 |
| [remindNotification.ts](../src/shared/remindNotification.ts) | `executeStocksRemind`（L8）：新旧行情对比触发价格/涨跌幅提醒（用 `multi1000` 精确比较），`showRemindNotice`（L91）3 分钟去重 + Warning 通知，支持“删除该股提醒/关闭所有提醒” |
| [telemetry.ts](../src/shared/telemetry.ts) | `Telemetry`：Amplitude 埋点（userId=machineId），仅在 VSCode `telemetry.enableTelemetry` 开启时生效 |
| [WVMessageUtils.ts](../src/shared/WVMessageUtils.ts) | `transceiverFactory`：开发模式下用 WebSocket(3500) 代理 webview 消息，便于前端热调；生产直接返回 `webview.postMessage/onDidReceiveMessage` |
| [aiStockHistoryData.ts](../src/shared/aiStockHistoryData.ts) | AI 个股分析数据获取：`fetchRecentQfqTradeDataForAi`（L102）——A 股走搜狐 `hisHq`（L68）、港股走腾讯 `fqkline/get`（L76），按 `aiStockHistoryRange`（1y/6m/3m/1m/1w）拉取前复权日线 CSV |
| [findAvailablePort.ts](../src/shared/findAvailablePort.ts) | `isPortAvailable/findAvailablePort`（从起始端口递增探测） |
| [update.ts](../src/shared/update.ts) | 通过 GitHub tags API 检查新版本并提示升级（当前在 registerCommand 中已被注释停用） |
| [log.ts](../src/shared/log.ts) | 简单带前缀日志 `Log.info/warn/error/debug` |

### 1.3 explorer/ —— 侧边栏视图与数据服务

每类行情一对 `XxxProvider`（视图）+ `XxxService`（数据），均由 [extension.ts](../src/extension.ts#L73-L106) 创建并在 activate 中接线。

| 文件 | 类 | 职责要点 |
| --- | --- | --- |
| [leekService.ts](../src/explorer/leekService.ts) | `LeekService`（抽象类） | 统一 `showLabel/toggleLabel` 与抽象 `getData(codes, order, group)` |
| [fundProvider.ts](../src/explorer/fundProvider.ts) | `FundProvider implements TreeDataProvider` | 根节点 = 基金分组（`fundGroup_${index}`，contextValue `category`）；子节点调用 `FundService.getData`；`changeOrder/changeAmountOrder` 循环切换排序并持久化 `leek-fund.fundSort` |
| [fundService.ts](../src/explorer/fundService.ts) | `FundService` | 并行请求天天基金估值 JSONP → 计算持仓金额/盈亏/收益率（基于 `globalState.fundAmount`）→ `sortData` → `executeStocksRemind` → `emit('fundListUpdate')` → 分组全部完成时 `emit('updateBar:profit-refresh')` 汇总总持仓/总收益；`qryFundInfo`（L189）请求 `fundgz.1234567.com.cn/js/{code}.js` 解析 `jsonpgz(...)`；`getRankFund`（L209）请求新浪基金排行 |
| [stockProvider.ts](../src/explorer/stockProvider.ts) | `StockProvider` | 按 `StockCategory` 生成 A股/港股/美股/国内期货/海外期货/无数据 分类根节点（依据 globalState 中各类计数），可配置默认展开 |
| [stockService.ts](../src/explorer/stockService.ts) | `StockService` | `getData`（L43）：期货代码兼容转换（大写/cnf_ → nf_）→ 港股拆分走腾讯 → `Promise.allSettled` 合并；`getStockData`（L91）：新浪 `hq.sinajs.cn`（GB18030 解码 + Referer），按代码前缀区分 A股(sh/sz/bj)/美股(gb_/usr_)/期货(nf_/hf_)，处理美股盘前盘后时段、持仓股填充 `HeldData`；`getHKStockData`（L529）；`getStockSuggestList`（L633）搜索建议（QuickPick 动态查询）；更新 `stockList` 后 `emit('updateBar:stock-profit-refresh')` 与 `emit('stockListUpdate')` |
| [newsProvider.ts](../src/explorer/newsProvider.ts) | `NewsProvider` | 雪球关注用户列表树，点击进入用户动态 |
| [newsService.ts](../src/explorer/newsService.ts) | `NewsService` | 自动获取雪球 cookie；`getNewsUserList`（L28）请求 `statuses/original/show.json` 拿用户信息（头像、简介）；`getNewsData`（L63）请求 `user_timeline.json` 拉动态 |
| [binanceProvider.ts](../src/explorer/binanceProvider.ts) | `BinanceProvider` | 交易对树视图 |
| [binanceService.ts](../src/explorer/binanceService.ts) | `BinanceService` | `getParis`（L26）获取所有交易对；`getData`（L58）按 20 个/批请求 `ticker/24hr`，映射为 `FundInfo`（含 24h 涨跌/量额），内置 `Promise.allSettled` shim |
| [forexProvider.ts](../src/explorer/forexProvider.ts) | `ForexProvider` | 外汇树视图（直接透传 Service 结果） |
| [forexService.ts](../src/explorer/forexService.ts) | `ForexService` | 抓取中行外汇牌价 HTML → cheerio 解析表格（现汇/现钞买入卖出价、折算价、发布时间）→ 常用币种优先排序 → 写入 `globalState.forexList`（供收益栏 CNY 换算） |

### 1.4 statusbar/ —— 状态栏

| 文件 | 类 | 职责要点 |
| --- | --- | --- |
| [statusBar.ts](../src/statusbar/statusBar.ts) | `StatusBar` | 股票状态栏（最多按 `leek-fund.statusBarStock` 配置渲染多枚 item，含上证指数兜底）+ 基金汇总栏（`🐥 $(pulse)`，tooltip 展示前 14 只基金涨跌）。监听 `stockListUpdate/fundListUpdate` 自动刷新（L56-63）；`updateBarInfo`（L145）按模板 `statusBarLabelFormat` 渲染并着色（riseColor/fallColor）；点击状态栏项触发 `changeStatusBarItem` 换股 |
| [Profit.ts](../src/statusbar/Profit.ts) | `ProfitStatusBar` | 盈亏栏：基金栏（💰 总收益/今日盈亏/收益率，事件 `updateBar:profit-refresh`）+ 股票栏（遍历 `stockService.getSelfSelected()` 持仓股，计算总收益/今日收益，`isSellOut` 清仓特判，港股/美股按 `globalState.forexList` 现汇卖出价换算 CNY，L160-181）。`reload()` 响应配置变化重建 |

### 1.5 service/ —— 独立数据服务

| 文件 | 职责 |
| --- | --- |
| [eastmoney.ts](../src/service/eastmoney.ts) | `fetchEastMoneyData`（L66 板块资金流+地理坐标映射，供地图）、`fetchGnEastMoneyData`（L130 概念 Top10/Bottom6）、`fetchHyEastMoneyData`（L231 行业资金流），统一请求东财 `data.eastmoney.com/dataapi/bkzj/getbkzj`（key=f174，单位换算为亿元）；`createEastMoneyDataServer`（L314）在 **18100** 端口起 HTTP 服务 `GET /api/stock/data` 聚合三者（带 CORS） |

### 1.6 output/flash-news/ —— 快讯体系

| 文件 | 职责 |
| --- | --- |
| [FlashNewsDaemon.ts](../src/output/flash-news/FlashNewsDaemon.ts) | 快讯守护（单例）：`registerServer`（L32）注册订阅者并回放缓存；`print`（L58）缓存 100 条并广播；`KillAllServer`（L22）总销毁；`initServices`（L51）实例化金十 + 选股宝源服务 |
| [NewsFlushServiceAbstractClass.ts](../src/output/flash-news/NewsFlushServiceAbstractClass.ts) | 抽象类 + `FlashNewsServerInterface`（print/destroy） |
| [FlashNewsOutputServer.ts](../src/output/flash-news/FlashNewsOutputServer.ts) | 订阅者①：Output 频道「韭菜盒子 - 快讯」+ `⚡️` 计数状态栏；`print`（L53）节流 1s 更新栏位、维护最近 5 条 tooltip；`reload` 响应配置开关 |
| [impl/Jin10FlushService.ts](../src/output/flash-news/impl/Jin10FlushService.ts) | 订阅源①：WebSocket `wss://wss-flash-2.jin10.com` 二进制消息解码 → 按频道/类型过滤去重 → 格式化输出 |
| [impl/XuanGuBaoFLushServices.ts](../src/output/flash-news/impl/XuanGuBaoFLushServices.ts) | 订阅源②：HTTP 轮询选股宝快讯 API（`next_cursor/lastestId` 去重），拼接标题/利多利空/板块/摘要输出 |

### 1.7 webview/ —— Webview 面板层

| 文件 | 功能 |
| --- | --- |
| [ReusedWebviewPanel.ts](../src/webview/ReusedWebviewPanel.ts) | 面板复用池（Map by viewType）：`create` 已存在则 `reveal`，否则新建；`destroy` 延迟 dispose。所有面板共用，避免重复开窗 |
| [leekCenterView.ts](../src/webview/leekCenterView.ts) | 「韭菜中心」主面板：加载 `template/leek-center/build/index.html`（开发模式优先 `http://localhost:3030`，失败自动降级）；消息协议：`alert/fail/pageReady/executeCommand/fetch（代理 axios 请求）/getStockWindVaneUrl/getNewsData/refreshNews/getAiConfig/updateAiConfig/sendAIMessage/analyzeStock`；持有 `FlashNewsService`、`AiService`、`LeekCenterFlashNewsView`；还导出 `setList`（推送股票/基金列表）、`cacheStocksRemindData/setStocksRemindCfgCb`（提醒配置缓存与持久化） |
| [webview/leek-center/flash-news-service.ts](../src/webview/leek-center/flash-news-service.ts) | `FlashNewsService`：直接请求选股宝 newsflash API（最新 20 条 + 当日全量 100 条），去重后 `postMessage('newsData')` |
| [webview/leek-center/flash-news-view.ts](../src/webview/leek-center/flash-news-view.ts) | `LeekCenterFlashNewsViewServer`：把 Webview 注册进 FlashNewsDaemon，快讯实时推送 `postFlashNews` |
| [webview/leek-center/ai-service.ts](../src/webview/leek-center/ai-service.ts) | `AiService`：读取/保存 `leek-fund.aiConfig`；`send_ai`（L86）用 openai SDK 发起对话（system prompt 为投资专家）；`send_ai_stock_analysis`（L120）组装个股分析上下文：前复权日线（[aiStockHistoryData.ts](../src/shared/aiStockHistoryData.ts)）+ 当日选股宝快讯 + 韭研公社相关文章（[jiuyangongshe-news.ts](../src/webview/jiuyangongshe-news.ts)），带并发锁防重复 |
| [webview/proxyService/proxyService.ts](../src/webview/proxyService/proxyService.ts) | 行情中继代理（见 [02-architecture.md](02-architecture.md#6-本地-http-服务)） |
| [webview/proxyService/proxyConfig.ts](../src/webview/proxyService/proxyConfig.ts) | 代理端口存取 `setEastmoneyPort/getEastmoneyPort/getEastMoneyHost`（未启动时回退真实域名） |
| 功能面板（均基于 ReusedWebviewPanel） | `fundTrend`（基金走势，东财 highstock+pingzhongdata）、`allFundTrend`（全基金走势一览，东财/新浪图片）、`fundRank`（新浪基金排行表格）、`fundPosition`（基金持仓，东财 F10 + G2 图表）、`fundHistory`（历史净值，东财 F10DataApi）、`fundFlow`（沪深港通/主力资金，模板 hsgt.html / main-flow.html）、`stockTrend`（TradingView/新浪走势页）、`stockTrendPic`（图片版走势）、`binanceTrend`（TradingView tv.js）、`news`（雪球用户动态 HTML）、`setAmount`（模板 fund-amount.html，基金持仓金额编辑）、`setStockPrice`（模板 stock-price.html，股票成本价编辑）、`donate`、`tucaoForum`、`ai-config`（AI 配置面板，复用 leek-center build 页面）、`xuangubao-news`（`XuanGuBaoNewsView` 单例：选股宝快讯面板 + AI 分析入口）、`stockWindVane`（选股风向标 iframe）、`jiuyangongshe-news`（韭研公社文章搜索 API 封装） |

### 1.8 其它

| 文件 | 职责 |
| --- | --- |
| [utils/aiAnalysisPanel.ts](../src/utils/aiAnalysisPanel.ts) | `showAiAnalysisPanel`：渲染 AI 分析结果（Markdown），用 template/vendors 下的 marked + DOMPurify，支持复制与长内容提示 |
| [data/fundcodeSearch.ts](../src/data/fundcodeSearch.ts) | 全量基金代码列表（添加基金 QuickPick 数据源） |
| [data/fundSuggestData.ts](../src/data/fundSuggestData.ts) | 基金搜索建议静态数据（当前未被启用，代码中已注释） |
| [_test/](../src/_test) | mocha + @vscode/test-electron 的插件集成测试骨架（`runTest.js` 启动 VSCode 实例跑 `suite/extension.test.ts`） |

## 2. template/ —— Webview 静态资源

- `*.html` 模板：`donate.html`（赞助）、`hsgt.html`（沪深港通资金流）、`main-flow.html`（主力资金流）、`fund-amount.html`（基金持仓金额设置）、`stock-price.html`（股票成本价设置）、`tucao.html`（吐槽/交流）、`stocks-view.html`、`flow.html`。
- `vendors/`：`marked.min.js`、`purify.min.js`（AI 结果渲染）、`html2canvas.min.js`、`canvas-text.js`、`toastify.js/css`。
- `styles/`、`scripts/`、`images/`：模板配套资源。
- 通过 [getTemplateFileContent](../src/shared/utils.ts#L478) 读取并将相对路径转换为 `webview.asWebviewUri` 可访问 URI。

## 3. template-packages/leek-center —— 韭菜中心前端子应用

CRA（react-scripts）结构的 React 应用，构建产物输出到 `template/leek-center/build`，由插件 Webview 加载。

| 部分 | 内容 |
| --- | --- |
| 技术栈 | React 17 + antd 4 / pro-card + MobX 6（`makeAutoObservable`）+ bizcharts + react-router-dom（`MemoryRouter`）+ webpack 4 |
| 入口 | [src/index.tsx](../template-packages/leek-center/src/index.tsx)：渲染 App + `setupBackgroundManagement()` 建立与插件进程通信 |
| 路由 | [src/router-config.ts](../template-packages/leek-center/src/router-config.ts)：`/my-stocks`（我的持仓）、`/data-center`（数据中心）、`/news`（快讯）等 |
| stores | [stores/index.ts](../template-packages/leek-center/src/stores/index.ts) 聚合 `stock.store.ts`（股票列表/选中/提醒配置，提醒通过 postMessage 持久化）、`fund.store.ts`（基金列表）、`news.store.ts` |
| 与插件通信 | [src/services/background.ts](../template-packages/leek-center/src/services/background.ts)：处理插件发来的命令 `updateStockList`、`updateFundList`、`updateStockRemind`、`fetchResponse`、`postFlashNews` 等，更新对应 store；前端亦可通过 `fetch` 命令让插件代理跨域请求 |
| 业务组件 | `components/stock-info-panel`（股票详情：同花顺热度/研报/诊股/概念等接口解析）、`components/fund-info-panel`（基金详情：东财收益/持仓/评级/盈利概率解析）、`flash-news-list`、`stock-remind`、`stockList`、`layout` |
| 构建 | `yarn build`（`node scripts/build.js`，`GENERATE_SOURCEMAP=false`）；根项目 `postcompile` 自动触发，见 [07-development.md](07-development.md) |
| 开发调试 | `yarn start` 起 dev-server（3030 端口），插件在 `NODE_ENV=development` 时优先加载该地址 |

## 4. 数据与杂项目录

| 目录 | 内容 |
| --- | --- |
| [resources/](../resources) | 涨跌图标 SVG（`up/down/up1…/stop/noodles/meat2/kabob/wine/bakeleek` 等）、light/dark 主题操作图标、logo |
| [demo/](../demo) | 各数据源接口调试脚本与示例 HTML（binance.js、xueqiu.js、fund-trend.html 等），非生产代码 |
| [types/shim-vscode.d.ts](../types/shim-vscode.d.ts) | TS 类型 shim |
| [document.md](../document.md) | 数据接口调研笔记（基金/股票各 API 报文说明），开发参考 |
| [development.md](../development.md) | 接口清单与开发链接，见 [07-development.md](07-development.md) |

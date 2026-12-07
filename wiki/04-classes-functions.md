# 04 · 关键类与函数说明

> 行号为编写本文时源码实际行号，可点击直达。

## 1. 插件生命周期

| 成员 | 位置 | 说明 |
| --- | --- | --- |
| `activate(context)` | [extension.ts L46](../src/extension.ts#L46) | 插件入口，完整初始化流程见 [02-architecture.md](02-architecture.md#2-插件激活流程activate) |
| `deactivate()` | [extension.ts L292](../src/extension.ts#L292) | 停用清理：快讯全部销毁、盈亏栏销毁、清除轮询定时器 |
| `setGlobalVariable()` | [extension.ts L241](../src/extension.ts#L241) | 把 `leek-fund.*` 配置读入 `globalState`；旧版基金配置自动迁移为分组结构 |
| `registerViewEvent(...)` | [registerCommand.ts L58](../src/registerCommand.ts#L58) | 注册绝大多数 `leek-fund.*` 命令（基金/股票/新闻/币安/外汇/设置/AI/导入导出） |
| `registerCommandPaletteEvent(...)` | [registerCommand.ts L999](../src/registerCommand.ts#L999) | 注册命令面板专用命令：`toggleStatusBarVisibility/toggleFundBarVisibility/toggleStockBarVisibility/toggleStatusBarIconVisibility` |

## 2. 配置读写（LeekFundConfig）

| 成员 | 位置 | 说明 |
| --- | --- | --- |
| `BaseConfig.getConfig(key, default?)` | [leekConfig.ts L28](../src/shared/leekConfig.ts#L28) | 读取配置，优先 `inspect().globalValue`（避免 workspace 覆盖导致丢失自选） |
| `BaseConfig.setConfig(cfgKey, cfgValue)` | [leekConfig.ts L33](../src/shared/leekConfig.ts#L33) | 写入配置并广播 `updateConfig:<key>` 事件 |
| `BaseConfig.updateConfig / removeConfig` | [leekConfig.ts L39](../src/shared/leekConfig.ts#L39) / [L49](../src/shared/leekConfig.ts#L49) | 数组配置追加（uniq+compact）与移除 |
| `LeekFundConfig.addFundCfg / addFundGroupCfg / removeFundGroupCfg / renameFundGroupCfg / setFundTopCfg` | [leekConfig.ts L116 起](../src/shared/leekConfig.ts#L116) | 基金分组与排序业务操作（直接改 `globalState.fundLists/fundGroups` 后写配置） |
| `LeekFundConfig.updateStockCfg / removeStockCfg / setStockTopCfg / setStockUpCfg / setStockDownCfg / addStockToBarCfg` | [leekConfig.ts](../src/shared/leekConfig.ts) | 股票增删/置顶/上下移/加入状态栏 |
| `LeekFundConfig.updateBinanceCfg / removeBinanceCfg / setBinanceTopCfg / updateStatusBarStockCfg` | [leekConfig.ts](../src/shared/leekConfig.ts) | 交易对与状态栏股票配置 |

## 3. 树节点模型（LeekTreeItem）

| 成员 | 位置 | 说明 |
| --- | --- | --- |
| `constructor(info: FundInfo, context, isCategory=false)` | [leekTreeItem.ts L15](../src/shared/leekTreeItem.ts#L15) | 按 `_itemType`（FUND/STOCK/BINANCE/FOREX）分支生成：涨跌图标（涨跌幅绝对值 ≥2 用大图标，food 系列映射 `noodles/meat2/kabob/wine/bakeleek`，L77-110）、标签文本（`formatLabelString` + `labelFormat` 模板）、持仓高亮 `（持仓）`（L195-203）、tooltip（L240-256）、点击命令绑定（L211-228） |

`FundInfo`（[typed.ts L45](../src/shared/typed.ts#L45)）是全插件行情数据的统一载体：`code/name/percent/price/open/yestclose/high/low/volume/amount/time/updown/earnings/earningPercent/afterPrice/isStop/t2/heldAmount/heldPrice/todayHeldPrice/isSellOut/外汇四价` 等字段。

## 4. 数据服务（LeekService 及其实现）

| 成员 | 位置 | 说明 |
| --- | --- | --- |
| `LeekService`（抽象类） | [leekService.ts L3](../src/explorer/leekService.ts#L3) | `showLabel` 明细/隐私切换（`hideText` 命令用）+ 抽象 `getData()` |
| `FundService.getData(codes, order, groupId)` | [fundService.ts L54](../src/explorer/fundService.ts#L54) | 基金主流程：并行估值请求 → JSONP 解析（无数据兜底节点）→ 盈亏/收益率计算（`fundAmount` 配置 + `caculateEarnings`，闭市显示上次盈亏 L123-135）→ 排序/提醒/发事件 → 分组完成时汇总 `updateBar:profit-refresh`（L173-180） |
| `FundService.qryFundInfo(code)` (static) | [fundService.ts L189](../src/explorer/fundService.ts#L189) | 请求 `fundgz.1234567.com.cn/js/{code}.js`，返回 `{code}#body` 字符串供调用方解析 |
| `FundService.getRankFund()` (static) | [fundService.ts L209](../src/explorer/fundService.ts#L209) | 新浪基金排行 JSONP 解析（fundRank 面板数据源） |
| `StockService.getData(codes, order)` | [stockService.ts L43](../src/explorer/stockService.ts#L43) | 期货代码兼容转换 → 港股分流 → 双数据源 allSettled 合并 → 排序/提醒 → `stockList` 更新与事件 |
| `StockService.getStockData(codes)` | [stockService.ts L91](../src/explorer/stockService.ts#L91) | 新浪行情主解析：`$`↔`.` 代码互转、`GB18030` 解码、FAILED 逐个重试、按前缀分类解析（A股含涨跌停价兜底取 buy1/yestclose；美股盘前盘后时段判定 L145-160 与字段映射 L257-330；持仓股填充 `heldData`）、`nodata` 兜底节点 |
| `StockService.getHKStockData(codes)` | [stockService.ts L529](../src/explorer/stockService.ts#L529) | 港股走腾讯接口 |
| `StockService.getStockSuggestList(text)` | [stockService.ts L633](../src/explorer/stockService.ts#L633) | 股票搜索建议（QuickPick 防抖动态查询，`addStock` 命令使用） |
| `StockService.getSelfSelected()` | [stockService.ts L29](../src/explorer/stockService.ts#L29) | 过滤掉默认大盘指数/期货，收益栏只统计真实自选 |
| `BinanceService.getParis()` / `getData()` | [binanceService.ts L26](../src/explorer/binanceService.ts#L26) / [L58](../src/explorer/binanceService.ts#L58) | 交易对全量列表 / 24hr ticker 批量请求（20 个一批）并映射 `FundInfo` |
| `ForexService.getData()` | [forexService.ts L35](../src/explorer/forexService.ts#L35) | 中行牌价 HTML → cheerio 表格解析 → 常用币种优先排序 → `globalState.forexList` |
| `NewsService.getNewsUserList/getNewsData` | [newsService.ts L28](../src/explorer/newsService.ts#L28) / [L63](../src/explorer/newsService.ts#L63) | 雪球用户信息 / 用户时间线（自动维护 cookie，失败自动 `init()` 重取） |

## 5. 状态栏

| 成员 | 位置 | 说明 |
| --- | --- | --- |
| `StatusBar.bindEvents()` | [statusBar.ts L56](../src/statusbar/statusBar.ts#L56) | 监听 `stockListUpdate/fundListUpdate` 自动刷新 |
| `StatusBar.refreshStockStatusBar()` | [statusBar.ts L94](../src/statusbar/statusBar.ts#L94) | 按配置 `leek-fund.statusBarStock` 顺序渲染（上证指数兜底），动态增减 StatusBarItem 数量 |
| `StatusBar.updateBarInfo(bar, item)` | [statusBar.ts L145](../src/statusbar/statusBar.ts#L145) | 模板渲染文本/tooltip、涨跌着色、点击换股命令 |
| `StatusBar.refreshFundStatusBar()` | [statusBar.ts L193](../src/statusbar/statusBar.ts#L193) | 基金汇总栏 + tooltip（前 14 只基金涨跌） |
| `ProfitStatusBar.init/reload/destroy` | [Profit.ts L29](../src/statusbar/Profit.ts#L29) / [L61](../src/statusbar/Profit.ts#L61) / [L247](../src/statusbar/Profit.ts#L247) | 受 `showEarnings` 与 `hideStatusBar` 控制创建/重建 |
| `ProfitStatusBar.updateFundBarItem(data)` | [Profit.ts L78](../src/statusbar/Profit.ts#L78) | 基金总收益/持仓金额/今日收益率 + 随机提示语（TIPS_WIN/TIPS_LOSE） |
| `ProfitStatusBar.updateStockBarItem(stockService)` | [Profit.ts L100](../src/statusbar/Profit.ts#L100) | 股票收益核心计算：`incomeTotal = heldAmount*(price-heldPrice)`；今日收益基准 `todayHeldPrice||yestclose||open`；清仓 `isSellOut` 特判（L155-157）；外汇换算 CNY（L165-181）；汇总后渲染文本与明细 tooltip |

## 6. 提醒（executeStocksRemind）

| 成员 | 位置 | 说明 |
| --- | --- | --- |
| `executeStocksRemind(newList, oldList)` | [remindNotification.ts L8](../src/shared/remindNotification.ts#L8) | 对配置了提醒（`globalState.stocksRemind`）的股票，用 `multi1000` 整数化对比新旧价/涨跌幅与提醒阈值，方向用 `remindPrice/0 === currentUpdown/0` 巧判正负（正阈值=向上提醒，负=向下）；`priceRange > margin` 即触发 |
| `showRemindNotice(info, msg)` | [remindNotification.ts L91](../src/shared/remindNotification.ts#L91) | 3 分钟内同股不重复提醒；提供“删除该股提醒 / 关闭所有提醒”快捷操作 |

## 7. 快讯体系

| 成员 | 位置 | 说明 |
| --- | --- | --- |
| `FlashNewsDaemon.registerServer(dep)` | [FlashNewsDaemon.ts L32](../src/output/flash-news/FlashNewsDaemon.ts#L32) | 注册订阅者并回放缓存消息；首调用触发源服务初始化 |
| `FlashNewsDaemon.print(news, source?)` | [FlashNewsDaemon.ts L58](../src/output/flash-news/FlashNewsDaemon.ts#L58) | 缓存 100 条 + 广播 |
| `FlashNewsOutputServer.print(news)` | [FlashNewsOutputServer.ts L53](../src/output/flash-news/FlashNewsOutputServer.ts#L53) | 写 Output 频道 + 节流更新 `⚡️` 计数栏（最近 5 条 tooltip） |
| `Jin10FlushService` | [Jin10FlushService.ts L24](../src/output/flash-news/impl/Jin10FlushService.ts#L24) | 金十 WebSocket 二进制快讯流（连接、解码、过滤、输出） |
| `XuanGuBaoFlushService` | [XuanGuBaoFLushServices.ts L17](../src/output/flash-news/impl/XuanGuBaoFLushServices.ts#L17) | 选股宝 HTTP 轮询（`NEWS_FLASH_URL`、subjectIds、`next_cursor` 去重、定时调度、格式化输出） |
| `LeekCenterFlashNewsViewServer.print()` | [flash-news-view.ts L10](../src/webview/leek-center/flash-news-view.ts#L10) | 快讯推送至韭菜中心 Webview（`postFlashNews`） |
| `FlashNewsService.fetchNewsData()` | [flash-news-service.ts L7](../src/webview/leek-center/flash-news-service.ts#L7) | 最新 20 条 + 当日全量 100 条两路请求，按 id 去重返回 `{messages,next_cursor,allDayMessages}` |

## 8. Webview 基建与韭菜中心

| 成员 | 位置 | 说明 |
| --- | --- | --- |
| `ReusedWebviewPanel.create(viewType, title, ...)` | [ReusedWebviewPanel.ts L14](../src/webview/ReusedWebviewPanel.ts#L14) | 按 viewType 复用/新建面板，销毁时出池 |
| `ReusedWebviewPanel.destroy(viewType)` | [ReusedWebviewPanel.ts L48](../src/webview/ReusedWebviewPanel.ts#L48) | 延迟 dispose 避免异步创建期竞态 |
| `leekCenterView(stockService, fundService)` | [leekCenterView.ts L21](../src/webview/leekCenterView.ts#L21) | 韭菜中心面板：消息协议分发（`fetch` 代理跨域请求带 sessionId 回执 L124-131）、生产/开发双模式 HTML 加载（L94-121） |
| `getTemplateFileContent(tplPaths, webview)` | [utils.ts L478](../src/shared/utils.ts#L478) | 读 template HTML 并把相对资源路径转成 webview URI |
| `transceiverFactory(webview, {port})` | [WVMessageUtils.ts L11](../src/shared/WVMessageUtils.ts#L11) | 开发环境 WebSocket 消息转发器（前端热调） |
| `AiService.send_ai(msg)` | [ai-service.ts L86](../src/webview/leek-center/ai-service.ts#L86) | openai chat.completions（配置缺失返回提示文案，max_tokens 4000） |
| `AiService.send_ai_stock_analysis(target)` | [ai-service.ts L120](../src/webview/leek-center/ai-service.ts#L120) | 个股 AI 分析：前复权日线 + 当日快讯 + 韭研公社文章三路上下文拼接，失败/配置缺失文案判定（L193-203） |
| `fetchRecentQfqTradeDataForAi(stockId, range)` | [aiStockHistoryData.ts L102](../src/shared/aiStockHistoryData.ts#L102) | A 股搜狐 `hisHq` / 港股腾讯 `fqkline` 前复权日线统一封装 |
| `showAiAnalysisPanel(context, stockName, content)` | [aiAnalysisPanel.ts L9](../src/utils/aiAnalysisPanel.ts#L9) | AI 结果 Markdown 面板（marked + DOMPurify） |
| `startProxyServer()` | [proxyService.ts L10](../src/webview/proxyService/proxyService.ts#L10) | 东财中继代理（HTML/JS 改写、CORS/CSP 处理、暗色主题注入、路由上报） |
| `getEastMoneyHost()` | [proxyConfig.ts L17](../src/webview/proxyService/proxyConfig.ts#L17) | 代理未启动时回退 `https://quote.eastmoney.com` |
| `createEastMoneyDataServer()` | [eastmoney.ts L314](../src/service/eastmoney.ts#L314) | 18100 端口 `GET /api/stock/data`（板块/概念/行业资金流聚合） |

## 9. 常用工具函数（shared/utils.ts）

| 函数 | 位置 | 说明 |
| --- | --- | --- |
| `events` | [L508](../src/shared/utils.ts#L508) | 全局 EventEmitter 事件总线 |
| `isStockTime()` | [L289](../src/shared/utils.ts#L289) | 依据 `allStockTimes()` 时段表与 `allHolidays()` 判断当前是否有市场在交易 |
| `sortData(data, order)` | [L150](../src/shared/utils.ts#L150) | 按 `SortType`（涨跌/持仓金额升降序）排序树节点 |
| `caculateEarnings(money, price, currentPrice)` | [L182](../src/shared/utils.ts#L182) | 基金盈亏 = 金额 × (现价/成本价 − 1) |
| `toFixed(value, precision, percent)` | [L92](../src/shared/utils.ts#L92) | JS 浮点精度修复版四舍五入 |
| `formatLabelString(str, params)` | [L510](../src/shared/utils.ts#L510) | `${name}` 风格模板替换（支持 `padRight` 等管道） |
| `randHeader()` | [L251](../src/shared/utils.ts#L251) | 随机 UA 请求头（防爬） |
| `formatDate / formatDateTime` | [L29](../src/shared/utils.ts#L29) / [L44](../src/shared/utils.ts#L44) | 日期（时间）格式化 |
| `formatNumber / formatTreeText` | [L138](../src/shared/utils.ts#L138) / [L176](../src/shared/utils.ts#L176) | 数字千分位格式化 / 树文本对齐填充 |
| `colorOptionList / randomColor` | [L190](../src/shared/utils.ts#L190) / [L228](../src/shared/utils.ts#L228) | 状态栏颜色设置项与随机色 |
| `multi1000(n)` | [L504](../src/shared/utils.ts#L504) | ×1000 取整（提醒逻辑精度比较用） |
| `getTemplateFileContent / formatHTMLWebviewResourcesUrl` | [L478](../src/shared/utils.ts#L478) / [L445](../src/shared/utils.ts#L445) | Webview HTML 资源路径处理 |

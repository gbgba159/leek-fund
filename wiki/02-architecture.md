# 02 · 整体架构

## 1. 分层架构

```
┌────────────────────────────────────────────────────────────────────┐
│ UI 层                                                              │
│  explorer/*Provider（5 个 TreeDataProvider 侧边栏树）               │
│  statusbar/StatusBar + ProfitStatusBar（行情栏 / 收益栏）           │
│  webview/*（走势图、排行榜、韭菜中心、AI 面板等 20+ 个 Webview）     │
├────────────────────────────────────────────────────────────────────┤
│ 服务层                                                             │
│  explorer/*Service（网络请求 + 解析 + 盈亏计算 + 排序 + 提醒）       │
│  service/eastmoney.ts（东财板块资金流 + localhost:18100 数据服务）   │
│  output/flash-news/（FlashNewsDaemon 快讯守护 + 金十/选股宝源）      │
│  webview/proxyService/（东财行情中继 localhost:16100）              │
├────────────────────────────────────────────────────────────────────┤
│ 共享层                                                             │
│  globalState.ts（全局内存状态单例）                                 │
│  shared/leekConfig.ts（配置读写） shared/leekTreeItem.ts（树节点）  │
│  shared/utils.ts（events 事件总线 / 交易时段 / 格式化工具）          │
│  shared/typed.ts constant.ts tencentStock.ts xueqiu-helper.ts …    │
├────────────────────────────────────────────────────────────────────┤
│ 外部数据源：新浪 / 腾讯 / 天天基金 / 东财 / 雪球 / Binance / 中行 /  │
│            选股宝 / 金十 / 韭研公社 / 搜狐 / timor 节假日           │
└────────────────────────────────────────────────────────────────────┘
```

- **Provider（视图）与 Service（数据）分离**：Provider 实现 `TreeDataProvider` 只负责树的组装与刷新；Service 继承抽象基类 [LeekService](../src/explorer/leekService.ts#L3-L10)（约定 `getData()` 与 `showLabel`）负责请求外部 API、解析、计算盈亏、排序与提醒。
- **共享层不依赖 UI 层**；UI 层与服务层都可以读写 `globalState`（内存态）与 `LeekFundConfig`（持久化到 VSCode 用户设置）。
- **Webview 与主进程通过 `postMessage` 消息协议通信**（如韭菜中心的消息命令见 [leekCenterView.ts L41-86](../src/webview/leekCenterView.ts#L41-L86)）。

## 2. 插件激活流程（activate）

入口 [src/extension.ts#L46-L239](../src/extension.ts#L46-L239)，按顺序：

1. **全局状态初始化**（L47-51）：`globalState.isDevelopment`（`NODE_ENV === 'development'`）、`globalState.context`、创建 [Telemetry](../src/shared/telemetry.ts#L6) 遥测实例。
2. **读取轮询间隔**（L53-54）：`leek-fund.interval`（默认 5000ms）。
3. **节假日判断**（L57-59）：`HolidayHelper.isHolidayInChina()` 异步请求 [timor.tech](https://timor.tech) API，结果写入 `globalState.isHolidayChina`。
4. **同步配置到内存**（L61-63）：`setGlobalVariable()`（[L241-289](../src/extension.ts#L241-L289)）把 `stockPrice`、`fundAmount`、`iconType`、`fundGroups`、`fundLists` 等配置缓存进 `globalState`，并兼容旧版基金配置（字符串数组 → 分组数组的自动迁移，L268-275）；`updateAmount()` / `updateStockPrice()` 初始化持仓缓存。
5. **快讯体系启动**（L65-71）：创建 [FlashNewsOutputServer](../src/output/flash-news/FlashNewsOutputServer.ts#L7)（受 `leek-fund.flash-news` 配置开关控制），并调用 `FlashNewsDaemon.registerServer(...)` 触发守护进程初始化。
6. **实例化服务与视图**（L73-106）：4 个 Service（Fund/Stock/Binance/Forex）→ 5 个 Provider（含 NewsProvider）→ `StatusBar` + `ProfitStatusBar` → `window.createTreeView` 注册 5 个侧边栏视图。
7. **首次拉取**（L109-118）：`manualRequest()` 按分组请求基金、按代码请求股票，解决 TreeView 折叠后数据丢失问题。
8. **定时轮询**（L121-192）：三个定时器（详见下节）。
9. **配置变更监听**（L195-209）：`workspace.onDidChangeConfiguration` → 重设轮询间隔、刷新全部 Provider、重载快讯与收益栏、广播 `onDidChangeConfiguration` 事件。
10. **命令注册**（L212-225）：`registerViewEvent()`（~60 个命令）+ `registerCommandPaletteEvent()`（4 个状态栏切换命令）。
11. **本地服务启动**（L228-235）：`startProxyServer()`（东财行情中继，从 16100 起探测端口）+ `createEastMoneyDataServer()`（东财数据聚合，18100）。
12. **遥测上报**（L238）：`telemetry.sendEvent('activate')`。

### deactivate（L292-304）

`FlashNewsDaemon.KillAllServer()` → `profitBar.destroy()` → 清理 `loopTimer` / `binanceLoopTimer`。

## 3. 轮询与市场时段机制

| 定时器 | 间隔 | 行为 |
| --- | --- | --- |
| `loopTimer` | `leek-fund.interval`（最小 3000ms） | 仅在 `isStockTime()` 为真（市场交易时段）时刷新基金/股票；**闭市时间隔放大 100 倍**（L146-149），休眠省请求 |
| `binanceLoopTimer` | 固定 300000ms（5 分钟） | 币安视图可见时刷新（因网络问题故意放长，L176-178） |
| `forexLoopTimer` | 固定 120000ms（2 分钟） | 外汇视图可见时刷新 |

- `isStockTime()`（[shared/utils.ts L289](../src/shared/utils.ts#L289)）基于 `allStockTimes()` 维护的全球市场交易时段表（含时区）与 `allHolidays()` 法定休市日判断。
- 刷新只对**可见视图**（`treeView.visible`）生效，避免无谓请求；不可见时退化为 `manualRequest()` 维持内存数据（L136-142）。
- 基金持仓金额缓存按天失效：`globalState.fundAmountCacheDate !== formatDate(new Date())` 时重算（L132-135）。

## 4. 事件驱动机制

共享层维护一个 EventEmitter 事件总线 [shared/utils.ts#L508](../src/shared/utils.ts#L508)（`export const events`），解耦 Service 与状态栏/UI：

| 事件名 | 发起方 | 消费方 |
| --- | --- | --- |
| `fundListUpdate` | [FundService.getData](../src/explorer/fundService.ts#L170) | StatusBar.refreshFundStatusBar |
| `stockListUpdate` | [StockService.getData](../src/explorer/stockService.ts#L87) | StatusBar.refreshStockStatusBar |
| `updateBar:profit-refresh` | FundService（分组全部拉完时，L173-180） | [ProfitStatusBar.updateFundBarItem](../src/statusbar/Profit.ts#L78) |
| `updateBar:stock-profit-refresh` | StockService | [ProfitStatusBar.updateStockBarItem](../src/statusbar/Profit.ts#L100) |
| `updateConfig:<key>` | LeekFundConfig.setConfig | 任意关心配置变化的模块 |
| `onDidChangeConfiguration` | extension.ts | 其它监听者 |

典型数据流（股票为例）：

```mermaid
flowchart LR
    A["loopTimer 触发<br/>isStockTime?"] --> B["StockProvider.refresh()"]
    B --> C["StockService.getData(codes, order)"]
    C --> D["新浪 hq.sinajs.cn (A股/期货/美股)<br/>+ 腾讯 qt.gtimg.cn (港股)"]
    D --> E["解析 + 持仓盈亏 + sortData 排序<br/>executeStocksRemind 提醒"]
    E --> F["emit stockListUpdate"]
    F --> G["StatusBar 刷新状态栏文本"]
    F --> H["ProfitStatusBar 重算收益"]
    E --> I["返回 LeekTreeItem[] 渲染树视图"]
```

## 5. 快讯（Flash News）发布订阅

快讯是一套独立的守护 + 订阅模型：

- **源服务**（[NewsFlushServiceAbstractClass](../src/output/flash-news/NewsFlushServiceAbstractClass.ts#L6) 的两个实现）：
  - [Jin10FlushService](../src/output/flash-news/impl/Jin10FlushService.ts#L24) — WebSocket `wss://wss-flash-2.jin10.com` 二进制流（当前注释说明“暂时不要金十快讯，金十更适合期货”，但 initServices 中仍注册）。
  - [XuanGuBaoFlushService](../src/output/flash-news/impl/XuanGuBaoFLushServices.ts#L17) — HTTP 轮询选股宝 API（`next_cursor` 去重）。
- **守护者**：[FlashNewsDaemon](../src/output/flash-news/FlashNewsDaemon.ts#L11)（单例）。`print()` 缓存最近 100 条并广播给所有已注册的 `FlashNewsServerInterface`。
- **订阅者**：
  - [FlashNewsOutputServer](../src/output/flash-news/FlashNewsOutputServer.ts#L7) — 写入 VSCode Output 频道「韭菜盒子 - 快讯」+ 右下角 `⚡️` 计数状态栏（开关 `leek-fund.flash-news`）。
  - [LeekCenterFlashNewsViewServer](../src/webview/leek-center/flash-news-view.ts#L5) — `postMessage` 推送到韭菜中心 Webview。
- 订阅者销毁后 `tryDestroy()` 清理源服务；再次 `registerServer` 会回放缓存消息。

## 6. 本地 HTTP 服务

| 服务 | 端口 | 作用 |
| --- | --- | --- |
| [createEastMoneyDataServer](../src/service/eastmoney.ts#L314) | 18100 固定 | 聚合东财「板块/概念/行业资金流」三个接口，暴露 `GET /api/stock/data`，供韭菜中心大盘云图/资金流页面跨域访问 |
| [startProxyServer](../src/webview/proxyService/proxyService.ts#L10) | 从 16100 起自动探测 | 东财 `quote.eastmoney.com` 行情中继：`http-proxy-middleware` 反代 + 注入 CORS 头/删除 CSP 与 X-Frame-Options，HTML 页面用 cheerio 精简改写（隐藏导航、暗色主题、拦截 `window.open`、路由上报给父页面），JS 中把域名替换为 `localhost:port`；支撑「选股风向标」iframe 嵌入 |

## 7. 持久化与状态

| 位置 | 内容 |
| --- | --- |
| VSCode 用户设置（`leek-fund.*`） | 自选股/基金分组/持仓金额/颜色/图标/格式/AI 配置等（唯一持久化） |
| [globalState.ts](../src/globalState.ts) | 内存态：各类股票计数、节假日、盈亏缓存、外汇列表、选股宝快讯缓存、`telemetry`、`context` 等 |
| 各 Service 内部 | `fundList` / `stockList`（最新一轮 `LeekTreeItem[]`，用于提醒差值计算与盈亏统计） |

# 01 · 项目概览

## 1. 项目基本信息

| 项 | 值 |
| --- | --- |
| 插件名 | `leek-fund`（韭菜盒子 / LeekFund） |
| 版本 | `3.24.0` |
| 作者 | Nicky Lao <giscafer@outlook.com>，仓库 [LeekHub/leek-fund](https://github.com/LeekHub/leek-fund) |
| 协议 | BSD-3-Clause |
| 类型 | VSCode 扩展（兼容 Cursor 等 VSCode 生态编辑器） |
| 入口 | `./out/extension.js`（由 [src/extension.ts](../src/extension.ts) 编译） |
| 引擎要求 | `vscode ^1.59.0`（README 推荐 VS Code ^1.100 / Cursor ^3.0） |
| 激活方式 | `onStartupFinished` + 各视图/命令激活事件（[package.json L32-44](../package.json#L32-L44)） |

声明：本插件仅为数据辅助展示工具，数据均来自公开网络渠道（新浪、腾讯、天天基金、东财、雪球、Binance、中行、选股宝、金十等），不提供投资建议。

## 2. 功能特性

### 基础功能
- 基金 / 股票（A 股、港股、美股、国内期货、海外期货）/ Binance / 外汇实时行情
- 侧边栏 5 个树视图（Fund / Stock / News / Binance / Forex）+ Settings 视图
- 状态栏行情概览（股票栏、基金汇总栏、盈亏栏）
- 基金实时/历史走势图、基金排行榜、披露持仓信息
- 持仓金额 / 股票成本价维护、简单盈亏展示（基金 + 股票，含汇率换算 CNY）
- 股价涨跌提醒（价格、涨跌幅，IDE 内通知）
- 自定义涨跌颜色、涨跌图标（arrow / food 等 7 种）、标签显示格式模板
- 韭菜中心：基金 / 股票详情、K 线、资金流向、大盘云图
- 设置导入 / 导出（JSON）

### 新增能力（近期版本，见 [ai.md](../ai.md) 与 [CHANGELOG.md](../CHANGELOG.md)）
- 选股宝快讯（OUTPUT 频道 + 韭菜中心面板）
- AI 投资助手（OpenAI 兼容 API，可配置 baseUrl / model / apiKey）
- 个股 AI 分析（A 股走搜狐前复权日线、港股走腾讯前复权日线，结合选股宝快讯与韭研公社讨论）
- 选股风向标（热门股票/板块，依赖东财行情中继代理）

## 3. 技术栈

| 层 | 技术 |
| --- | --- |
| 插件主进程 | TypeScript 5 + VSCode Extension API（`@types/vscode 1.59`） |
| HTTP 请求 | axios 0.19 |
| HTML 解析 | cheerio 1.0（外汇牌价、行情中继页面改写） |
| 编码解码 | iconv-lite（GB18030/GBK，新浪与腾讯接口） |
| WebSocket | ws 7（金十快讯、webview 开发调试转发） |
| AI | openai SDK 5（chat.completions） |
| 本地代理 | http 服务器 + http-proxy-middleware 3 |
| 时区/时间 | moment + moment-timezone（美股盘前盘后判断、全球市场交易时段） |
| 遥测 | amplitude + public-ip（默认关闭，跟随 VSCode `telemetry.enableTelemetry`） |
| 韭菜中心前端 | React 17 + antd 4 + MobX 6 + bizcharts + webpack 4（CRA 结构，见 [template-packages/leek-center](../template-packages/leek-center)） |
| 测试 | mocha + @vscode/test-electron |
| 工程化 | eslint / prettier / husky / lint-staged / commitlint / standard-version / vsce |

## 4. 目录总览

```
leek-fund/
├── src/                        # 插件 TS 源码（编译到 out/）
│   ├── extension.ts            # 激活入口 activate / deactivate
│   ├── globalState.ts          # 全局内存状态单例
│   ├── registerCommand.ts      # 全部命令注册（~60 个）
│   ├── shared/                 # 共享层：配置、树节点、工具、遥测、节假日…
│   ├── explorer/               # 侧边栏 Provider + 数据 Service（基金/股票/新闻/币安/外汇）
│   ├── statusbar/              # 状态栏（行情栏 statusBar.ts、收益栏 Profit.ts）
│   ├── service/                # eastmoney.ts 东财板块资金流 + 本地数据服务
│   ├── output/flash-news/      # 快讯体系：Daemon、Output 频道、金十/选股宝实现
│   ├── webview/                # 各类 Webview 面板 + 韭菜中心桥接 + 行情中继代理
│   ├── utils/                  # aiAnalysisPanel.ts AI 分析结果面板
│   ├── data/                   # 基金代码搜索静态数据
│   └── _test/                  # mocha 测试（runTest + suite）
├── template/                   # Webview 静态 HTML/JS/CSS/图片（donate、hsgt、fund-amount…vendors）
├── template-packages/
│   └── leek-center/            # 「韭菜中心」React 子应用（构建产物输出到 template/leek-center/build）
├── types/                      # shim-vscode.d.ts
├── demo/                       # 接口调试用的示例脚本/HTML
├── resources/                  # 图标资源（涨跌 icon、logo）
├── .github/workflows/          # CI：pr.yml（lint+compile）、deploy-manually.yml（发布）
├── package.json                # 插件清单：commands/views/configuration/menus/scripts
├── document.md / development.md / index.md   # 数据接口说明、开发文档、文档站首页
└── CHANGELOG.md / ai.md        # 版本日志、新功能说明
```

## 5. 声明的视图与命令（package.json contributes）

- **视图容器** `leekFundMenu`（活动栏，图标 `resources/leekfund.svg`）内含 6 个视图：`leekFundView.fund` / `stock` / `news` / `binance` / `forex` / `settings`（[package.json L46-86](../package.json#L46-L86)）。
- **命令** 40+ 个，命名空间统一为 `leek-fund.*`，如 `refreshFund`、`addStock`、`aiStockAnalysis`、`xuangubaoNews`、`stockWindVane`、`leekCenterView` 等（[package.json L87-340](../package.json#L87-L340)）；命令的实际处理逻辑集中注册在 [src/registerCommand.ts](../src/registerCommand.ts)。
- **配置项** 30+ 个，命名空间 `leek-fund.*`（interval、stocks、funds、riseColor、labelFormat、aiConfig 等，[package.json L574-812](../package.json#L574-L812)），全部通过 [shared/leekConfig.ts](../src/shared/leekConfig.ts) 读写。
- **快捷键** `ctrl/cmd+alt+t` 切换状态栏显示。

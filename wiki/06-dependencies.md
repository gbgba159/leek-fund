# 06 · 依赖关系

## 1. 内部模块依赖图

```mermaid
flowchart TD
    EXT["extension.ts 入口"] --> GS["globalState.ts"]
    EXT --> CMD["registerCommand.ts"]
    EXT --> SB["statusbar/"]
    EXT --> EXP["explorer/*Provider"]
    EXT --> FN["output/flash-news"]
    EXT --> PX["webview/proxyService"]
    EXT --> EM["service/eastmoney.ts"]
    CMD --> WV["webview/* 功能面板"]
    CMD --> CFG["shared/leekConfig.ts"]
    CMD --> LT["shared/leekTreeItem.ts"]
    EXP --> SVC["explorer/*Service"]
    SVC --> SHARED["shared/utils · typed · log"]
    SVC --> GS
    SVC --> TENCENT["shared/tencentStock.ts"]
    SVC --> XQH["shared/xueqiu-helper.ts"]
    SVC --> REMIND["shared/remindNotification.ts"]
    SB --> SVC
    SB --> UT["shared/utils.ts events"]
    FN --> IMPL["impl/Jin10 · XuanGuBao"]
    WV --> RWP["webview/ReusedWebviewPanel"]
    WV --> LCS["webview/leek-center/*"]
    LCS --> AISVC["ai-service.ts"]
    AISVC --> JYG["webview/jiuyangongshe-news.ts"]
    AISVC --> AIHIST["shared/aiStockHistoryData.ts"]
    LT --> GS
    LT --> UT
    CFG --> GS
    PX --> PORT["shared/findAvailablePort.ts"]
    EM --> PORT
```

要点：

- **依赖方向**：UI 层（explorer/statusbar/webview）→ 服务层（*Service、flash-news、proxy、eastmoney）→ 共享层（globalState、shared/*）；共享层不反向依赖上层。
- **`globalState.ts` 是耦合中心**：几乎被所有层读写（配置缓存、盈亏数据、计数、快讯缓存等）。
- **`shared/utils.ts` 的 `events` 事件总线**是 Service → StatusBar/Profit 的解耦通道（`fundListUpdate`、`stockListUpdate`、`updateBar:*`）。
- **`LeekTreeItem`** 是数据服务与树视图之间的统一模型，同时携带 `FundInfo` 行情数据，点击命令也绑定在节点上。
- **webview 面板**全部经由 [ReusedWebviewPanel](../src/webview/ReusedWebviewPanel.ts) 创建；「韭菜中心」[leekCenterView](../src/webview/leekCenterView.ts) 依赖 flash-news、AiService、proxyConfig 三个子模块。
- [registerCommand.ts](../src/registerCommand.ts) 是**唯一**的命令注册中心，它 import 了几乎全部 webview 面板模块与两个 Provider/Service，是依赖最集中的文件。

## 2. npm 运行时依赖（package.json dependencies）

| 依赖 | 版本 | 用途 | 主要使用点 |
| --- | --- | --- | --- |
| `axios` | ^0.19.2 | 所有 HTTP 请求 | 各 *Service、webview fetch、节假日、AI 历史数据 |
| `cheerio` | 1.0.0 | HTML 解析 | 外汇牌价（[forexService.ts](../src/explorer/forexService.ts#L43)）、行情中继页面改写（[proxyService.ts](../src/webview/proxyService/proxyService.ts#L149)） |
| `iconv-lite` | ^0.6.2 | GB18030/GBK 解码 | 新浪（[stockService.ts L112](../src/explorer/stockService.ts#L112)）、腾讯（[tencentStock.ts L39](../src/shared/tencentStock.ts#L39)） |
| `ws` | ^7.4.1 | WebSocket 客户端/服务端 | 金十快讯流、开发模式 webview 消息转发（[WVMessageUtils.ts](../src/shared/WVMessageUtils.ts)） |
| `openai` | ^5.16.0 | AI 对话 | [ai-service.ts L95](../src/webview/leek-center/ai-service.ts#L95) |
| `http-proxy-middleware` | ^3.0.3 | 东财行情中继反代 | [proxyService.ts L19](../src/webview/proxyService/proxyService.ts#L19) |
| `moment` / `moment-timezone` | ^2.29.4 / ^0.6.0 | 时区与时段判断 | 美股盘前盘后（[stockService.ts L145](../src/explorer/stockService.ts#L145)）、`isStockTime` |
| `lodash` | 4.17.21 | 工具函数（compact/flattenDeep/throttle 等） | 配置迁移、FlashNewsOutputServer 节流 |
| `amplitude` | ^5.1.4 | 遥测 | [telemetry.ts](../src/shared/telemetry.ts#L31) |
| `public-ip` | ^4.0.3 | 遥测取公网 IP | [telemetry.ts L37](../src/shared/telemetry.ts#L37) |
| `compare-versions` | ^3.6.0 | 版本比较 | [update.ts](../src/shared/update.ts#L3) |
| `entities` | ^4.5.0 | HTML 实体（cheerio 相关） | cheerio 依赖 |

## 3. 开发依赖（devDependencies）

| 依赖 | 用途 |
| --- | --- |
| `typescript ^5.0.0` + `@types/vscode 1.59.0` | 编译到 `out/`（`tsc -p ./`） |
| `@vscode/test-electron` + `mocha` + `glob` | 插件集成测试（[src/_test/runTest.ts](../src/_test/runTest.ts)） |
| `vsce ^2.15.0` | 插件打包/发布（`yarn package` / `yarn deploy`） |
| `eslint` + `@typescript-eslint` + `prettier` | 代码规范（`.eslintrc.json`、`.prettierrc`，lint-staged 提交前修复） |
| `husky` + `@commitlint/cli` + `commitlint.config.js` | pre-commit lint 与 commit message 校验 |
| `standard-version` | `yarn release` 自动生成 tag + CHANGELOG |
| `cross-env` | 跨平台环境变量（测试） |

## 4. 韭菜中心子应用依赖（template-packages/leek-center）

- **框架**：`react@17` + `react-dom` + `react-router-dom@5`（MemoryRouter）
- **UI**：`antd@4.14`、`@ant-design/pro-card`、`@ant-design/icons`
- **状态**：`mobx@6` + `mobx-react@7`
- **图表**：`bizcharts@4`（AntV G2）、`dayjs`
- **构建**：`webpack@4` + 自定义 `config/` 与 `scripts/`（react-scripts 结构魔改）、`less-loader`、`babel-loader`
- **测试**：`jest@26` + `@testing-library/*`

构建产物写入 `template/leek-center/build/`，随插件一起打包（`.vscodeignore` 只排除源码与无关目录）。

## 5. 外部服务依赖

见 [05-data-sources.md](05-data-sources.md)：新浪、腾讯、天天基金/东财、雪球、Binance Vision、中国银行、选股宝、金十、韭研公社、搜狐、timor.tech、OpenAI 兼容 API。

> 风险提示：这些为公开非官方接口，无 SLA；插件对单只请求失败做了兜底（nodata 节点、allSettled 容错），轮询间隔最小 3s 防 QPS 限制。

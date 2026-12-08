# LeekFund（韭菜盒子）Code Wiki

> 本 Wiki 由对仓库源码的静态分析生成，面向开发者，系统介绍 [leek-fund](../README.md) 的整体架构、模块职责、关键类与函数、依赖关系及运行方式。

## 项目一句话简介

**LeekFund（韭菜盒子）** 是一个 VSCode 扩展插件（`publisher: giscafer`，当前版本 `3.24.0`，协议 BSD-3-Clause），在编码的同时于状态栏、侧边栏隐蔽地展示 **基金 / A股 / 港股 / 美股 / 国内期货 / 海外期货 / Binance 交易对 / 外汇牌价** 的实时行情，并提供持仓盈亏计算、涨跌提醒、快讯（金十/选股宝）、韭菜中心面板、AI 投资助手等能力。

- 入口文件：[src/extension.ts](../src/extension.ts)（编译产物 `out/extension.js`）
- 插件清单：[package.json](../package.json)（命令 / 视图 / 配置项全部在此声明）

## 文档目录

| 文档 | 内容 |
| --- | --- |
| [01-overview.md](01-overview.md) | 项目概览：功能特性、技术栈、目录总览 |
| [02-architecture.md](02-architecture.md) | 整体架构：分层设计、激活流程、轮询与事件驱动、数据流 |
| [03-modules.md](03-modules.md) | 主要模块职责：`src` 各子模块 + `template-packages/leek-center` 子应用 + `template` 静态资源 |
| [04-classes-functions.md](04-classes-functions.md) | 关键类与函数说明（含源码行号索引） |
| [05-data-sources.md](05-data-sources.md) | 外部数据源与 API 清单（基金/股票/快讯/外汇/AI 等） |
| [06-dependencies.md](06-dependencies.md) | 依赖关系：内部模块依赖、npm 依赖、子应用依赖 |
| [07-development.md](07-development.md) | 运行方式：环境要求、安装编译、调试、测试、打包与发布 |

## 架构鸟瞰图

```mermaid
flowchart LR
    subgraph UI["UI 层"]
        EP["explorer/*Provider<br/>侧边栏树视图 x5"]
        SB["statusbar<br/>行情/收益状态栏"]
        WV["webview<br/>面板/韭菜中心"]
    end
    subgraph Service["服务层"]
        FS["FundService / StockService<br/>NewsService / BinanceService<br/>ForexService"]
        EM["service/eastmoney.ts<br/>东财数据本地服务 :18100"]
        FN["output/flash-news<br/>FlashNewsDaemon 快讯守护"]
        PX["webview/proxyService<br/>行情中继代理 :16100"]
    end
    subgraph Base["共享层"]
        GS["globalState.ts<br/>全局内存状态"]
        CF["shared/leekConfig.ts<br/>配置读写"]
        UT["shared/utils.ts<br/>事件总线/工具"]
        LT["shared/leekTreeItem.ts<br/>树节点模型"]
    end
    subgraph External["外部数据源"]
        SINA["新浪财经"]
        TENCENT["腾讯财经"]
        EAST["天天基金/东财"]
        XQ["雪球"]
        BNC["Binance"]
        BOC["中国银行"]
        XGB["选股宝/金十/韭研/搜狐"]
    end
    EP --> FS
    SB --> FS
    WV --> FN
    WV --> EM
    FS --> External
    FN --> External
    PX --> EAST
    FS --> Base
    EP --> LT
```

## 快速上手（3 分钟版）

```bash
yarn                     # 安装依赖
yarn compile             # 编译 TS -> out/（postcompile 会自动构建 leek-center 子应用）
# 在 VSCode 中按 F5 启动 Extension Development Host 调试
```

详见 [07-development.md](07-development.md)。

<div align="center">
<img src="https://raw.githubusercontent.com/gbgba159/leek-fund/trae/agent-e6LkGf/resources/guanlan.png" alt="观澜行情" width="128"/>

# 观澜行情

VSCode 里安静盯盘：股票 · 基金 · 加密货币 · 热点排行，观澜而不惊。

基于开源项目 [LeekFund（韭菜盒子）](https://github.com/LeekHub/leek-fund) 的私有定制版。

## 功能

- **侧栏行情**：基金（净值口径 + 持仓盈亏）、A股/港股/美股/期货自选、加密货币（BTC/ETH/DOGE 等）
- **热门排行**：手风琴三分类 —— 个股热度排行（东财人气榜）、概念板块与行业板块涨跌幅排行（同花顺数据源，点击查看板块行情页）
- **详细版信息浮窗**：悬浮任意个股/板块，行情信息在上方，下方为 K 线图（MA5/10/20）+ MACD + 成交额副图，支持 分时/5分/10分/30分/日/周/月/年 周期切换；可在设置中切回简略版（`观澜行情 › Tooltip Style`）
- **交互式 K 线面板**：浮窗内点击「打开交互式K线面板」，全周期即时切换
- **状态栏**：上证指数/自选股轮播 + 基金收益（💰 盈亏与收益率，可配置隐藏）
- **其他**：基金走势图、AI 助手、韭菜中心、闪讯输出、资产模拟盘等（继承自上游）

## 安装

在 Release / 云盘下载 `.vsix` 后执行：

```bash
code --install-extension 观澜行情-x.y.z.vsix
```

安装或升级后建议 **Reload Window**（重载窗口），避免 Web 视图 Service Worker 缓存问题。

## 配置（键名沿用 leek-fund.*，老用户设置无缝沿用）

| 配置 | 说明 |
| --- | --- |
| `leek-fund.tooltipStyle` | 信息浮窗样式：rich 详细版（默认）/ simple 简略版 |
| `leek-fund.klinePeriod` | 浮窗 K 线周期（min/5/10/30/d/w/m/y） |
| `leek-fund.stocks` / `leek-fund.funds` / `leek-fund.binance` | 自选股 / 基金 / 交易对 |
| `leek-fund.statusBarStock` | 状态栏展示的股票 |

## 数据源与致谢

新浪财经 / 腾讯行情 / 东方财富 / 同花顺 / 天天基金 / Binance。感谢 [LeekHub/leek-fund](https://github.com/LeekHub/leek-fund) 与 [giscafer](https://github.com/giscafer) 的上游工作，本项目为其私有构建，请勿用于商业分发。
</div>

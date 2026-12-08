# 07 · 运行方式与开发指南

## 1. 环境要求

| 项 | 要求 |
| --- | --- |
| Node.js | CI 使用 `16.19.0`（[.github/workflows/pr.yml](../.github/workflows/pr.yml)）；子应用构建脚本需 `NODE_OPTIONS=--openssl-legacy-provider`（webpack 4 兼容新 Node） |
| 包管理器 | **Yarn**（仓库含 `yarn.lock`，脚本全部按 yarn 编写） |
| 编辑器 | VSCode `^1.59.0`（打包清单）；README 推荐 VS Code ^1.100 / Cursor ^3.0 |

## 2. 安装与编译

```bash
yarn install          # 安装插件主项目依赖

yarn compile          # tsc -p ./ 编译 src -> out/
# postcompile 钩子会自动执行：
#   yarn --cwd ./template-packages/leek-center run build
#   （构建韭菜中心子应用 -> template/leek-center/build/）

yarn watch            # tsc -watch 增量编译，配合调试使用
```

> 子应用构建首次执行会先 `yarn --frozen-lockfile` 安装其自身依赖（`prebuild`，见 [template-packages/leek-center/package.json](../template-packages/leek-center/package.json#L89-L95)）。

## 3. 本地调试（F5）

1. 用 VSCode 打开仓库根目录。
2. `yarn compile`（或保持 `yarn watch`）。
3. 按 **F5** 启动调试（Extension Development Host），插件以 `onStartupFinished` 自动激活。
4. 开发模式标识：启动时 `NODE_ENV=development` 会使 `globalState.isDevelopment = true`，带来两处差异：
   - 「韭菜中心」优先加载 `http://localhost:3030` 的子应用 dev-server（失败自动降级为本地 build 文件，[leekCenterView.ts L104-118](../src/webview/leekCenterView.ts#L104-L118)）；
   - Webview 消息可走 WebSocket(3500) 转发调试（[WVMessageUtils.ts](../src/shared/WVMessageUtils.ts)）。

### 韭菜中心前端热调试

```bash
cd template-packages/leek-center
yarn start            # CRA dev-server，端口 3030
# 配合主项目 yarn watch + F5，即可实现前端改动热更新
```

## 4. 测试

```bash
yarn pretest          # 先执行 lint + compile
yarn test             # node ./out/_test/runTest.js
```

- 测试基于 `@vscode/test-electron`：会下载一个独立的 VSCode 实例加载插件并运行 mocha 套件（[src/_test/runTest.ts](../src/_test/runTest.ts)、[src/_test/suite/](../src/_test/suite)）。
- 无头/CI 环境下如无法下载或启动 VSCode，测试可能失败，可参照 CI（[pr.yml](../.github/workflows/pr.yml)）目前只跑 `yarn pretest`（lint + 编译验证）。

## 5. 代码规范

```bash
yarn lint             # eslint src --fix
```

- prettier（`.prettierrc`）+ eslint（[.eslintrc.json](../.eslintrc.json)）+ editorconfig。
- husky hooks：`pre-commit` 执行 lint，`commit-msg` 执行 commitlint（Angular 规范，[commitlint.config.js](../commitlint.config.js)）。
- 提交信息遵循 conventional commits（`feat:`、`fix:` 等），供 standard-version 生成 CHANGELOG。

## 6. 打包与发布

```bash
yarn package          # vsce package --yarn -o ./  生成 .vsix
yarn deploy           # vsce publish --yarn （需要 marketplace token）
yarn release          # standard-version：按提交记录升版本、生成 CHANGELOG、打 tag
```

- 发布流水线：[.github/workflows/deploy-manually.yml](../.github/workflows/deploy-manually.yml) —— 在 `giscafer` 分支 push 或手动触发（workflow_dispatch）：安装依赖 → `yarn release` 打 tag → 推送 tags → `yarn deploy -p ${{ secrets.VSCE_TOKEN }}` 发布到 Marketplace。
- CI 测试流水线：[pr.yml](../.github/workflows/pr.yml) —— master 的 push/PR 执行 `yarn install && yarn pretest`。
- 打包内容控制：[.vscodeignore](../.vscodeignore) 排除 src、template-packages 源码、demo、测试等；`resources/`、`out/`、`template/`（含子应用 build 产物）会被打入。

## 7. 本地安装 .vsix

```bash
code --install-extension leek-fund-3.24.0.vsix
# 或在 VSCode 扩展面板 "从 VSIX 安装"
```

## 8. 常用运行时配置（调试常用）

| 配置 | 默认 | 说明 |
| --- | --- | --- |
| `leek-fund.interval` | 5000 | 行情轮询间隔（ms），最小 3000 |
| `leek-fund.stocks` / `leek-fund.funds` | 见 package.json | 自选股票代码 / 基金分组（建议界面操作） |
| `leek-fund.statusBarStock` | `["sh000001"]` | 状态栏展示的股票 |
| `leek-fund.flash-news` | false | 开启 OUTPUT 快讯频道 |
| `leek-fund.riseColor / fallColor` | white / #C9AD06 | 涨跌颜色 |
| `leek-fund.labelFormat` | DEFAULT_LABEL_FORMAT | 状态栏/侧栏显示模板 |
| `leek-fund.aiConfig` | `{apiKey, baseUrl, model}` | AI 助手配置（OpenAI 兼容） |
| `leek-fund.aiStockHistoryRange` | 3m | 个股 AI 分析历史区间（1y/6m/3m/1m/1w） |
| `leek-fund.xueqiuCookie` | 空 | 雪球防爬 cookie |

完整清单见 [package.json contributes.configuration](../package.json#L574-L812)。

## 9. 本地端口约定

| 端口 | 服务 | 启动位置 |
| --- | --- | --- |
| 16100+（自动探测） | 东财行情中继代理（选股风向标用） | [proxyService.ts L16](../src/webview/proxyService/proxyService.ts#L16) |
| 18100 | 东财板块资金流数据服务（大盘云图/资金流） | [eastmoney.ts L7](../src/service/eastmoney.ts#L7) |
| 3500 | 开发模式 webview 消息转发 | [WVMessageUtils.ts L14](../src/shared/WVMessageUtils.ts#L14) |
| 3030 | 韭菜中心子应用 dev-server（仅开发） | [leekCenterView.ts L105](../src/webview/leekCenterView.ts#L105) |

## 10. 故障排查速查

| 现象 | 排查点 |
| --- | --- |
| 股票/基金显示“暂无数据” | 网络代理/防火墙；接口是否失效（对照 [05-data-sources.md](05-data-sources.md) 与 [demo/](../demo) 脚本验证） |
| 状态栏不更新 | 闭市时段轮询间隔放大 100 倍为正常行为（[extension.ts L146-149](../src/extension.ts#L146-L149)）；`leek-fund.hideStatusBar*` 配置 |
| 代理服务启动失败提示 | 16100 起端口被占用或权限问题，插件会继续运行但「选股风向标」不可用（[extension.ts L228-233](../src/extension.ts#L228-L233)） |
| 雪球动态 403/无数据 | 配置 `leek-fund.xueqiuCookie`（命令 `leek-fund.setXueqiuCookie`） |
| AI 分析无响应 | 检查 `leek-fund.aiConfig` 三项是否完整（[ai-service.ts L91](../src/webview/leek-center/ai-service.ts#L91)） |
| 韭菜中心白屏 | `template/leek-center/build/index.html` 是否存在（未执行 postcompile） |

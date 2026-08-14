# dsh-mcp-settings

DSH 设置页侧边栏新增 **[MCP]** 选项:可视化各配置来源中的 MCP 服务器,并支持新增(运行时可直接写配置时直接落盘,否则复制 YAML + 打开配置文件)。

- 状态:**已验收**;发布渠道为 **GitHub Releases**(tarball 资产),不发布 npm。
- 对外信息以本 README 为准。

## 安装(使用者)

从 [GitHub Releases](https://github.com/xluomo/dsh-mcp-settings/releases) 下载对应版本的 tarball,然后安装到 profile:

```sh
curl -LO https://github.com/xluomo/dsh-mcp-settings/releases/download/v0.1.0/dsh-mcp-settings-0.1.0.tgz
dsh plugin --profile web add ./dsh-mcp-settings-0.1.0.tgz
```

重启 `dsh web` 后,设置 → 侧边栏出现 **MCP**。

## 功能

- **生效视图**:`ctx.loader.entries()` 过滤 `@deepseek-ai/dsh-mcp-client`,展示合成、`!!js` 已求值的服务器配置与启停状态;env/headers 值脱敏(仅键名)。
- **配置来源**:全局级(profile 用户层 `~/.dsh/profiles/<name>/cordis.patch.yml`)命中行与行号;`--patch` overlay 以说明展示。
- **新增**:表单生成 `insert` YAML;Host 实测可写时直接追加写文件(配置 HMR 热生效),否则 [复制新增配置] + [打开配置]。
- **通道**:Host 以 `webServer` HTTP 路由提供 `/mcp-settings/*`(外部 bundle 无法加入编译期固定的 client remote 集合);Client 用 `fetch` 调用。
- 视觉:完全走 `--dsw-alias-*` 主题变量,与 [设置 → 模型] 设计语言一致(弹层 bg-layer-2、输入框 bg-layer-1、胶囊按钮、语言选择器式下拉)。

## 结构

```
src/
├── index.ts          # Host 入口:webServer HTTP 路由(config/append/open)
├── gateway.ts        # 数据收集:loader 扫描 + profile patch 解析 + 可写性探测 + 追加/打开
└── client/
    ├── index.ts      # Client 入口:settings.section 注册
    ├── http-api.ts   # fetch 通道(fetch /mcp-settings/*)
    └── McpSection.tsx # 设置页组件
package.json          # dsh.bundle + dsh.client 双清单
cordis.patch.yml      # 挂载行
```

## 构建与发布

```sh
pnpm install && pnpm build   # 产出 lib/index.js + lib/client.js
pnpm pack                    # 产出 dsh-mcp-settings-0.1.0.tgz
```

把 `.tgz` 作为 **GitHub Releases** 资产上传(如 `v0.1.0`),使用者按上文从 Releases 下载安装。

依赖说明:运行时 `@deepseek-ai/*` 与 `react` 由 DSH profile 提供(本机 `~/.dsh/profiles/node_modules`);构建仅需 `tsdown`。

## 已知限制

- bundle 层自带的 MCP 行未逐层解析,经 loader 体现在生效视图。
- `--patch` overlay 行无法精确归因(路径不暴露),以说明展示。
- agent preset 与 home 用户层(`~/.dsh/cordis.patch.yml`)按决策不纳入读取。

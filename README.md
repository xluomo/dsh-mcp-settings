# dsh-mcp-settings

DSH 设置页侧边栏新增 **[MCP]** 选项:可视化各配置来源中的 MCP 服务器,并支持新增(运行时可直接写配置时直接落盘,否则复制 YAML + 打开配置文件)。

- 状态:**动态插件原型已验收通过**(mcps-1,11 轮迭代);本仓库为正式发布形态的固化源码,构建链与安装验证是后续 M2 工作(内部开发计划见本地 `plan.md`,不随仓库/包发布)。
- 对外信息以本 README 为准。

## 功能

- **生效视图**:`ctx.loader.entries()` 过滤 `@deepseek-ai/dsh-mcp-client`,展示合成、`!!js` 已求值的服务器配置与启停状态;env/headers 值脱敏(仅键名)。
- **配置来源**:全局级(profile 用户层 `~/.dsh/profiles/<name>/cordis.patch.yml`)命中行与行号;`--patch` overlay 以说明展示。
- **新增**:表单生成 `insert` YAML;Host 实测可写时直接追加写文件(配置 HMR 热生效),否则 [复制新增配置] + [打开配置]。
- 视觉:完全走 `--dsw-alias-*` 主题变量,与 [设置 → 模型] 设计语言一致(弹层 bg-layer-2、输入框 bg-layer-1、胶囊按钮、语言选择器式下拉)。

## 结构

```
src/
├── index.ts          # Host 入口:McpConfigGateway(TypertRemoteService + @Remote)
├── gateway.ts        # 数据收集:loader 扫描 + profile patch 解析 + 可写性探测 + 追加/打开
└── client/
    ├── index.ts      # Client 入口:settings.section 注册
    └── McpSection.tsx # 设置页组件
package.json          # dsh.bundle + dsh.client 双清单
cordis.patch.yml      # 挂载行
```

## 安装(发布后)

```sh
dsh plugin --profile web add dsh-mcp-settings
```

重启 `dsh web` 后,设置 → 侧边栏出现 **MCP**。

## 已知限制

- bundle 层自带的 MCP 行未逐层解析,经 loader 体现在生效视图。
- `--patch` overlay 行无法精确归因(路径不暴露),以说明展示。
- agent preset 与 home 用户层(`~/.dsh/cordis.patch.yml`)按决策不纳入读取。

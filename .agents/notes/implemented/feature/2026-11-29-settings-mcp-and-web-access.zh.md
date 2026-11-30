# Agent Note: MCP 与 Web 访问设置页

状态：已实现

[English](2026-11-29-settings-mcp-and-web-access.md) | 中文

## 问题

Web 界面没有展示 MCP 管理器所持服务器的页面：无法看到某个服务器是否已连接、无法重启重连预算耗尽的服务器，也无法在不动 Host 日志的情况下测试某个条目。修改受管 `servers` 字典只能在 `cordis.patch.yml` 中手工编辑，因为没有客户端页面渲染该 Settings 表单；实验性的「连接器」标签页编辑的是服务器**行**，而不是管理器的字典。对外公告的 URL 与可信主机同样只能通过命令行或 profile patch 修改，因此位于代理之后的部署要改这两项就得编辑 YAML 并重启。

## 决策

`@deepseek-ai/dsh-client-ui-settings-mcp` 注册一个 `settings.section` 条目（`mcp`，order 27）。控制器通过 `ctx.remote.$stream` 跟随管理器的 `watch` 流，把最新的服务器列表与 `mcp-manager` 条目的 Settings 表单合并，提供**重启**、**测试**、启用/停用、添加、编辑与删除。重启与探测调用生成的 Remote 方法；写入是针对 `servers.<name>` 的按路径 Settings 变更。编辑会发送带变更字段的完整生效条目，因此编辑器未显示的 headers、环境变量、OAuth 与预算得以保留。删除仅对 profile 用户层存储的条目出现，因为继承条目只能覆盖或停用，不能删除。

`@deepseek-ai/dsh-client-ui-settings-web-access` 注册另一个条目（`web-access`，order 26）。`web-app.publicUrl` 与 `client-connection.trustedHosts` 现为 volatile，因此该页面的两个 `SettingsFormModel` 卡片写入当前 profile 的 Cordis patch，Loader 把值提交到运行中的引用而不重新挂载。`webApp.getAdvertisedUrl()` 每次使用都读取 `publicUrl`，`HostConnectionService` 接收一个读取函数，并把 `allowsRemoteAuthorities` 暴露为 getter，所以栅栏与二维码登录地址跟随保存生效。authority 语法移入 Connection schema，在持久化前拒绝畸形的 Settings 写入；被拒绝的实时更新只记录日志，并保留此前的列表。

`ConfigFormController.decode` 现在校验结构化克隆。Schemastery 的字典默认值会修改候选值，而快照存储在生产之外会深度冻结状态，因此直接校验存储值会让每个带字典默认值的设置段在开发与测试运行中失效。

## 考虑过的替代方案

**复用「连接器」标签页。** 它是实验性的、在随发行版提供的 profile 中关闭，而且管理的是服务器行而不是管理器的 `servers` 字典，因此既不列出受管服务器，也不编辑其状态。

**继续在 `cordis.patch.yml` 中编辑。** 这正是本改动要消除的状态；它需要手工重载，且没有实时状态。

**改为非 volatile 字段并重载。** 重新挂载会拆除传输层，为一次本可逐请求读取的变更断开所有已连接的浏览器。

**为 `servers` 提供原始 JSON 编辑器。** 它能保留未知字段，但没有校验或结构，比它所替代的 profile patch 更差。

## 后果

挂载管理器的 profile 都能使用 MCP 状态、重启与探测。编辑要求管理器的条目 id 为 `mcp-manager`；重命名该行的 profile 仍显示状态与操作，但没有编辑器。编辑器暴露名称、传输方式、命令或 URL、启用状态；由于它复制生效条目，组合提供的默认值会在第一次编辑后变成用户层覆盖。OAuth 授权仍在 Host 上启动，行只链接到运行中的尝试。

`trustedHosts` 是 Connection 的顶层 volatile 字段，因此其值也会通过同步的客户端 Config 到达 owner 的浏览器。Settings 保存会把该行的命令行或 patch 表达式替换为字面列表。移除某个 authority 会在下一次请求时生效，包括发起该修改的浏览器。

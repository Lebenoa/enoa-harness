---
description: "enoa Web 客户端上的 Web 访问设置页面：对外公告的 HTTP(S) 根地址与可信请求授权，通过 profile 的 Cordis patch 持久化。"
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-settings-web-access

[English](README.md) | 中文

## 概述

**设置 → Web 访问** 用于编辑界面对外公告的地址，以及其 API 接受哪些浏览器 authority。两个控件都先暂存编辑，仅在点击**保存**时写入；写入经 Settings 服务进入当前 profile 的 `cordis.patch.yml`，运行中的 Host 无需重启即应用新值。

## 目录

- [使用此包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)

<a id="use-this-package"></a>
## 使用此包

随发行版提供的 `dsh-web-app` 组合包以 `ui-settings-web-access` 行挂载本包，因此 Web 界面会在设置侧栏列出 **Web 访问**。页面包含两张卡片：

- **对外地址** 写入 `web-runtime.publicUrl`：GUI 打印、打开、导出为 `DSH_WEB_URL`、作为 agent 运行时上下文中的 Web GUI 地址，以及二维码登录使用的公开 HTTP(S) 根。留空即清除覆盖，GUI 重新公告监听地址。取值必须是绝对 `http` 或 `https` URL，Host 会拒绝其他形式。
- **可信主机** 写入 `connection.trustedHosts`：除回环地址和监听器自身绑定地址之外，`/api` 栅栏接受的浏览器请求 authority，形如 `host` 或 `host:port`。多个条目用逗号分隔；留空保存空列表，会移除所有额外授权。回环地址与绑定地址始终被接受。

受管 MCP 服务器请启用实验性 [Connectors](../../experimental/client-ui-connectors/README.zh.md) 组合包。它会在 Plugins 页面添加 Connectors 标签页，用于服务器清单、状态、重启／探测、OAuth 状态和凭据感知编辑。

字段显示生效值，标记 profile 中存在的覆盖，并可通过重置控件恢复继承值。保存只写入发生变化的字段；无效草稿会阻止保存。页面说明启动时打印的 URL 不会变化，因为那行在写入之前已经输出。

<a id="understand-the-implementation"></a>
## 理解实现

浏览器半边注册一个 `settings.section` 条目，并为两个 Host 条目各使用一个来自 `ui-primitives` 的 `SettingsFormModel`。`web-app` 将 `publicUrl` 声明为 volatile，`client-connection` 将 `trustedHosts` 声明为 volatile，并把 authority 校验放在 schema 中，因此 Settings 服务会在持久化前校验完整写入，Loader 会把通过的变更提交到运行中的引用。`webApp` 服务每次使用都读取 `publicUrl`，`HostConnectionService` 每次请求都读取 `trustedHosts`，二者都无需重新挂载；校验失败的实时更新会记录日志，并保留此前的列表。

<a id="further-exploration"></a>
## 进一步探索

- [Web 应用](../../bundle/web-app/README.zh.md) — `publicUrl` 的约定与公开部署。
- [Connection](../../client/connection/README.zh.md) — Host/Origin 信任栅栏与 `trustedHosts`。
- [Settings](../ui-settings/README.zh.md) — 本页面暂存编辑所基于的共享配置表单。

<a id="model-experience"></a>
## 模型体验

间接影响：对外公告的 URL 会作为 Web GUI 地址进入 agent 的运行时上下文。变更影响后续请求的上下文文本，不影响已存储的 Session 内容。

#### KV Cache 影响

公告地址变化会改变后续请求中运行时上下文段落（如果该组合包含它）；同一 Session 中较早的轮次保留其缓存前缀。

<a id="known-limitations-and-deferred-work"></a>
## 已知限制与后续工作


- 监听地址、端口与 TLS 不在此编辑，仍由组合与 `enoa web` flag 决定。
- 启动 URL 行与浏览器自动打开沿用启动时读取的值。

### 开发备注

<details>
<summary>维护者工作背景——点击展开</summary>

无。

</details>

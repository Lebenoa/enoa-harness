---
description: "dsh Web 客户端上的 MCP 设置页面：每个受管 MCP 服务器的实时状态、重启与探测操作，以及 profile 中的服务器条目。"
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-settings-mcp

[English](README.md) | 中文

## 概述

**设置 → MCP** 列出 Host 的 MCP 管理器持有的所有服务器，显示其实时连接状态，并提供**重启**与**测试**。页面还编辑 profile 中的受管 `servers` 条目——添加、修改命令或 URL、启用或停用、删除——写入路径与其他配置页面使用的 Settings 表单相同。状态来自管理器的流，保存后管理器即时协调服务器集合，无需重启 Host。

## 目录

- [使用此包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)

<a id="use-this-package"></a>
## 使用此包

随发行版提供的 `dsh-web-app` 组合包以 `ui-settings-mcp` 行挂载本包，因此 Web 界面会在设置侧栏列出 **MCP**。页面为每个受管服务器显示一行：

- 名称与实时状态——已连接（附工具数）、连接中、重连中（附尝试次数）、等待凭据、等待授权、失败、清理未完成或已停用——以及失败或等待状态给出的原因。
- 一个开关写入条目的 `enabled` 字段。关闭后条目仍在列表中，其工具被卸载；再次打开会重新挂载。
- **重启**重建实例并重置重连预算；**测试**在不触碰在线实例的情况下探测条目，报告公告的工具数或失败原因。
- **编辑**打开该服务器的名称、传输方式、命令或 URL、stdio 参数（每行一个）及启用状态编辑器。**删除**仅对 profile 用户层存储的条目出现，因为继承条目不能删除，只能覆盖或停用。

**添加服务器**以空名称打开同一编辑器。新条目需要名称，以及 `stdio` 的命令或 `streamable HTTP` 的端点 URL；Host 会校验编辑器未显示的 headers、OAuth、模板与预算，并拒绝无法运行的条目。编辑会保留编辑器未暴露的字段。

当管理器在别处启动 OAuth 授权时，该行提供授权页面链接。

<a id="understand-the-implementation"></a>
## 理解实现

浏览器半边注册一个 `settings.section` 条目。控制器通过 `ctx.remote.$stream` 打开管理器的 `watch` 流，保留最新的服务器列表，并在 profile 条目 id `mcp-manager` 下取得管理器的 Settings 表单；状态、profile 中解析后的 `servers` 字典，以及每个条目是否存在于用户层，被合并为一个快照。重启与探测调用管理器生成的 Remote 方法。保存是针对 `servers.<name>` 的按路径 Settings 变更：写入带编辑字段的完整生效条目，因此存储的覆盖仍保留编辑器未显示的 headers、环境变量、OAuth 与预算字段；删除则是该路径的 `unset`。

管理器的 volatile `servers` 字典使这一切无需重启：Settings 持久化到当前 profile 的 Cordis patch，Loader 把新值提交到运行中的引用，管理器随即协调服务器集合。

<a id="further-exploration"></a>
## 进一步探索

- [MCP 管理器](../../mcp/mcp-manager/README.zh.md) — 服务器条目、状态、`watch`、`restart` 与 `probe`。
- [Settings](../ui-settings/README.zh.md) — 配置表单与带修订检查的写入。
- [Remote 网关](../../api/gateway/README.zh.md) — 页面跟随的流。

<a id="model-experience"></a>
## 模型体验

间接影响：添加或启用的服务器会把其工具加入工具目录，删除则撤回。页面本身不增加提示词或工具文本。

#### KV Cache 影响

服务器变化会改变后续请求的工具目录；已在进行的轮次保留启动时的目录。

<a id="known-limitations-and-deferred-work"></a>
## 已知限制与后续工作


- 受管服务器的授权在 Host 上启动，而不是从此页面；该行只链接到运行中的授权。
- 编辑器暴露名称、传输方式、命令或 URL、stdio 参数与启用状态。headers、环境变量、OAuth 与超时仍需编辑 profile patch。
- 页面按 profile 条目 id `mcp-manager` 解析管理器表单；以其他 id 挂载管理器的 profile 会显示状态与操作，但没有编辑器。

### 开发备注

<details>
<summary>维护者工作背景——点击展开</summary>

无。

</details>

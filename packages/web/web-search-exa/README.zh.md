---
description: "ctx.web 的 Exa 网络搜索后端：部署如何通过 Exa 公共 MCP 端点挂载免密钥网络搜索，可选 API Key 提高限额。"
kind: "package-reference"
---

# @deepseek-ai/dsh-web-search-exa

[English](README.md) | 中文

## 概述

有了 `dsh-web-search-exa`，框架可以通过 Exa 公共的 Search MCP 端点执行网络搜索，拿到带高亮摘录的可引用来源，既不依赖任何 DeepSeek 凭据，也无需登录。默认路径免密钥，受 Exa 共享速率限制；可选的 API Key 随同一请求发送以提高限额。在默认 Parallel 提供方之外挂载它，即可多一个可选的免密钥后端；面向模型的 `web_search` 工具位于 `dsh-tool-web`。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

在已加载 web 服务的组合中挂载本提供方；它注册为 `exa` 搜索提供方，即刻就绪 — 无需密钥，无需登录。设置 `EXA_API_KEY` 环境变量或在同名凭据引用下保存密钥，只是提高速率限制；密钥随请求一起发送到 Exa 的 MCP 端点。

### 何时选择它

当一个部署需要向自己的 Parallel 账号计费、而不是由模型提供方计费的网络搜索时选择这个后端：每次搜索一个 HTTP 请求，没有辅助模型调用，凭据可以经凭据存储或启动环境轮换。

### 最小配置

```yaml
- name: '@deepseek-ai/dsh-web'
  config:
    searchProvider: parallel
- name: '@deepseek-ai/dsh-web-search-parallel'
```

| 字段 | 默认值 | 含义 |
|---|---|---|
| `apiKeyEnv` | `EXA_API_KEY` | 可选 Exa API Key 的凭据引用 |

生成的[配置目录](../../../docs/config-catalog.zh.md#deepseek-aidsh-web-search-parallel)是每个受支持字段及其 JSDoc 的穷尽来源。

### 一次搜索返回什么

成功的调用返回一个 `WebSearchResult`，其来源保持后端的顺序：每个 URL 携带可用的标题、作为展示 `snippet` 的第一行高亮、作为面向模型 `summary` 的完整高亮，以及报告提供时的发布日期。seam 会把来源截断到请求的 `maxResults`。

### 失败与恢复

失败抛出带可机器路由 code 的 `WebError`：端点失败、畸形响应体、MCP 层的错误结果以及免密钥端点的共享速率限制（HTTP 429，其消息把配置密钥作为恢复手段）为 `WEB_PROVIDER_ERROR`，取消为 `WEB_ABORTED`。携带密钥的请求从不跟随重定向，因此密钥不会到达另一个 origin。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现细节 — 点击展开</summary>

本节解释提供方背后的设计决策；可观察行为完整覆盖在[使用本包](#use-this-package)中。

### 设计理念

一次请求、一次映射。提供方把搜索查询作为 MCP 工具的 `query` 参数发送，并经共享的凭据辅助函数（`resolveCredentialRef`、`normalizeApiKey`）读取可选密钥，因此已挂载的凭据服务具有权威性，只有其缺席才回退到启动环境。端点以 Server-Sent Events 应答；客户端解析 JSON-RPC 帧，工具的回答要么是结构化 JSON，要么是格式化文本报告，其以 `Title:` 分界的块投影为来源。没有 URL 的块会被跳过而不是让搜索失败；错误消息中除后端自身的失败详情外不含任何响应内容。

### 源码地图

| 文件 | 职责 |
|---|---|
| [`src/index.ts`](src/index.ts) | 插件入口：配置 schema、凭据解析、提供方注册 |
| [`src/provider.ts`](src/provider.ts) | `ExaSearchProvider`：MCP 分发、SSE 解析、文本报告投影、拒绝重定向 |

### 重定向策略

fetch 以 `redirect: 'error'` 运行，因此重定向响应会在联系任何目标之前使搜索失败。这是 web 组对携带凭据的提供方的规则：配置的端点必然收到密钥，其他 origin 永远不会。免密钥路径不发送凭据。

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

当包级约定不够时阅读这些页面。它们从共享词汇延伸到服务、面向模型的工具和设计依据。

- [Web 子系统](../../../docs/subsystems/web.zh.md) — 穷尽的搜索请求/结果词汇与错误 code。
- [Web 包地图](../README.zh.md) — 包家族与各自职责。
- [dsh-web](../web/README.zh.md) — 本提供方注册进的 web 服务。
- [生成的配置目录](../../../docs/config-catalog.zh.md#deepseek-aidsh-web-search-parallel) — 每个受支持配置字段及其源声明。

-----

<a id="model-experience"></a>
## 模型体验

间接地通过 `dsh-tool-web`：它在自己的搜索结果包装下渲染本提供方的来源，端点、密钥与请求形态保持隐藏。失败以其带 code 的消息到达模型。

#### KV Cache 效应

无直接失效；命名消费方拥有任何请求前缀变化。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>


这些限制定义了本提供方何时不安全或不适配。它们是当前的包约束。

- **每次请求一个查询** — seam 的 `query` 就是工具的全部参数；Exa 的其他 MCP 工具（抓取、人物、公司）未暴露。
- **文本报告是非正式契约** — 免密钥工具返回格式化文本而非 JSON，报告版式变化可能丢来源（不会注入来源）；`Title:` 块解析器就是兼容面。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文 — 点击展开</summary>

无。

</details>

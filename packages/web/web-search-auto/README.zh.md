---
description: "ctx.web 的回退链搜索提供方：注册为 `auto` 的一个提供方，按顺序运行部署配置的已注册搜索提供方链。"
kind: "package-reference"
---

# @deepseek-ai/dsh-web-search-auto

[English](README.md) | 中文

## 概述

`dsh-web-search-auto` 注册一个 id 为 `auto` 的搜索提供方，它运行由其他已注册搜索提供方组成的配置链：每次搜索按顺序尝试链上成员，任何失败都会顺延到下一个，因此部署无需自行编写编排即可组合付费提供方与免密钥回退。费用取决于最终应答的成员。基础 bundle 会挂载它，并将 web 服务的 `searchProvider` 固定为 `auto`；`dsh-tool-web` 拥有面向模型的 `web_search` 工具。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

在已加载 web 服务的组合中挂载该提供方；它注册为 `auto` 搜索提供方，基础 bundle 用 `searchProvider: auto` 固定它。提供方立即可选，其就绪状态通过成员按次回答。`chain` 字段以逗号分隔列出按先后尝试的成员 id；随附默认值为 `parallel, exa`，网页搜索设置页在链面板中编辑同一字段。

### 何时选择它

当部署希望网页搜索在某一个后端故障或限流时仍可用时选择本提供方：免密钥提供方在前、付费提供方兜底，或相反。它不是并行分发器——成员逐个运行，一次搜索的速度取决于它需要经过的成员。

### 最小配置

```yaml
- name: '@deepseek-ai/dsh-web'
  config:
    searchProvider: auto
- name: '@deepseek-ai/dsh-web-search-auto'
  config:
    chain: parallel, exa
```

| 字段 | 默认值 | 含义 |
|---|---|---|
| `chain` | `parallel, exa` | 逗号分隔的已注册提供方 id，按顺序尝试；未知名称会跳过并记录警告 |

生成的[配置目录](../../../docs/config-catalog.zh.md#deepseek-aidsh-web-search-auto)是每个受接受字段及其 JSDoc 的穷尽来源。

### 搜索返回什么

第一个成功应答的成员原样提供结果：`auto` 不添加也不改写任何内容，成员的来源、摘要与概要按该成员的文档原样到达模型。注册表中不存在的 id 会跳过并记录警告，解析到不可用成员的 id 与任何其他失败一样顺延链。

### 故障与恢复

成员失败会使链顺延——端点错误、限流、缺少凭据、不可用——因为"该后端现在无法服务"正是下一个成员要回答的问题。调用方自身的取消（`WEB_ABORTED`）从不重试，无论成员是否自行包装：未包装的取消，或成员在调用方信号已中止后才失败，都会以 `WEB_ABORTED` 浮现，且后续成员不再运行。配置的链未点名任何成员时，每次搜索都会警告并以 `no chain member could run` 失败。全部成员失败时，搜索以聚合错误失败，按链顺序列出每次尝试。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部——点击展开</summary>

本节解释提供方背后的设计决策；可观察行为已在[使用本包](#use-this-package)中完整覆盖。

### 设计理念

晚解析，遇错顺延。成员在每次搜索时通过注册表解析，而非注册时解析，因此本提供方之后挂载或卸载的提供方无需修改即可加入或离开链。任何成员失败都会顺延——链只区分调用方自身的取消——跳过永远不会使搜索失败。链不做任何结果映射：第一个成功成员的答案就是搜索的答案。

### 源码映射

| 文件 | 职责 |
|---|---|
| [`src/index.ts`](src/index.ts) | 插件入口：配置 schema、实时链读取、提供方注册 |
| [`src/chain.ts`](src/chain.ts) | `AutoSearchProvider`：按序成员分发、跳过警告、聚合失败 |

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

当包级契约不够时阅读这些页面。它们从共享词汇延伸到服务、面向模型的工具与设计依据。

- [Web 子系统](../../../docs/subsystems/web.zh.md)——穷尽的搜索请求/结果词汇与错误码。
- [Web 包地图](../README.zh.md)——包家族与各自职责。
- [dsh-web](../web/README.zh.md)——本提供方注册进、链读取其注册表的 web 服务。
- [dsh-tool-web](../tool-web/README.zh.md)——面向模型的 `web_search` 工具。
- [生成的配置目录](../../../docs/config-catalog.zh.md#deepseek-aidsh-web-search-auto)——每个受接受字段及其源声明。

-----

<a id="model-experience"></a>
## 模型体验

间接地，通过 `dsh-tool-web`：它在搜索结果包装器下渲染应答成员的来源，链顺序与成员身份保持隐藏。全部失败时，模型看到的是聚合错误的编码消息。

#### KV 缓存影响

无直接失效；命名消费者拥有任何请求前缀变更。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>


这些限制定义了提供方何时不安全或不适用。它们是当前的包约束。

- **双重失败使延迟翻倍**——两次顺序成员请求运行后错误才浮现；链从不并行竞速成员。
- **无跨成员结果**——链返回第一个成功成员的答案；无法跨成员合并或排序结果。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作上下文——点击展开</summary>

无。

</details>

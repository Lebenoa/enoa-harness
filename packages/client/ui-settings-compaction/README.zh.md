---
description: "enoa Web 客户端插件页上的上下文压缩设置页：compaction-basic 命名空间的压力、保留与重试调优。"
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-settings-compaction

[English](README.md) | 中文

## Summary

在侧边栏打开**插件**，在 Official 组中选择**上下文压缩**，即可调优压缩后端何时精简对话历史：压力阈值与预留余量、最近对话原样保留的尾部、摘要输出上限，以及重试次数。页面会暂存输入的内容，仅在保存时写入，为用户覆盖的值加上标记，并提供恢复部署默认值的选项。页面在宿主提供 `compaction-basic` 命名空间期间存在。

## Table of Contents

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [Model Experience](#model-experience)
- [已知限制与搁置工作](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="使用本包"></a>
## 使用本包

Official 组中的**上下文压缩**卡片打开页面。**压力阈值**与**预留余量**决定压缩何时开始；**保留尾部**让最近的对话按比例或绝对 token 预算原样保留；**摘要输出上限**约束辅助摘要请求；**压力重试**与**溢出重试**约束额外的压缩尝试。每个字段渲染其生效值，一旦被覆盖便带有**已覆盖**标记，旁边是**恢复默认**。保存前不会写入任何内容；离开页面会丢弃草稿，空字段保存为重置，不是数字的文本会阻止保存并在字段下方说明。保存无需重新挂载即可在运行中的后端上生效。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部 — 点击展开</summary>

宿主半边是空的 `apply`，其存在仅为了让该包持有 Loader 行，客户端模块系统据此为浏览器半边提供服务。浏览器半边通过 `ctx.configForms.get` 绑定 `compaction-basic` 命名空间，在 `ui-primitives` 的共享 `SettingsFormModel` 之上用 `CompactionCardController` 维护暂存表单，并通过 `ctx.configForms.whileServed` 将 `CompactionCard` 注册进插件页的 `plugins.item` 槽位。页面文案位于本包的 `settings.compaction` 字典中。

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

- [ui-plugin-manager](../ui-plugin-manager/README.zh.md) — 插件页及页面注册的 `plugins.item` 槽位。
- [ui-settings](../ui-settings/README.zh.md) — 设置作用域及页面搭乘的命名空间监听。
- [ui-primitives](../ui-primitives/README.zh.md) — 设置表单模型与页面渲染的字段。
- [compaction-basic](../../compaction/compaction-basic/README.zh.md) — 页面编辑其 `compaction-basic` 命名空间的后端。

-----

<a id="model-experience"></a>
## Model Experience

无；本包是浏览器端设置界面，不注册任何模型表面。

#### KV Cache effect

无；本包既不组装也不发送提供方请求。

## 已知限制与搁置工作

<a id="known-limitations-and-deferred-work"></a>

- **仅顶层策略** — 按模型的 `modelPolicies` 表与 `auto` 开关仍是 cordis.yml 组合层面的关注点，在此没有字段；修改它们会重新加载后端。

<a id="dev-note"></a>
### Dev Note

<details>
<summary>维护者工作上下文 — 点击展开</summary>

无。

</details>

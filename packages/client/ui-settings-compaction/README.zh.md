---
description: "enoa Web 客户端插件页和模型页上的全局与按模型上下文压缩策略设置。"
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-settings-compaction

[English](README.md) | 中文

## 概述

打开**插件**并选择**上下文压缩**，即可编辑全局压力、保留、摘要输出与重试设置。在**设置 → 模型**中打开提供方卡片以编辑精确的按模型覆盖。两个编辑器都只暂存更改，直到保存；失败或无效的草稿会保留并显示，重置会恢复组合默认值。宿主提供 `compaction-basic` 命名空间时页面才会显示。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与搁置工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

Official 组中的**上下文压缩**卡片拥有全局策略。**设置 → 模型**拥有精确的提供方/模型覆盖。展开模型行可编辑压力阈值、预留余量、保留尾部、摘要路由与输出上限或重试次数。空字段继承全局策略。保存会写入该提供方的完整模型策略集；保存失败会保留草稿，单个字段重置仅清除该字段的覆盖。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部 — 点击展开</summary>

浏览器半边在插件卡片和模型提供方卡片扩展之间共享一个 `configForms` 作用域。`CompactionModelPoliciesController` 一次暂存一个提供方，并通过单次变更替换易变的 `modelPolicies` 数组，同时保留其他提供方的组合层与用户层策略行。字段重置会恢复组合层的值；组合层没有该字段时，会从用户覆盖中删除。模型页使用已安装的模型目录和提供方配置文件提供模型 ID 建议；用户也可以直接输入 ID。两个组件通过槽位注册，文案共用本包的 `settings.compaction` 字典。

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
## 模型体验

无；本包是浏览器端设置界面，不注册任何模型表面。

#### KV Cache effect

无；本包既不组装也不发送提供方请求。

## 已知限制与搁置工作

<a id="known-limitations-and-deferred-work"></a>

- **自动压缩开关** — `auto` 仍是 cordis.yml 组合设置，因为修改后端开关会重新加载插件。
- **模型目录建议** — 模型 ID 仅为建议，不会限制配置；后端按精确的提供方和模型组合匹配，也接受当前目录中未列出的 ID。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作上下文 — 点击展开</summary>

无。

</details>

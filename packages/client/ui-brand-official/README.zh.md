---
description: "Enoa Harness 侧栏品牌图形：official 构建显示中性标记与产品名。"
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-brand-official

[English](README.md) | 中文

## 概述

`official` 客户端构建会在侧栏品牌槽位填入中性的 **E** 标记与 **Enoa Harness** 名称。其他构建 profile 保留壳层回退，其标签同样是 Enoa Harness。本包不提供首页吉祥物、Canvas 渲染器或图片资源，也不增加模型请求。

## 目录

- [使用此包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

<a id="use-this-package"></a>
## 使用此包

Web 与 Desktop 组合已挂载本插件。`DSH_CLIENT_BUILD_PROFILE=official` 时注册侧栏标记与名称；其他值保留壳层回退标记与本地构建标签。品牌只影响展示，不改变会话、输入框或 Session 状态。

<a id="understand-the-implementation"></a>
## 理解实现

`src/client/index.ts` 在嵌套的 `ctx.slots.inject()` 中注册 `sidebar.brand.mark` 与 `sidebar.brand.name`，因此无论插件在侧栏声明之前还是之后激活都会显示，并在声明撤销时一起撤回。`src/client/Brand.tsx` 将标记渲染为带尺寸的装饰性 span，将名称渲染为文本；CSS module 类使用主题 token。没有 Canvas、指针处理或资源路由。

<a id="further-exploration"></a>
## 进一步探索

- [侧栏](../ui-sidebar/README.zh.md) — 品牌槽位与其回退标签。
- [主题](../ui-theme/README.zh.md) — 标记与名称使用的 token。

<a id="model-experience"></a>
## 模型体验

无；本包只提供侧栏展示。

#### KV Cache 影响

无；本包不组装也不发送模型请求。

## 已知限制与后续工作

<a id="known-limitations-and-deferred-work"></a>

- 标记只是普通 **E** 字形，并非最终设计；替换它属于 `Brand.tsx` 内的视觉改动。
- 首页装饰被有意移除，因此空白首页没有动画背景。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作背景——点击展开</summary>

无。

</details>

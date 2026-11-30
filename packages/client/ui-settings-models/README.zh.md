---
description: "Enoa Harness Web 客户端的模型设置页：配置部署挂载的提供商、其凭据与模型列表。"
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-settings-models

[English](README.md) | 中文

## 概述

模型设置页用于配置部署所挂载的模型提供商。它把 LLM 提供商目录、Settings 文档与凭据描述合并为一个快照，只列出当前存在的提供商，并允许编辑其密钥、端点、模型与推理等级。Enoa 不内置提供商，也没有引导向导：没有 `llm-pi-ai` 配置的新安装会看到空页面，直到部署或用户添加提供商。

## 目录

- [使用此包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

<a id="use-this-package"></a>
## 使用此包

打开**设置 → 模型**。每一行是一个已注册提供商。可编辑的行显示 API Key 字段、端点、重试策略与模型目录；没有安装目录的路由会说明它提供完整内置目录。**添加提供商**会创建一个自定义 pi-ai 路由，包含提供商 ID、显示名称、API 协议、基础 URL、模型与可选凭据引用。

输入的 API Key 经凭据服务写入，页面从不读回。模型行编辑 `id`、显示名称、上下文窗口、最大输出 token、输入类型，以及适配器支持时的推理等级。`cordis.patch.yml` 中无关字段在编辑后保留。每次写入都按命名空间 schema 校验，被拒绝的写入保留原值。

页面不会凭空创建提供商行：部署组合 `llm-pi-ai`（或自己的适配器）并提供提供商配置。会话使用的选择来自模型选择器或 `agent-default-model` 条目，而不是此页面的布局。

<a id="understand-the-implementation"></a>
## 理解实现

`ModelsSection` 注册 `settings.section` 条目（`models`，order 10）。`ModelsSettingsStore` 从 `ctx.configForms`、`ctx.remote.llm` 与凭据 describe 读取推导一个快照，并在设置、凭据、适配器失效以及 `connection/reset` 时刷新。`ProviderEditor` 按提供商暂存编辑，经共享配置表单写入；提供商卡片可通过 `settings.models.provider-card` 与 footer 条目扩展。页面不含厂商专属卡片或引导步骤。

<a id="further-exploration"></a>
## 进一步探索

- [LLM](../../llm/llm/README.zh.md) — 提供商目录与适配器约定。
- [pi-ai](../../llm/llm-pi-ai/README.zh.md) — 本页面配置的多提供商适配器。
- [Settings](../ui-settings/README.zh.md) — 共享配置表单。
- [Credentials](../../credentials/README.zh.md) — 只写密钥的边界。

<a id="model-experience"></a>
## 模型体验

无；本包是浏览器设置界面，不注册提示词、工具或 Session 事件。

#### KV Cache 影响

无；页面改变提供商配置，本身不改变请求内容。默认模型变化会经模型选择器影响后续请求。

## 已知限制与后续工作

<a id="known-limitations-and-deferred-work"></a>

- Enoa 不内置提供商，因此在部署组合适配器与配置之前页面为空。
- 没有编辑器的提供商高级字段仍需在 `cordis.patch.yml` 中配置。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作背景——点击展开</summary>

无。

</details>

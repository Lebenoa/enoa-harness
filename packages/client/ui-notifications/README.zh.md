---
description: "回复完成或等待确认时发送原生浏览器通知与合成提示音，可在通用设置中逐项开关。"
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-notifications

[English](README.md) | 中文

## 概述

在 Agent 完成回复或等待回答时提醒用户，即使当前标签页在后台。两个独立渠道：原生浏览器通知，以及一段合成的短提示音。设置 → 通用 → 通知 提供每个渠道、每种事件以及“仅后台”的开关；选择保存在宿主设置文档中，因此同一宿主的每个浏览器共享这些设置。

## 目录

- [使用此包](#use-this-package)
- [了解实现](#understand-the-implementation)
- [延伸阅读](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与待办](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用此包

将这一行挂载到 Web profile，与其他客户端插件并列。它是一个双端插件：宿主入口声明持久化字段，`/client` 入口注册设置行与通知引擎。

```yaml
- id: ui-notifications
  name: '@deepseek-ai/dsh-client-ui-notifications'
```

条目 id 同时是设置命名空间。修改默认值的补丁必须保留该 id，因为客户端通过 `ctx.configForms.get('ui-notifications')` 读取。

| 字段 | 默认值 | 含义 |
|---|---|---|
| `desktop` | `false` | 显示原生浏览器通知 |
| sound | alse | 播放提示音 |
| olume | 100 | 提示音响度，0–100 的百分比 |
| `backgroundOnly` | `true` | 此窗口可见且在前台时不提醒 |
| `onComplete` | `true` | 一轮回复结束时提醒 |
| `onAttention` | `true` | 等待批准、回答问题或确认计划时提醒 |

两个渠道默认关闭，事件类型默认开启。打开渠道是唯一的必要步骤，但桌面通知还需要浏览器授权：在浏览器尚未决定时，设置行提供 **允许通知** 按钮，由该次点击发起授权请求。

### 触发条件

引擎跟踪会话状态表。运行中的轮次停止运行会产生“完成”通知（宿主观察到错误时为“失败”）；会话出现待处理的批准、问题或计划审阅时产生“需要你操作”。同一次变化中每个会话最多产生一条通知，且“需要你操作”优先于同时到达的“完成”。页面加载后的第一份快照仅用于建立基线，因此打开应用不会提示历史消息。子代理运行保持静默。

<a id="understand-the-implementation"></a>
## 了解实现

<details>
<summary>实现细节 — 点击展开</summary>

[`apply`](src/client/index.ts) 注册 `settings.notifications` 词典，通过 `ctx.configForms` 解析宿主表单，并订阅 `ctx.uiSession.sessionStatus`。行状态把表单快照与当前浏览器权限镜像到声明式槽位存储；写入通过 `ConfigForm.set` 完成，写入进行中时开关被禁用。

[`installNotifier`](src/client/notifier.ts) 负责转换策略并保留上一份状态快照，[`deriveEvents`](src/client/events.ts) 以纯函数推导转换本身。[`desktop.ts`](src/client/desktop.ts) 封装 Notification API，包括缺少该 API 与被拒绝的情形；[`sound.ts`](src/client/sound.ts) 通过 WebAudio 合成两个定时正弦音，因此此包不附带音频资源。

</details>

-----

<a id="further-exploration"></a>
## 延伸阅读

- [会话状态](../ui-session-status/README.zh.md) — 本插件跟踪的运行、待处理交互与完成事实。
- [设置](../../settings/settings/README.zh.md) — volatile 字段、表单与持久化。
- [本地化](../locale/README.zh.md) — 命名空间词典与 `t` 座位。

<a id="model-experience"></a>
## 模型体验

无；通知只读取会话状态，不增加模型输入。

#### KV Cache 影响

无；此插件不改变任何请求。

## 已知限制与待办

<a id="known-limitations-and-deferred-work"></a>

- Notification API 需要安全上下文：HTTPS 源或回环地址。明文 HTTP 的局域网源会报告 `unsupported`，只保留提示音。提示音仍需页面内的一次用户手势后浏览器才允许播放，任何设置写入或试听都满足这一条件。
- 权限按源划分，因此 HTTPS 代理与明文 HTTP 局域网地址各自保留授权。
- 点击通知只会聚焦此窗口，不会切换到产生它的会话。
- 通知按状态变化产生，而非按消息，因此立即继续的排队轮次不会产生第二条通知。
- 音量控制只缩放合成的提示音；桌面通知自身的响度跟随操作系统。
- 完成提醒与侧栏共享宿主阅读记录，因此在别处已确认的完成可能不再产生通知。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作上下文 — 点击展开</summary>

无。

</details>

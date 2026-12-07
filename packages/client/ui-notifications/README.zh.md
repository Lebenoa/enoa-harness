---
description: "回复完成或等待确认时发送原生浏览器通知与可选提示音——合成的预设音色或浏览器保存的音频文件——在专属的通知设置页中逐项开关。"
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-notifications

[English](README.md) | 中文

## 概述

在 Agent 完成回复或等待回答时提醒用户，即使当前标签页在后台。两个独立渠道：原生浏览器通知，以及一段简短的提示音。设置导航中的「通知」页提供每个渠道、每种事件、“仅后台”的开关，以及提示音选择：四个合成的预设音色，或一个由浏览器保存的音频文件。开关、事件类型与所选音色保存在宿主设置文档中，因此同一宿主的每个浏览器共享这些设置；自定义音频文件只属于选择它的那个浏览器。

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
| `sound` | `false` | 播放提示音 |
| `soundId` | `chime` | `chime`、`bell`、`ping`、`pulse` 或 `custom` |
| `volume` | `100` | 提示音响度，0–200 的百分比；超过 100 即放大 |
| `backgroundOnly` | `true` | 此窗口可见且在前台时不提醒 |
| `onComplete` | `true` | 一轮回复结束时提醒 |
| `onAttention` | `true` | 等待批准、回答问题或确认计划时提醒 |

两个渠道默认关闭，事件类型默认开启。打开渠道是唯一的必要步骤，但桌面通知还需要浏览器授权：在浏览器尚未决定时，设置行提供 **允许通知** 按钮，由该次点击发起授权请求。

四个内置音色由定时音调合成，因此此包不附带音频资源。选择 **自定义文件** 会显示文件选择器，接受不超过 512 KB 的音频文件；浏览器保存该文件、立即试听，并在之后每次通知时播放。选择音色时也会试听，而 **试听** 按钮即使在提示音渠道关闭时仍会播放当前音色。音量滑块最大为 200%：超过 100% 会放大输出增益，对预设音色和自定义文件同样生效。

### 触发条件

引擎跟踪会话状态表。运行中的轮次停止运行会产生“完成”通知（宿主观察到错误时为“失败”）；会话出现待处理的批准、问题或计划审阅时产生“需要你操作”。同一次变化中每个会话最多产生一条通知，且“需要你操作”优先于同时到达的“完成”。页面加载后的第一份快照仅用于建立基线，因此打开应用不会提示历史消息。子代理运行保持静默。

<a id="understand-the-implementation"></a>
## 了解实现

<details>
<summary>实现细节 — 点击展开</summary>

[`apply`](src/client/index.ts) 注册 `settings.notifications` 词典，通过 `ctx.configForms` 解析宿主表单，并订阅 `ctx.uiSession.sessionStatus`。行状态把表单快照与当前浏览器权限镜像到声明式槽位存储；写入通过 `ConfigForm.set` 完成，写入进行中时开关被禁用。

[`installNotifier`](src/client/notifier.ts) 负责转换策略并保留上一份状态快照，[`deriveEvents`](src/client/events.ts) 以纯函数推导转换本身。[`desktop.ts`](src/client/desktop.ts) 封装 Notification API，包括缺少该 API 与被拒绝的情形：桌面浏览器创建标签页通知，而移动浏览器（构造函数必然被拒绝）回退到 Web 应用随附的 `/sw.js` 惰性 Service Worker，通过 `ServiceWorkerRegistration.showNotification` 显示。该 Worker 完全惰性（绝不拦截 fetch，因此不引入缓存或离线行为），只在第一次移动端通知时注册。[`sound.ts`](src/client/sound.ts) 通过 WebAudio 合成预设音色表，并通过同一个 AudioContext 与同一个输出增益级播放解码后的已存文件，音量就作用在该增益级上。[`custom-sound.ts`](src/client/custom-sound.ts) 校验所选文件、把它保存在带版本号的浏览器存储键下。当选中的音色是 `custom` 而此浏览器没有可用文件时，播放回退到轻铃而不是保持静默。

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

- Notification API 需要安全上下文：HTTPS 源或回环地址。明文 HTTP 的局域网源会报告 `unsupported`，只保留提示音渠道。任何提示音仍需页面内的一次用户手势后浏览器才允许播放，任何设置写入或试听都满足这一条件。
- 移动浏览器无法从标签页创建 `Notification`：Android Chrome 会直接拒绝该构造函数。在这类浏览器上，本包改为通过 `/sw.js` Service Worker 显示通知——该 Worker 由 Web 应用以惰性方式随附（绝不拦截 fetch，因此不引入缓存或离线行为），只在第一次移动端通知时注册。首次显示可能需要约一秒钟等待 Worker 激活。iOS Safari 只为已安装到主屏幕的应用显示此类通知，因此普通 iOS 标签页仍保持静默。
- 权限按源划分，因此 HTTPS 代理与明文 HTTP 局域网地址各自保留授权。
- 点击通知只会聚焦此窗口，不会切换到产生它的会话。
- 通知按状态变化产生，而非按消息，因此立即继续的排队轮次不会产生第二条通知。
- 音量控制只缩放本插件自己的提示音；桌面通知自身的响度跟随操作系统。
- 超过 100% 属于放大，因此本身响亮的文件或已经很响的输出可能削波。滑块是响度偏好，不保证峰值不失真。
- 自定义音频文件保存在选择它的浏览器的存储中，而所选音色保存在宿主设置文档中。同一宿主的其他浏览器会读到 `custom` 却无文件可播，因此在当地选择文件之前会回退到轻铃。
- 完成提醒与侧栏共享宿主阅读记录，因此在别处已确认的完成可能不再产生通知。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作上下文 — 点击展开</summary>

无。

</details>

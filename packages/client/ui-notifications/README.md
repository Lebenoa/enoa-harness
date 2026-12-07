---
description: "Native browser notifications and a selectable notification sound — a synthesized preset or a file the browser keeps — for finished replies and pending approvals, with a dedicated Notifications settings page."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-notifications

English | [中文](README.zh.md)

## Summary

Tell the user when the agent finishes a reply or waits for an answer, even when this tab is in the background. Two independent channels exist: a native browser notification and a short notification sound. The settings navigation's Notifications page carries one switch per channel and event kind, a background-only switch, and the sound choice: four synthesized presets or a file this browser keeps. Every switch, event kind, and selected sound persists in the Host settings document, so browsers of one Host share them; a custom audio file stays local to the browser that picked it.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Mount the row in the Web profile beside the other Client plugins. The package is a two-face plugin: its Host entry declares the persisted fields, and its `/client` entry registers the Settings row and the notification engine.

```yaml
- id: ui-notifications
  name: '@deepseek-ai/dsh-client-ui-notifications'
```

The entry id is also the settings namespace. A patch that changes a default must keep the id, because the Client reads `ctx.configForms.get('ui-notifications')`.

| Field | Default | Meaning |
|---|---|---|
| `desktop` | `false` | Show a native browser notification |
| `sound` | `false` | Play a notification sound |
| `soundId` | `chime` | `chime`, `bell`, `ping`, `pulse`, or `custom` |
| `volume` | `100` | Sound loudness as a percent from 0 to 200; above 100 amplifies |
| `backgroundOnly` | `true` | Stay quiet while this window is visible and focused |
| `onComplete` | `true` | Notify when a reply turn ends |
| `onAttention` | `true` | Notify when an approval, question, or plan review waits for the user |

Both channels ship off; each event kind ships on. Turning a channel on is the only step needed, except that desktop notifications also need browser permission: while the browser has not decided, the row offers **Allow notifications**, which requests permission from that click.

The four built-in sounds are synthesized from scheduled tones, so the package ships no audio asset. Choosing **Custom file** reveals a picker for an audio file up to 512 KB; the browser keeps that file, auditions it immediately, and plays it for every later notification. Selecting a sound also auditions it, and **Preview** plays the selected sound even while the sound channel is off. The volume slider runs to 200 percent: values above 100 amplify the output stage, which applies to the presets and to a custom file alike.

### What raises a notification

The engine follows the Session status table. A turn that stops running raises a completion (or, when the Host observed an error, a failure); a Session that gains a pending approval, question, or plan review raises an attention notification. One Session raises at most one notification per change, and attention outranks a completion that arrives in the same update. The first snapshot after a page load only establishes the baseline, so opening the app never announces history. Subagent runs stay silent.

## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

[`apply`](src/client/index.ts) registers the `settings.notifications` dictionaries, resolves the Host form through `ctx.configForms`, and subscribes to `ctx.uiSession.sessionStatus`. Row state mirrors the form snapshot plus the current browser permission into a declared slot store; writes go through `ConfigForm.set`, and the row disables its switches while one is in flight.

[`installNotifier`](src/client/notifier.ts) owns the transition policy and retains the previous status snapshot, while [`deriveEvents`](src/client/events.ts) derives the transitions themselves as a pure function. [`desktop.ts`](src/client/desktop.ts) wraps the Notification API, including the missing-API and refusal paths: desktop browsers get a tab notification, and mobile browsers, which always refuse the constructor, fall back to the inert service worker the Web app ships at `/sw.js` through `ServiceWorkerRegistration.showNotification`, registered lazily on the first mobile notification. [`sound.ts`](src/client/sound.ts) synthesizes the preset table and plays a decoded stored file, both through one WebAudio context and one output gain stage that carries the volume. [`custom-sound.ts`](src/client/custom-sound.ts) validates a picked file and keeps it in browser storage under a versioned key. When the selected sound is `custom` and this browser keeps no usable file, playback falls back to the chime instead of staying silent.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [Session status](../ui-session-status/README.md) — the running, pending-interaction, and completion facts this plugin follows.
- [Settings](../../settings/settings/README.md) — volatile fields, forms, and persistence.
- [Locale](../locale/README.md) — namespace dictionaries and the `t` seat.

<a id="model-experience"></a>
## Model Experience

None, as the channels and their Settings row read Session status and construct no model input.

#### KV Cache effect

None; the plugin changes no request.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- The Notification API needs a secure context: an HTTPS origin or a loopback address. A plain-HTTP LAN origin reports `unsupported` and keeps only the sound channel. Any sound still requires one user gesture in the page before the browser lets audio start, which any settings write or preview supplies.
- Mobile browsers cannot create a `Notification` from a tab: Android Chrome refuses the constructor outright. On such a browser the package displays through the `/sw.js` service worker instead, which the Web app serves inert (it never intercepts fetch, so it adds no caching or offline behavior) and registers only on the first mobile notification. The first show may take about a second while the worker activates. iOS Safari displays such notifications only for installed home-screen apps, so a plain iOS tab stays silent.
- Permission belongs to the origin, so an HTTPS proxy and a plain-HTTP LAN address keep separate grants.
- Clicking a notification focuses this window; it does not select the Session that raised it.
- A notification is raised per status change, not per message, so a queued turn that continues immediately does not raise a second one.
- The volume control scales this package's own sound only; a desktop notification's own loudness follows the operating system.
- Values above 100 percent amplify, so a loud file or an already loud output can clip. The slider is a loudness preference, not a guarantee of undistorted peaks.
- The custom audio file lives in the browser storage of the browser that picked it, while the selected sound persists in the Host settings document. Another browser of the same Host therefore reads `custom` but has no file to play, and falls back to the chime until a file is picked there.
- Completion reminders share the Host reading records with the sidebar, so a completion the user already acknowledged elsewhere may not raise a notification.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>

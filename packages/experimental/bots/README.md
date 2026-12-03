---
description: "Persistent bot teammates: a registry, per-bot instruction and memory files, and the panel routes that create and inspect them."
kind: "package-reference"
---

# @deepseek-ai/dsh-bots

## Summary

A bot is a named teammate that outlives the chat it was created in. Each bot owns a home directory holding `BOT.md` (standing instructions) and `MEMORY.md` (what a person chose to keep), and `bots.json` records every home so a later session finds it. This package owns the registry, the files, and the four routes the **Bots** panel calls; creation is user-facing only, so it registers no model-facing tools.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

-----

<a id="use-this-package"></a>
## Use this package

Mount the plugin beside a Web server; the browser half ships in the same package:

```yaml
- name: '@deepseek-ai/dsh-bots'
```

| Route | Effect |
|---|---|
| `GET /bots/api/bots` | Lists bots with role and last change |
| `GET /bots/api/options` | The computer and agent a new bot can start from |
| `POST /bots/api/create` | Registers a bot and scaffolds its home; the only way a bot appears |
| `GET /bots/api/bot?name=` | Reads one bot's `BOT.md` and `MEMORY.md` |
| `POST /bots/api/remember` | Appends one durable note to a bot's memory |
| `POST /bots/api/chat` | Opens (or resumes) the session the bot chats in, seeded with its two files |
| `POST /bots/api/send` | Delivers one message and returns `accepted`; the page then re-reads the transcript |

All five require an authenticated peer. Creating is refused for a duplicate name, and a note that would push `MEMORY.md` past `maxMemoryChars` is refused rather than truncated.

| Config key | Default | Meaning |
|---|---|---|
| `dataDir` | `<home>/bots` | Registry and bot homes |
| `provider` / `model` | profile default | Route a bot session runs on; a fresh agent with no route cannot start a turn |
| `maxMemoryChars` | `4000` | Largest accepted `MEMORY.md` |

The browser half contributes a sidebar navigation entry, one panel keyed `bots`, and the rows above the workspace region, under a **Bots** group header that collapses and remembers the choice per browser. The panel is a two-column page: the registry on the left, the open bot's `BOT.md` and `MEMORY.md` on the right. Creating happens in a **New bot** dialog: the name as the dialog's heading, a description of what the bot is and does, and the computer and agent its runs start from. The chosen ids are stored on the record as `computer` and `agent`, so a bot keeps them across reloads; a record written before those choices existed stays valid without them.

## Understand the implementation

`BotsService` owns the registry and the files. Every mutation runs through one queue: a read-modify-write that interleaved with another would lose a bot record or a memory note. The registry is parsed with a schema, so a corrupt `bots.json` fails loudly instead of reading as an empty registry and overwriting the user's data on the next create.

## Model Experience

None, as this package registers no tools and adds no prompt section.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

- The panel lists bots and their two files; rooms, delegated runs, and a per-bot token total are not part of this package.
- The chat page reads history from the session and renders it; the composer posts to `/bots/api/send`, which accepts the message and returns before the turn ends. The page then re-reads the transcript until the bot's line appears.
- A Host that predates these routes answers a new path with an empty 404; the panel now reports the status instead of a parser message.
- The dialog offers one computer (this Host) and one agent (the default composition); picking among several needs a Host that reports them.
- A bot has no avatar image and no template: the dialog shows a generated initial, and a new bot starts from the scaffolded `BOT.md`.
- Creating and remembering are the only writes; removing a bot and editing `BOT.md` from the panel are deferred.
- A bot is reachable only through the panel. Nothing in the agent loop reads `BOT.md` yet.

### Dev Note

The four routes exist because the browser cannot read the harness home. Putting the registry behind the Host's Web server keeps one implementation of each write, and the panel stays a viewer over that surface rather than a second source of truth.

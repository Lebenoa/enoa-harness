# Bots

English | [中文](bots.zh.md)

A bot is a named teammate that outlives the chat it was created in. [`@deepseek-ai/dsh-bots`](../../packages/experimental/bots/README.md) owns the registry, each bot's home files, and the routes that power the **Bots** panel; creation is user-facing only, so the package registers no model-facing tools. The browser half ships in the same bundle and contributes a sidebar entry, one panel keyed `bots`, and its rows above the workspace region under a group header that collapses per browser.

## Bot identity and homes

A bot appears only through `POST /bots/api/create`, which refuses a duplicate name and scaffolds the bot's home: `BOT.md` holds its standing instructions, `MEMORY.md` holds what a person chose to keep (a note that would push it past `maxMemoryChars` is refused rather than truncated), and `bots.json` records every home so a later session finds it. The chosen computer and agent ids are stored on the record as `computer` and `agent`, so a bot keeps them across reloads; a record written before those choices existed stays valid without them.

`BotsService` owns the registry and the files, rooted at `dataDir` (default `<home>/bots`). Every mutation runs through one queue: a read-modify-write that interleaved with another would lose a bot record or a memory note. The registry is parsed with a schema, so a corrupt `bots.json` fails loudly instead of reading as an empty registry and overwriting the user's data on the next create. A bot session runs on the configured `provider`/`model` route; a fresh agent without a route cannot start a turn.

## Panel routes

The four routes mount only where a Web server can carry them, and all of them require an authenticated peer:

| Route | Effect |
|---|---|
| `GET /bots/api/bots` | Lists bots with role and last change |
| `GET /bots/api/options` | The computer and agent a new bot can start from |
| `POST /bots/api/create` | Registers a bot and scaffolds its home |
| `GET /bots/api/bot?name=` | Reads one bot's `BOT.md` and `MEMORY.md` |
| `POST /bots/api/remember` | Appends one durable note to a bot's memory |
| `POST /bots/api/chat` | Opens (or resumes) the session the bot chats in, seeded with its two files |
| `POST /bots/api/send` | Delivers one message and returns `accepted`; the page then re-reads the transcript |

The panel is a two-column page: the registry on the left, the open bot's `BOT.md` and `MEMORY.md` on the right. Creating happens in a **New bot** dialog — the name as the dialog's heading, a description of what the bot is and does, and the computer and agent its runs start from.

## Chat surface

The chat page reads history from the Session and renders it; the composer posts to `/bots/api/send`, which accepts the message and returns before the turn ends. The page then re-reads the transcript until the bot's line appears. A Host that predates these routes answers a new path with an empty 404; the panel reports the status instead of a parser message.

## Known limitations

The panel lists bots and their two files; rooms, delegated runs, and a per-bot token total are not part of this package. Removing a bot and editing `BOT.md` from the panel are deferred. A bot is reachable only through the panel: nothing in the agent loop reads `BOT.md` yet.

Source: [`packages/experimental/bots/src/index.ts`](../../packages/experimental/bots/src/index.ts)

## Cordis API

<!-- BEGIN GENERATED cordis-surface (gen-cordis-catalog.ts) — do not edit between markers -->

<a id="cordis-surface"></a>

## Cordis API

Generated from source by `scripts/gen-cordis-catalog.ts` (verified fresh by `pnpm run verify-cordis-catalog` in doc-sync; regenerate with `pnpm run gen-cordis-catalog`) — the language sides differ only in locale-specific paired document paths. Signature blocks use a `ts cordis-catalog` fence and keep the original source JSDoc; dispatch modes are defined in the [primer](../cordis-primer.md#dispatch-modes), and the framework-inherited `ctx` API lives in [cordis-api/inherited.md](../cordis-api/inherited.md).

<a id="ctxbots--botsservice"></a>

### `ctx.bots` — `BotsService`

Owns the registry and the files behind each bot home.

Mutations queue behind one another: a read-modify-write that interleaved with another would lose a bot or a memory note.

```ts cordis-catalog
/**
 * Load every registered bot.
 * @returns records in creation order.
 */
async list(): Promise<BotRecord[]>

/**
 * Find one bot by slug.
 * @param key - slug.
 * @returns the record.
 */
async find(key: string): Promise<BotRecord>

/**
 * The choices the panel offers when a bot is created.
 * @returns one computer (this Host) and one agent (the composition runs start from).
 */
options(): { computers: BotOption[]; agents: BotOption[] }

/**
 * Register a bot and scaffold its home.
 * @param request - name, role, and the chosen computer and agent.
 * @returns the stored record.
 */
async create(request: { name: string role: string computer?: BotOption | undefined agent?: BotOption | undefined }): Promise<BotRecord>

/**
 * Open the session a bot chats in, creating it on first use.
 *
 * The session mounts the profile's agent preset and carries the bot's
 * `BOT.md` and `MEMORY.md` as prompt sections, so every reply starts from the
 * bot's own instructions. The session id is remembered on the record, so a
 * later open resumes the same conversation, and the handle is held here so
 * the agent is not collected between requests.
 * @param key - bot slug.
 * @returns the session to chat in.
 */
async openChat(key: string): Promise<{ sessionId: SessionId }>

/**
 * Dispose every agent this service opened.
 * @returns resolves once all are released.
 */
async dispose(): Promise<void>

/**
 * Read the exchange so far, as the chat page renders it.
 *
 * Only the text the two parties wrote is returned: system, developer and tool
 * traffic stay in the session log.
 * @param key - bot slug.
 * @returns the messages in log order, empty before the first open.
 */
async messages(key: string): Promise<{ messages: ChatMessage[] }>

/**
 * Send one message to a bot and wait for its answer.
 *
 * The prompt goes through the session controller, the same path the chat
 * composer uses, so the turn is an ordinary one. The answer is the last
 * `assistant/message` that lands after the prompt.
 * @param key - bot slug.
 * @param text - message body.
 * @returns the assistant answer.
 */
async send(key: string, text: string): Promise<{ accepted: true }>

/**
 * Read one bot's standing instructions and memory.
 * @param key - slug.
 * @returns the record with both files' contents.
 */
async read(key: string): Promise<{ record: BotRecord; identity: string; memory: string }>

/**
 * Append one durable note to a bot's memory.
 * @param key - slug.
 * @param note - note text.
 * @returns the record and the resulting file length.
 */
async remember(key: string, note: string): Promise<{ record: BotRecord; memoryChars: number }>
```

Types: [SessionId](core.md)

Source: [`packages/experimental/bots/src/index.ts`](../../packages/experimental/bots/src/index.ts)
<!-- END GENERATED cordis-surface -->
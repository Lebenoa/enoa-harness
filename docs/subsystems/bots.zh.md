# Bots

[English](bots.md) | 中文

机器人（bot）是比创建它的会话更持久的命名队友。[`@deepseek-ai/dsh-bots`](../../packages/experimental/bots/README.md) 拥有注册表、每个机器人的家目录文件，以及驱动 **Bots** 面板的路由；创建仅面向用户，因此本包不注册任何模型可见的工具。浏览器一半随同包发布，贡献一个侧边栏入口、一个以 `bots` 为键的面板，以及工作区区域上方的行，分组标题可按浏览器折叠记忆选择。

## 机器人身份与家目录

机器人只能通过 `POST /bots/api/create` 出现：重复名称会被拒绝，并搭建机器人的家目录——`BOT.md` 存放其固定指令，`MEMORY.md` 存放用户选择保留的内容（会让它超过 `maxMemoryChars` 的笔记会被拒绝而不是截断），`bots.json` 记录每个家目录，使后续会话能找到它。选择的 computer 与 agent id 会作为 `computer` 和 `agent` 存储在记录上，因此机器人跨重载保留它们；在这些选项出现之前写入的记录没有它们也仍然有效。

`BotsService` 拥有注册表与文件，根目录为 `dataDir`（默认 `<home>/bots`）。每次变更都经过同一队列：与另一个读-改-写交错会丢失机器人记录或记忆笔记。注册表用 schema 解析，因此损坏的 `bots.json` 会大声失败，而不是读作空注册表并在下次创建时覆盖用户数据。机器人会话按配置的 `provider`/`model` 路由运行；没有路由的全新 agent 无法开始一轮对话。

## 面板路由

四条路由只在存在 Web 服务器时挂载，且都要求经过认证的 peer：

| 路由 | 作用 |
|---|---|
| `GET /bots/api/bots` | 列出机器人及其角色与最后变更 |
| `GET /bots/api/options` | 新机器人可用的 computer 与 agent |
| `POST /bots/api/create` | 注册机器人并搭建其家目录 |
| `GET /bots/api/bot?name=` | 读取某个机器人的 `BOT.md` 与 `MEMORY.md` |
| `POST /bots/api/remember` | 向机器人的记忆追加一条持久笔记 |
| `POST /bots/api/chat` | 打开（或恢复）机器人对话所在的会话，并注入这两个文件 |
| `POST /bots/api/send` | 投递一条消息并返回 `accepted`；页面随后重新读取记录 |

面板是两栏页面：左侧为注册表，右侧为打开机器人的 `BOT.md` 与 `MEMORY.md`。创建发生在 **New bot** 对话框中——对话框标题为名称，描述机器人的身份与职责，以及它运行的 computer 与 agent。

## 聊天界面

聊天页面从会话读取历史并渲染；编辑器向 `/bots/api/send` 投递，该路由在接受消息后、本轮结束前即返回。页面随后重新读取记录，直到出现机器人的回复。先于这些路由的 Host 会以空 404 回答新路径；面板报告状态，而不是解析器消息。

## 已知限制

面板列出机器人与它们的两个文件；房间、委派运行与每个机器人的 token 总量不属于本包。从面板删除机器人与编辑 `BOT.md` 尚未实现。机器人只能通过面板访问：agent 循环目前还不读取 `BOT.md`。

来源：[`packages/experimental/bots/src/index.ts`](../../packages/experimental/bots/src/index.ts)

## Cordis API

<!-- BEGIN GENERATED cordis-surface (gen-cordis-catalog.ts) — do not edit between markers -->

<a id="cordis-surface"></a>

## Cordis API

Generated from source by `scripts/gen-cordis-catalog.ts` (verified fresh by `pnpm run verify-cordis-catalog` in doc-sync; regenerate with `pnpm run gen-cordis-catalog`) — the language sides differ only in locale-specific paired document paths. Signature blocks use a `ts cordis-catalog` fence and keep the original source JSDoc; dispatch modes are defined in the [primer](../cordis-primer.zh.md#dispatch-modes), and the framework-inherited `ctx` API lives in [cordis-api/inherited.md](../cordis-api/inherited.md).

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

Types: [SessionId](core.zh.md)

Source: [`packages/experimental/bots/src/index.ts`](../../packages/experimental/bots/src/index.ts)
<!-- END GENERATED cordis-surface -->
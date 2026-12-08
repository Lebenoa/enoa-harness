# Fork changes

Enoa Harness is a fork of [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) that runs one personal deployment with its own identity, provider setup, and local-first defaults while following upstream's architecture. This document records every fork-specific change in one place: what diverges from upstream, why it diverges, and what a contributor must know before touching the affected surface. The [root README](README.md) summarizes these changes; this file is the detailed reference. Update it in the same change that introduces or removes a fork divergence.

## Direction

The fork is provider-agnostic by goal: shipped profiles drop the DeepSeek account and model rows, no default model is selected until one is configured, and no flow depends on a DeepSeek identity. It keeps no DeepSeek community channels and publishes no npm package. Everything not listed here tracks upstream's architecture and implementation, including the plugin model, the Session format, and the generated catalogs.

## Product identity

The Enoa name and character artwork replace the DeepSeek whale in the UI mark, favicon, PWA and desktop icons, and tray bitmap, and product-facing surfaces are renamed from "DeepSeek Harness" to "Enoa" (for example the `enoa` CLI and the Web UI title). The upstream merge of December 2026 rewrote several renamed surfaces; a follow-up fork commit restored the rename in everything the merge overwrote. A stale "DeepSeek Harness" mention in a user-visible or documented surface is a fork defect; report or fix it rather than keeping the upstream name.

## Provider-agnostic composition

Compared with the upstream bundle patches, the fork's base bundle drops every DeepSeek-bound row: `deepseek-account`, `deepseek-auth`, `cli-account`, `llm-deepseek`, `llm-deepseek-account`, `deepseek-llm-api-extensions`, `plugin-package-inventory-deepseek`, `session-log-deepseek`, `web-deepseek-api`, and `web-search-deepseek`. The web-app patch drops `ui-settings-account`, `ui-account-notifications`, `product-analytics`, and `desktop-product-telemetry`. The corresponding packages stay in the tree but are not mounted, so no plugin provides the `account/watch` remote access: the account launcher in the sidebar and the Account settings section do not render, and the upstream sign-in, quota, and top-up flows are unreachable — by design. The account rows' removal is also why nothing reports DeepSeek-targeted telemetry and no default model is selected until one is configured.

Web search uses the fork's own providers instead of upstream's DeepSeek-bound row: `dsh-web-search-auto` is a chain router that mounts registered provider joins in the base bundle, and `dsh-web-search-exa` and `dsh-web-search-parallel` are the fork's provider joins. Upstream's `dsh-web-search-deepseek` package stays in the tree but is not mounted.

Known consequence: upstream web e2e specs that open Settings through the account launcher (the settings dialog and divider scenarios) cannot run on this fork. The recorded settings snapshots in `apps/web/tests/expected/` are therefore stale by design and stay untouched; do not attempt to refresh them through the upstream specs. A fork-owned web e2e lane would have to drive the settings trigger without an account launcher.

## The bilingual documentation contract is retired

Upstream requires every in-scope document to land in English and Simplified Chinese with a pairing sidecar (`README.i18n.yaml`) and gates that re-record the pair after every edit. This fork retired that contract in December 2026: English is authoritative, a `*.zh.md` file is optional and unmaintained, no gate checks it, and a stale translation is never a defect. The pairing and translation-prompt gates left the documentation aggregate, and the doc-writing skill dropped its translate-and-re-record steps.

What a contributor must know:

- Never translate, add, or update a `*.zh.md` file unless the task is explicitly to translate it.
- Never run `verify-translation-pairing --write`; the script and the historical `.i18n.yaml` sidecar files still exist in the tree after the upstream merge, but they are inert leftovers and re-recording them is dead churn.
- A `*.zh.md` file may describe behavior that no longer exists (for example the retired MCP search mode); leave it.

## MCP deferred dispatch

Upstream's MCP client keeps a server's tools out of the request with an on-demand mode: the system prompt catalogs the tools and the model loads them per agent through `mcp__<serverName>__load_tools`. Loading declares the tool into the calling agent's later requests, so on-demand only works where the provider route accepts tools declared mid-conversation (the DeepSeek-native routes do); providers without that support cannot use it. The reason is prompt-caching economics: the tool list precedes the system prompt in assembled requests, so a load that changes the declared set invalidates the provider's cached prefix, and the next request re-bills the whole conversation — a 500K-token context — as fresh input at the raw input price instead of the cache-read rate. Every load pays that on providers whose cache keys include the tool list. This fork replaced that mechanism with deferred dispatch: one advertised tool, `mcp__<serverName>__call`, lists the server's tools, explains one, or runs it through the shared execution pipeline. The request's tool list therefore stays fixed for the whole Session, which keeps the provider's cached prefix valid at the cache-read price — on every provider, because `call` is always declared and nothing else is ever added. The upstream `on-demand` mode and its `load_tools` tool do not exist here.

The fork's immediately previous design was a search mode, an extension of on-demand meant to support all providers: every declaration was withheld, and a discovery tool matched a query and declared the matches into the calling agent's scope, so the next request carried them as ordinary tools — recreating per-agent loading on providers without native deferred-tool support. It was retired for the same reason as on-demand: declaring matched tools rewrote the request's tool list, invalidated the provider's cached prefix, and re-billed the whole conversation as fresh input on every discovery. `call` unified discovery and execution behind one always-declared tool, so the tool list never changes and the prefix keeps its cache-read price.

The mode names are now `eager`, `listed`, and `dispatch`:

- `eager` sends every tool with its full schema from the start.
- `listed` declares each tool with its name and description but no parameters.
- `dispatch` withholds the declarations entirely; `call` is the only way in.
- The retired `search` spelling is still accepted as an alias and behaves as `dispatch`, so existing profiles keep loading.

The `call` tool's listing names up to sixty tools with one-line summaries capped by `catalogDescriptionMaxLength`; calling it with a tool name returns that tool's full parameter schema; calling it with a JSON arguments object runs the tool. A server tool named `call` is left out with a logged warning.

`shellAccess: true` additionally publishes a per-agent launcher directory on the model shell's `PATH`: one launcher per tool of the current generation, each a short Node wrapper over a loopback endpoint in the harness process. Launcher output goes to stdout, so a shell command can filter a tool's result before the model sees it. The launcher names are the tools' public names (for example `mcp__horizon__search` for a server tool named `search`).

The three bundled connectors (Linear, Notion, Tencent Docs) were migrated with the rename: their configs accept `dispatch` (plus the retired alias), default to `dispatch`, and their READMEs describe the `call` surface. An upgrade guide in `docs/upgrade-guide/v0.2.3-alpha.4/mcp-call-tool/` records the change for third-party registrants.

## Notifications

Notifications are a fork feature; upstream has none. Upstream's only notifications surface is `ui-account-notifications`, which draws account and session notices from the account service, and its row is removed here along with the account rows. The fork's feature in full:

**Sound choice.** The notification sound is selectable: four synthesized presets or a custom audio file the browser keeps. A volume slider (0–200%) tunes loudness independently of system volume, and a Preview action plays the selected sound and shows a test notification on demand. Settings persist in the Host settings document, so all browsers of one Host share them; the custom file stays local to the browser that picked it.

**Mobile notifications.** On Android, the browser refuses the `Notification` constructor, so notifications now fall back to a service worker path: an inert `apps/web/public/sw.js` (no fetch handler, no caching) displays them through `ServiceWorkerRegistration.showNotification`. The first mobile notification registers the worker lazily, so the very first one can take a moment longer; clicking a notification focuses or opens the window. iOS shows notifications only for an installed home-screen app, not in Safari.

**Its own settings page.** Notifications occupy their own section in the Settings navigation (right after General), not a group inside General Settings. The item slot moved from `settings.general.group.notifications.item` to `settings.notifications.item`; the change is recorded in `docs/upgrade-guide/v0.2.3-alpha.4/notifications-settings-section/` for third-party registrants.

The background-only switch means "stay quiet while this window is visible and focused"; it governs both the desktop notification and the sound, on every platform. Preview deliberately bypasses it.

## Web bundle composition

The December 2026 upstream merge replaced the `web-app` and `base` package manifests with upstream's, silently dropping six fork rows that the profile patches still declared: `dsh-home-import`, `dsh-client-ui-home-import`, `dsh-client-ui-notifications`, and `dsh-client-ui-settings-web-access` in `packages/bundle/web-app`, plus `dsh-web-search-exa` and `dsh-web-search-auto` in `packages/bundle/base`. Every built boot then logged `ModuleNotFoundError` for each row and skipped it. The rows are restored in their pre-merge sections (host rows in `dependencies`). If a future upstream merge replaces these manifests again, re-apply the same restoration before building.

## Fork-owned packages

The following packages ship only in this fork:

- `packages/host/home-import` and `packages/client/ui-home-import` — the host-side home-import plugin, its first-run offer, and its client UI.
- `packages/client/ui-settings-web-access` — web-access settings contributed to the Settings chrome.
- `packages/web/web-search-auto`, `packages/web/web-search-exa`, and `packages/web/web-search-parallel` — the fork's web search providers: the auto chain router and its exa and parallel joins.

Each follows upstream's package conventions (Cordis plugin shape, locale-owned client copy, per-file coverage) and is declared in the fork's bundle manifests as described above.

## Retired and deleted things

- **Stale feature branches**: a branch whose content has landed on master is deleted, including its remote copy. The `feat/notifications-sound-choice` branch was removed after the sound-choice feature was re-applied onto master.
- **`/plugins/` installs**: plugins the workspace installs for itself resolve to `plugins/` in the working tree, which is git-ignored local content, not part of the repository.
- **The bilingual contract and the DeepSeek rows** are retired, not deleted: the script, the sidecar files, and the unmounted packages all stay in the tree, as described above.

## Validation

The repository's verification scripts run on Windows, where upstream ran them on POSIX shells (Cordis config, NodeNext types, client consumer types, vendor rescoping). The full build gate and the GUI test suite are the local signal before pushing; upstream web e2e does not run, as described under provider-agnostic composition.

## Known debt

- **Lint residue from the merge**: a few files carry pre-existing rule violations against the fork's lint ruleset that the merge never resolved (for example `packages/mcp/mcp-client/src/connection.ts` and `src/tool-loading.ts`). They are untouched by the fork's changes; fixing them is a hygiene sweep, not a fork divergence.
- **Settings snapshots**: the recorded web snapshots under `apps/web/tests/expected/` predate the notifications work and stay stale until a fork-owned web e2e lane exists.
- **Unmaintained translations**: the surviving `*.zh.md` files describe the fork's earlier design in places (for example the retired MCP search mode); per the retired bilingual contract they are never a defect.

## Upstream sync

The fork merges upstream forward and resolves conflicts in favor of the fork for composition, branding, and the divergences listed here; upstream's architecture, gates, and documentation standards otherwise apply unchanged. After a merge, re-verify the bundle manifests and the surfaces this document lists. This document is the single source of truth for what the fork changed; a change that is not listed here should not exist.
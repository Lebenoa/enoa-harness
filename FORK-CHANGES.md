# Fork changes

Enoa Harness is a fork of [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) that runs one personal deployment with its own identity, provider setup, and local-first defaults while following upstream's architecture. This document records every fork-specific change: what diverges from upstream, why, and what a contributor must know before touching the affected surface. The [root README](README.md) summarizes these changes; this file is the detailed reference. Update it in the same change that introduces or removes a fork divergence.

## Direction

- **Provider-agnostic by goal** — shipped profiles drop every DeepSeek account and model row; no default model is selected until one is configured.
- **No DeepSeek identity** — no flow depends on a DeepSeek account; no DeepSeek community channels; no npm package is published.
- **Everything else tracks upstream** — the plugin model, the Session format, and the generated catalogs are upstream's, unchanged.

## Product identity

The Enoa name and character artwork replace the DeepSeek whale in the UI mark, favicon, PWA and desktop icons, and tray bitmap, and product-facing surfaces are renamed from "DeepSeek Harness" to "Enoa" (for example the `enoa` CLI and the Web UI title).

> [!IMPORTANT]
> A stale "DeepSeek Harness" mention in a user-visible or documented surface is a fork defect; report or fix it rather than keeping the upstream name. The December 2026 upstream merge rewrote several renamed surfaces; a follow-up fork commit restored the rename in everything the merge overwrote.

## Provider-agnostic composition

The fork's bundle patches drop every DeepSeek-bound row; the packages stay in the tree but are not mounted.

| Dropped row | Bundle | What it was |
|---|---|---|
| `deepseek-account`, `deepseek-auth`, `cli-account` | base | account identity, sign-in, quota, OAuth |
| `llm-deepseek`, `llm-deepseek-account`, `deepseek-llm-api-extensions` | base | DeepSeek model routes |
| `plugin-package-inventory-deepseek` | base | plugin inventory for DeepSeek packages |
| `session-log-deepseek` | base | DeepSeek-targeted session log |
| `web-deepseek-api`, `web-search-deepseek` | base | DeepSeek web API and web search |
| `ui-settings-account`, `ui-account-notifications` | web-app | account settings page and session notices |
| `product-analytics`, `desktop-product-telemetry` | web-app | DeepSeek-targeted telemetry |

No plugin provides the `account/watch` remote access, so the account launcher in the sidebar and the Account settings section do not render, and the upstream sign-in, quota, and top-up flows are unreachable — by design. The removals are also why no DeepSeek-targeted telemetry is reported and no default model is selected until one is configured.

Workflows that cannot run on this fork are removed or gated:

- **`.github/workflows/e2e.yml` removed** — it drives `pnpm run test:e2e` against `https://api.deepseek.com` with a `DEEPSEEK_API_KEY_EXTERNAL` secret this fork can never satisfy: it keeps no DeepSeek identity and publishes no keys. The `test:e2e` script itself stays in the root `package.json`; the suite self-skips without a key. The reusable `build-exe-for-python-sdk.yml` keeps its structure but its real-API preflight records a fork-owned skip (step output `run-live=false`) instead of failing the lane, because this repository publishes no such secret; the keyless wheel smokes run unchanged.
- **`.github/workflows/plugin-compat.yml` and `plugin-compat-publish.yml` removed** — every job calls the `deepseek-harness/deepseek-harness-check` action, an upstream-private repository this account cannot resolve (each scheduled run failed its first step with `not found`).
- **`ci-master.yml` self-hosted drills gated** — the `serial / linux (self-hosted standby)` and `serial / windows (self-hosted standby)` jobs target upstream's private VM pool (`[self-hosted, linux, x64, vm-backup]`, `[self-hosted, dsh-win-ci, windows]`) the fork cannot reach, so their runs sat queued forever. Both now require a repository variable `DSH_ENABLE_SELFHOSTED_DRILL == 'true'`; the workflow's hosted jobs (wine, Python SDK, benchmarks) are unaffected. The already-stuck queued run drains on its own or is cancelled manually.
- **`build-exe-for-python-sdk.yml` macOS exe targets gated** — the reusable builder's `node24-macos-arm64`/`node24-macos-x64` legs starve on the same macOS runners as the sandbox legs, so the plan step drops them unless a `DSH_ENABLE_MACOS_EXE == 'true'` repository variable opts in; the linux and wine legs are unaffected.
- **`sandbox.yml` macOS legs removed** — this account's macOS runners starved: the Seatbelt e2e leg and the `unit-darwin` unit-parity job queued 15 minutes with no runner pickup and the run failed, on four consecutive pushes (one run that did pick up a runner had its `unit-darwin` cancelled by the next push's `cancel-in-progress` before the 16-minute suite could finish). The Landlock x64/arm64 and bwrap legs pass in minutes and stay. Darwin parity is upstream's own CI concern; this fork's development machine is Linux.

> [!TIP]
> **Using DeepSeek anyway.** DeepSeek models stay reachable like any other provider: mount a provider row for DeepSeek's OpenAI-compatible endpoint in the profile, store its API key once (Settings → Models handles credentials and model lists), and pick a model. What is removed is only DeepSeek as a native identity — the account sign-in, the native API extensions, and the auto-wired key row.

**Web search** uses the fork's own providers in the base bundle: `dsh-web-search-auto` is a chain router, and `dsh-web-search-exa` and `dsh-web-search-parallel` are its joins. Upstream's `dsh-web-search-deepseek` package stays in the tree, unmounted.

> [!NOTE]
> **Web e2e.** Upstream specs that open Settings through the account launcher (the settings dialog and divider scenarios) cannot run on this fork, so the recorded settings snapshots under `apps/web/tests/expected/` are stale by design and stay untouched. A fork-owned web e2e lane would have to drive the settings trigger without an account launcher.

> [!NOTE]
> **Recorded-session snapshots.** Scenarios whose composition mounts rows this fork unmounts (`cli-account`, `deepseek-auth`, `web-deepseek-api`, `llm-deepseek`/`llm-deepseek-account`, `session-log-deepseek`) or that exercise upstream's retired `on-demand` MCP mode set `forkRemovedComposition: true` in their `snapshot.yml`; the snapshot harnesses skip them at replay, and upstream runs them unchanged. Scenario fixtures that only drifted with the enoa rename (`.dsh` workspaces and paths, `DeepSeek Harness` identity text, stderr prefixes) were refreshed instead of skipped — the committed fixtures are the fork's current-writer output, not frozen upstream state. Where unmounting those rows makes two scenario system prompts identical, the borrowing scenario reuses the owner's sidecar through `header.systemPromptSource` instead of committing a duplicate. The `image-compaction` snapshot sets `compaction-basic`'s `thresholdRatio` to 0.79 because the shorter Enoa identity otherwise leaves the prompt just below the default pressure threshold.

## The bilingual documentation contract is retired

Upstream requires every in-scope document to land in English and Simplified Chinese with a pairing sidecar (`README.i18n.yaml`) and gates that re-record the pair after every edit. This fork retired that contract in December 2026: the pairing and translation-prompt gates left the documentation aggregate, and the doc-writing skill dropped its translate-and-re-record steps.

| Before (upstream) | After (fork) |
|---|---|
| English and Chinese required, sidecar-gated | English authoritative; Chinese optional and unmaintained |
| every edit waits on a translation and a re-record | no gate checks a `*.zh.md` file; a stale translation is never a defect |

> [!CAUTION]
> **Contributor rules.**
> - Never translate, add, or update a `*.zh.md` file unless the task is explicitly to translate it.
> - Never run `verify-translation-pairing --write`; the script and the historical `.i18n.yaml` sidecars are inert leftovers, and re-recording them is dead churn.
> - A `*.zh.md` file may describe behavior that no longer exists (for example the retired MCP search mode); leave it.

## MCP deferred dispatch

Upstream keeps a server's tools out of the request with `on-demand`; the fork replaced it with deferred dispatch through one `call` tool. The modes, side by side:

| Mode | Where | How the model reaches tools | Tool list | Cache effect |
|---|---|---|---|---|
| `eager` | both | every tool with its full schema from the start | fixed | full tool schema in every request |
| `on-demand` | upstream | catalog prompt + per-agent `load_tools` | changes mid-Session | every load invalidates the cached prefix; only routes that accept mid-conversation declarations are usable |
| `search` | fork, retired | discovery tool declared query matches into the agent's scope | changes per search | same invalidation and re-billing as `on-demand` |
| `listed` | fork | each tool declared by name and description, no parameters | fixed | prefix stays cached; portable on every provider |
| `dispatch` | fork, current | one always-declared `call` tool lists, explains, runs | fixed | prefix stays cached at the cache-read price, every provider |
| `shell` | fork | shell-only mode uses per-tool launcher call form; no model-facing tools | fixed | no tool schema in model requests |

> [!NOTE]
> **Why the fixed tool list matters.** The tool list precedes the system prompt in assembled requests, so any change invalidates the provider's cached prefix and the next request re-bills the whole conversation — a 500K-token context — as fresh input at the raw input price instead of the cache-read rate. Upstream's `on-demand` and the fork's retired `search` mode both paid that on every change; `listed` and `dispatch` never do.

**The `call` tool.** With no arguments it lists up to sixty tools, each with a one-line summary capped by `catalogDescriptionMaxLength`; with a tool name it returns that tool's full parameter schema; with a name plus a JSON arguments object it runs the tool through the shared execution pipeline. A server tool named `call` is left out with a logged warning.

**Shell access.** `shellAccess: true` publishes one launcher per tool of the current generation on the agent's shell `PATH` — each a short Node wrapper over a loopback endpoint, carrying an agent-bound secret, writing results to stdout for shell-side filtering.

**Backward compatibility.** The retired `search` spelling of `dispatch` is still accepted as an alias, so existing profiles keep loading.

**Connectors.** Linear, Notion, and Tencent Docs accept `dispatch` (plus the retired alias), default to it, and document the `call` surface. The rename is recorded in the [mcp-call-tool upgrade guide](docs/upgrade-guide/v0.2.3-alpha.4/mcp-call-tool/guide.md).

## Notifications

Notifications are a fork feature; upstream has none. Upstream's only notifications surface is `ui-account-notifications` (account and session notices from the account service), and its row is removed here along with the account rows. The fork's feature:

- **Sound choice** — four synthesized presets or a custom audio file the browser keeps, a volume slider (0–200%), and a Preview action that plays the sound and shows a test notification on demand. Settings persist in the Host settings document, shared by all browsers of one Host; the custom file stays local to the browser that picked it.
- **Mobile notifications** — Android refuses the `Notification` constructor, so notifications fall back to the service worker path: the inert `apps/web/public/sw.js` (no fetch handler, no caching) displays them through `ServiceWorkerRegistration.showNotification`. The worker registers lazily, so the very first mobile notification can take a moment longer; clicking one focuses or opens the window. iOS shows notifications only for an installed home-screen app, not in Safari.
- **Its own settings page** — a Notifications section right after General in the Settings navigation, not a group inside General Settings. The item slot moved from `settings.general.group.notifications.item` to `settings.notifications.item`; the change is recorded in the [notifications upgrade guide](docs/upgrade-guide/v0.2.3-alpha.4/notifications-settings-section/guide.md).

The background-only switch means "stay quiet while this window is visible and focused"; it governs both the desktop notification and the sound on every platform. Preview deliberately bypasses it.

## Model discovery adopts reasoning levels and input types

Upstream's pi-ai discovery answers "which models can this provider serve?" with each candidate's id, name, and capacities only; reasoning-effort levels and input modalities a listing discloses are dropped. This fork carries them into the adopted row, so a gateway's own answer replaces hand entry. The fork addition:

- **Reasoning tiers are read from the disclosure forms common gateways publish** — OpenRouter's `reasoning.supported_efforts`, a gateway's `capabilities.effort_tiers`, Anthropic's `capabilities.effort` level map, and models.dev-style `reasoning_options` — and map onto the profile's `reasoningEfforts` entries, least to greatest, with a wire tier that stops reasoning (`none`, or a literal `off`) becoming the harness `off` level with no wire value. A model whose disclosure offers no tier beyond `off`, or none at all, adopts without a reasoning declaration, because the adapter refuses a lone `off`.
- **Input modalities seed the adopted row's `input` list**, with names the profile vocabulary cannot hold dropped.
- **The seam type `LlmDiscoveredModel` gained `reasoningEfforts`** (level/wire pairs, `level: ReasoningEffortId`, `wire: string | null`), and the `dsh-llm` service copy loop preserves the field; the recorded listing fixtures and their expected rows were updated accordingly.

The change touches `packages/llm/llm/src/types.ts`, `packages/llm/llm/src/index.ts`, `packages/llm/llm-pi-ai/src/discovery.ts`, `packages/client/ui-settings-models/src/client/ModelListEditor.tsx`, the generated api-catalog, and the discovery docs (package README, `docs/user/guide/providers.md`, `docs/subsystems/llm-streaming.md` and its zh code mirrors).

> [!WARNING]
> If a future upstream merge reshapes `LlmDiscoveredModel` or pi-ai discovery, re-apply this fork behavior: the parser additions in `discovery.ts`, the `reasoningEfforts` seam field, and the adopted-row seeding in `ModelListEditor.tsx`.

## Web bundle composition

The December 2026 upstream merge replaced the web-app and base manifests with upstream's, silently dropping six fork rows that the profile patches still declared:

| Package | Bundle |
|---|---|
| `dsh-home-import` | web-app |
| `dsh-client-ui-home-import` | web-app |
| `dsh-client-ui-notifications` | web-app |
| `dsh-client-ui-settings-web-access` | web-app |
| `dsh-web-search-exa` | base |
| `dsh-web-search-auto` | base |

Every built boot then logged `ModuleNotFoundError` for each row and skipped it. The rows are restored in their pre-merge sections (host rows in `dependencies`).

> [!WARNING]
> If a future upstream merge replaces these manifests again, re-apply the same restoration before building.

## Fork-owned packages

| Package | What it is |
|---|---|
| `packages/host/home-import`, `packages/client/ui-home-import` | host-side home-import plugin, its first-run offer, and its client UI |
| `packages/client/ui-settings-web-access` | web-access settings in the Settings chrome |
| `packages/web/web-search-auto` | the web search chain router |
| `packages/web/web-search-exa`, `packages/web/web-search-parallel` | the web search provider joins |

Each follows upstream's package conventions (Cordis plugin shape, locale-owned client copy, per-file coverage) and is declared in the fork's bundle manifests as described above.

## Retired and deleted things

- **Stale feature branches** — a branch whose content has landed on master is deleted, including its remote copy. The `feat/notifications-sound-choice` branch was removed after the sound-choice feature was re-applied onto master.
- **`/plugins/` installs** — plugins the workspace installs for itself are git-ignored local content, not part of the repository.
- **Retired, not deleted** — the bilingual contract, the pairing sidecars, and the DeepSeek packages all stay in the tree, as described above.

## Validation

The repository's verification scripts run on Windows, where upstream ran them on POSIX shells (Cordis config, NodeNext types, client consumer types, vendor rescoping). The full build gate and the GUI test suite are the local signal before pushing; upstream web e2e does not run, as described under provider-agnostic composition.

## Known debt

- **Lint residue from the merge** — a few files carry pre-existing rule violations against the fork's ruleset (for example `packages/mcp/mcp-client/src/shell-access.ts` and `src/tool-loading.ts`); fixing them is a hygiene sweep, not a fork divergence. The December 2026 residue in `packages/mcp/mcp-client/src/connection.ts` was flattened during the 0.3.0-rc.1 merge.
- **Fork Error uses recorded in the typed-errors baseline** — upstream's `verify-typed-errors` gate is recorded-inventory; the merged baseline (`scripts/typed-errors.baseline.json`) carries the fork's fingerprints where the enoa rename shifted them (`enoa:` message prefixes), and fork-authored files carry `/* plain-error */` exceptions for validation and diagnostic `Error` uses.
- **Stale settings snapshots** — the recorded snapshots under `apps/web/tests/expected/` predate the notifications work and stay stale until a fork-owned web e2e lane exists.
- **Unmaintained translations** — the surviving `*.zh.md` files describe the fork's earlier design in places (for example the retired MCP search mode); per the retired bilingual contract they are never a defect.

## Upstream sync

The fork merges upstream forward and resolves conflicts in favor of the fork for composition, branding, and the divergences listed here; upstream's architecture, gates, and documentation standards otherwise apply unchanged.

> [!IMPORTANT]
> After a merge, re-verify the bundle manifests and the surfaces this document lists: re-apply the dropped bundle rows (see Web bundle composition), delete the restored `.github/workflows/e2e.yml` and the two `plugin-compat` workflows, re-gate the `ci-master.yml` self-hosted drills behind `DSH_ENABLE_SELFHOSTED_DRILL`, re-remove the `sandbox.yml` macOS legs, keep the host-plane compaction rows out of every web-app preset including upstream's `chat.patch.yml`, keep the fork packages' shipped-language metadata (`locale/*.json` exports) current, re-pin `forkRemovedComposition` skips on snapshot scenarios whose composition mounts fork-unmounted rows, and confirm the settings/snapshot divergences still hold. This document is the single source of truth for what the fork changed; a change that is not listed here should not exist.
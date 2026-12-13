# Enoa Harness

English | [中文](README.zh.md)

Enoa Harness is a fork of [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (`enoa`): an open-source agent harness [built on Cordis](https://github.com/cordiverse/cordis) around an **everything-is-a-plugin** architecture (see [_A Programming Paradigm for Spatiotemporal Composability_](https://arxiv.org/abs/2608.25512)).

## What this fork changes, and why

A personal deployment with its own identity, provider setup, and local-first defaults, following upstream's architecture:

- **Independent branding** — the Enoa name and artwork replace the DeepSeek whale in the UI mark, favicon, PWA/desktop icons, and tray.
- **No DeepSeek defaults** — profiles drop the DeepSeek account and model rows; no default model until one is configured, so any provider works from first boot.
- **Telemetry is opt-in** — session upload defaults off and needs explicit consent.
- **Host restart from Settings** — restart the running Host (client-bundle and plugin changes reach a live deployment) without touching the terminal.
- **Notifications** — desktop notifications and a synthesized sound on turn completion or attention, per event in Settings.
- **MCP servers through Connectors** — custom MCP servers are manager rows in Plugins → Connectors, with per-server tool loading modes (`eager`, `listed`, `dispatch`).
- **`Fetch available models` parses reasoning effort from the endpoint** — the listing's input modalities and reasoning-effort levels (e.g. OpenRouter `supported_efforts`, gateway `effort_tiers`, Anthropic `capabilities.effort`) seed the adopted row; `off` only when the endpoint can stop reasoning.
- **OLED dark theme** — pure-black theme beside light and dark.
- **Windows-first validation** — the verification scripts (Cordis config, NodeNext types, client consumer types, vendor rescoping) run on Windows too.

The maintained record of every fork change — what diverges, why, and what contributors must know — lives in [FORK-CHANGES.md](FORK-CHANGES.md). The fork publishes no npm package and keeps no DeepSeek community channels; upstream disabled GitHub Issues, so bug reports and feature requests go to [upstream's GitHub Discussions](https://github.com/deepseek-ai/deepseek-harness/discussions).

<a id="run"></a>

<a id="run-from-source"></a>

## Run

From a repository checkout:

```sh
git clone https://github.com/Lebenoa/enoa-harness.git
cd enoa-harness
pnpm install
pnpm run build
pnpm enoa web
```

`pnpm run build` prepares the artifacts; `pnpm enoa web` serves the Web UI at `http://127.0.0.1:3080` by default from those artifacts (pass `--no-open` to skip opening the browser).

Read the [safety notice](SAFETY.md) first. The harness is in _developer preview_ — **THERE WILL BE COMPATIBILITY-BREAKING CHANGES.**

## Upstream

- Project and documentation: [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) and its [documentation site](https://deepseek-harness.github.io/deepseek-harness/).
- The [Web UI guide](https://deepseek-harness.github.io/deepseek-harness/user/guide/) applies unchanged except where the differences above say otherwise.
- This fork tracks upstream's architecture, not its release calendar.

## Contributing and development

See [CONTRIBUTING.md](CONTRIBUTING.md), the [development guide](docs/development.md), and the [architecture documentation](docs/architecture.md). `pnpm run dev:web` builds, serves, and rebuilds client bundles on edits in one terminal; `make help` lists the Make targets. Agents follow [AGENTS.md](AGENTS.md).

## License

[MIT](LICENSE). Third-party dependencies and their licenses are disclosed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
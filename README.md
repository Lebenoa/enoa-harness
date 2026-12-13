# Enoa Harness

English | [中文](README.zh.md)

Enoa Harness is a fork of [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (`enoa`), an open-source agent harness built on an **everything-is-a-plugin** architecture and powered by [Cordis](https://github.com/cordiverse/cordis). The architecture and its design rationale are described in [_A Programming Paradigm for Spatiotemporal Composability_](https://arxiv.org/abs/2608.25512).

## What this fork changes, and why

This fork exists to run one personal deployment with its own identity, provider setup, and local-first defaults, while following upstream's architecture. The changes:

- **Independent branding** — the Enoa name and character artwork replace the DeepSeek whale in the UI mark, favicon, PWA and desktop icons, and tray bitmap.
- **No DeepSeek defaults** — shipped profiles drop the DeepSeek account and model rows, and no default model is selected until one is configured, so the harness runs against any provider from the first boot.
- **Telemetry is opt-in** — session upload defaults to off and needs explicit consent in Settings; nothing phones home without a choice.
- **Host restart from Settings** — a confirmed restart of the running Host lives in Settings → General, so client-bundle and plugin changes reach a running deployment without touching the terminal.
- **Notifications** — desktop notifications and a synthesized sound on turn completion or attention, each configurable per event in Settings.
- **MCP servers through Connectors** — custom MCP servers are manager rows that the Plugins → Connectors tab lists, edits, and switches; each server's tool loading mode (`eager`, `listed`, or `dispatch`) is editable there.
- **Model discovery adopts what listings disclose** — fetching a provider's models carries each entry's disclosed input modalities and reasoning-effort levels into the adopted row, so a gateway's own answer replaces hand entry; reasoning tiers are read from the listing forms common gateways publish (OpenRouter's `reasoning.supported_efforts`, a gateway's `capabilities.effort_tiers`, Anthropic's `capabilities.effort`, models.dev-style `reasoning_options`), and an `off` level is offered only when the endpoint can stop reasoning.
- **OLED dark theme** — a pure-black theme preference for OLED displays, alongside the standard light and dark themes.
- **Windows-first validation** — the repository's verification scripts (Cordis config, NodeNext types, client consumer types, vendor rescoping) run on Windows, where upstream ran them on POSIX shells.

The detailed, maintained record of every fork change — what diverges from upstream, why, and what contributors must know — lives in [FORK-CHANGES.md](FORK-CHANGES.md).

The fork publishes no npm package and keeps no DeepSeek community channels. Upstream has disabled GitHub Issues; general bug reports and feature requests belong in [upstream's GitHub Discussions](https://github.com/deepseek-ai/deepseek-harness/discussions).

<a id="run"></a>

<a id="run-from-source"></a>

## Run

Run from a repository checkout:

```sh
git clone https://github.com/Lebenoa/enoa-harness.git
cd enoa-harness
pnpm install
pnpm run build
pnpm enoa web
```

`pnpm run build` prepares the repository artifacts. `pnpm enoa web` starts the Web UI at `http://127.0.0.1:3080` by default, uses those built artifacts without rebuilding, and opens the page in the default browser for a local launch; pass `--no-open` to run the server without opening a browser.

Review the [safety notice](SAFETY.md) before running the project. The harness is in _developer preview_ and iterating rapidly; **THERE WILL BE COMPATIBILITY-BREAKING CHANGES.**

## Upstream

- Project and documentation: [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) and its [documentation site](https://deepseek-harness.github.io/deepseek-harness/).
- The [Web UI guide](https://deepseek-harness.github.io/deepseek-harness/user/guide/) applies to this fork unchanged except where the differences above say otherwise.
- Fork-specific changes live in this repository's commit history; this fork tracks upstream's architecture but not its release calendar.

## Contributing and development

See [CONTRIBUTING.md](CONTRIBUTING.md). Start with the [development guide](docs/development.md) and [architecture documentation](docs/architecture.md).

`pnpm run dev:web` builds, serves, and rebuilds client bundles on source edits in one terminal, and `make help` lists the matching Make targets for Web and Desktop; the guide's application commands section owns the full table.

For agents, follow [AGENTS.md](AGENTS.md).

## License

[MIT](LICENSE)

Third-party dependencies and their licenses are disclosed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

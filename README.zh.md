# Enoa Harness

[English](README.md) | 中文

Enoa Harness 是 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（`enoa`）的一个 fork。上游是构建于**一切皆插件**架构之上、由 [Cordis](https://github.com/cordiverse/cordis) 驱动的开源 agent harness（智能体框架），其设计参见论文 [_A Programming Paradigm for Spatiotemporal Composability_](https://arxiv.org/abs/2608.25512)。

## 这个 fork 改了什么，为什么

这个 fork 的目的，是运行一个拥有独立身份、自有模型接入方式和本地优先默认值的部署，同时跟随上游的架构。具体改动：

- **独立品牌** — Enoa 名称与角色形象替换 UI 标识、favicon、PWA 与桌面应用图标和托盘位图中的 DeepSeek 鲸鱼。
- **无 DeepSeek 默认项** — 随附 profile 移除了 DeepSeek 账号与模型行，未配置前不选择默认模型，因此第一次启动就可以对接任何模型提供方。
- **遥测需显式同意** — 会话上报默认关闭，需要在设置中显式开启；未经选择不会有数据外发。
- **设置中重启 Host** — 设置 → 通用提供确认后的 Host 重启，客户端 bundle 与插件变更无需接触终端即可到达运行中的部署。
- **通知** — 回合完成或需要关注时发出桌面通知和合成的提示音，每个事件都可在设置中单独配置。
- **MCP 服务器交给 Connectors** — 自定义 MCP 服务器是插件页 → Connectors 标签列出、编辑和开关的管理器行；每个服务器的工具加载方式（预先加载、按需加载、搜索后加载）也在那里编辑。
- **OLED 纯黑主题** — 在标准浅色与深色之外，为 OLED 屏幕提供纯黑主题偏好。
- **Windows 优先的校验** — 仓库的校验脚本（Cordis 配置、NodeNext 类型、client 消费方类型、vendor 重定向）可在 Windows 上运行，上游则在 POSIX shell 中运行。

这个 fork 不发布 npm 包，也不保留 DeepSeek 社区渠道。上游已停用 GitHub Issues；一般的 bug 反馈和功能请求请提交到[上游的 GitHub Discussions](https://github.com/deepseek-ai/deepseek-harness/discussions)。

<a id="run"></a>

<a id="run-from-source"></a>

## 运行

从仓库源码运行：

```sh
git clone https://github.com/Lebenoa/enoa-harness.git
cd enoa-harness
pnpm install
pnpm run build
pnpm enoa web
```

`pnpm run build` 会准备仓库产物。`pnpm enoa web` 默认在 `http://127.0.0.1:3080` 启动 Web UI，直接使用这些已构建产物而不重新构建，本机启动时还会用默认浏览器打开页面；传入 `--no-open` 可仅运行服务器而不打开浏览器。

运行本项目前，请阅读[安全说明](SAFETY.zh.md)。本框架处于 _开发者预览_ 阶段，正在快速迭代；**未来将出现破坏兼容性的变更。**

## 上游

- 项目与文档：[deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) 及其[文档站](https://deepseek-harness.github.io/deepseek-harness/)。
- [Web UI 指南](https://deepseek-harness.github.io/deepseek-harness/user/guide/)同样适用于本 fork，上文差异除外。
- fork 专属改动见本仓库的提交历史；本 fork 跟随上游的架构，但不跟随其发布节奏。

## 参与贡献与开发

参见 [CONTRIBUTING.zh.md](CONTRIBUTING.zh.md)。请先阅读[开发指南](docs/development.zh.md)与[架构文档](docs/architecture.zh.md)。

`pnpm run dev:web` 会在一个终端里完成构建、启动，并在源码修改时重建 client bundle；`make help` 列出 Web 与 Desktop 对应的 Make target。完整表格见开发指南的「应用命令」一节。

面向 agent：请遵循 [AGENTS.md](AGENTS.md)。

## 许可证

[MIT](LICENSE)

第三方依赖及其许可证见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

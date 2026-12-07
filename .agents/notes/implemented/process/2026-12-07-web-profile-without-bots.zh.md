# Agent Note: The bots plugin ships unmounted and the web profile drops its row

Status: implemented

English | [中文](2026-12-07-web-profile-without-bots.md)

## 问题

本分支仅通过已安装 web profile 的 `cordis.patch.yml`（`~/.enoa/profiles/web/`）挂载 `@deepseek-ai/dsh-bots`——这是一台机器本地的文件，仓库中没有任何文件跟踪它。侧边栏改为上游外壳后，机器人分组失去了它的 section 座位，而该插件仍带着指向已删除包的挂载行：profile patch 引用了工作区已不存在的依赖，profile 树里还残留着过期的 `link:` 依赖与 lockfile 条目。仓库中没有任何内容解释这个挂载点在哪里、为何与各个 bundle 不同。

## 决策

仓库以未挂载状态交付 bots 能力：`packages/experimental/bots` 已删除，且没有任何 bundle patch 或受跟踪的 overlay 挂载它。已安装的 web profile 属于机器状态，不是仓库状态：其 `cordis.patch.yml` 不再包含 bots 的 insert 行，其 `package.json` 不再链接已删除的包，其 lockfile 不再引用它。profile 的通知铃声、模型提供方与受信任主机各行保持原样——它们是部署自身的设置，不归本仓库管辖。

重新引入机器人队友意味着从 git 历史恢复该包（最后一个包含它的提交在侧边栏回退提交 "refactor(client): revert ui-sidebar to upstream and remove the bots plugin" 之前），并向 profile patch 添加一条 insert 行：

```yaml
- insert:
    - id: bots
      name: '@deepseek-ai/dsh-bots'
      config:
        provider: <provider>
        model: <model>
```

Harness 主目录下的机器人注册数据（`bots/`）在两个方向上都不受影响；该包自管其文件，删除不会清掉任何数据。

## 备选方案

**保留包但卸载。** 一个未挂载的 experimental 包仍会留在发布家族、hygiene 门与目录生成器里，却无人使用。该插件的唯一使用者就是 web profile 的挂载行；侧边栏座位消失后，它的表面已没有任何入口。

**把 profile patch 收进仓库。** 该 patch 携带部署本地的值（带账号 baseURL 的提供方路由、通知铃声选择、受信任主机）。提交它等于把机器凭据和个人设置搬进仓库，而且每个部署分支都需要不同的文件。

**对 profile 树执行 git-init。** 原地版本化 `~/.enoa/profiles/web` 记录了机器状态，但仓库无法借此解释分支的部署形态；且该树里还有生成文件和含密钥的邻居（`node_modules`、`.credentials.yaml` 等），绝不应进入版本控制。

## 后果

侧边栏呈现带本分支品牌的上游外壳：没有机器人分组，也没有 Home-import 横幅 section（横幅走的正是被删除的 `sidebar.sections` 座位；Home migration 面板及其导航行保留）。`check:ci:static` 不再在名称例外表、配置目录、插件包参考或入口导出白名单里看到 bots 包。web profile 中过期的 `@deepseek-ai/dsh-bots` 依赖与 lockfile 条目已剪除；将来在 profile 树内执行 `pnpm install` 也不会复活该链接。旧的 patch 内容可以从 profile 自带的带时间戳 `cordis.patch.yml.bak-*` 副本中找回。

# 将上游合并进本分支

English | [中文](merging-upstream-into-a-fork.md)

把 `upstream/master` 合并进本分支 `master` 的固定三步流程；在合并树验证通过之前，正在服务的检出保持不动。以下步骤已在本仓库的布局上实际执行过，每一步只声明该次执行观察到的事实。

"正在服务的检出"指正在运行 `pnpm run dev:web`、某个 profile 或其他常驻进程的检出。一次合并会同时改写大量文件（2026 年 12 月的合并改动了 3992 个文件），运行中的 watcher 或服务器会编译并对外提供合并到一半的树。合并工作树是一次性的：它只为解决冲突和验证而存在，验证通过后向前合并进 `master` 并删除。

## 1. 准备

在服务的检出里，每个克隆执行一次：

```sh
git fetch upstream
git config rerere.enabled true
```

`rerere.enabled` 会记录每次冲突解决结果；当同一冲突在之后的合并或 rebase 中再次出现时，Git 会复用它。复用的解决结果保持未暂存状态，因此在暂存前要检查。[使用 rerere 的 rebase Agent Note](../../.agents/notes/implemented/process/2026-11-19-prefer-rebase-with-rerere.zh.md) 为 PR 刷新拥有这一约定；fork 合并是同一机制作用于整批上游提交。

在创建任何东西之前，先看看这次合并会带来什么：

```sh
git log --oneline master..upstream/master | head -20
git diff --stat master...upstream/master | tail -5
```

在第 3 步之前，停掉所有正在服务或监视服务检出文件的进程。在其他工作树里做合并不会触碰这些文件，但最后的 `git merge --ff-only` 会移动同一个被检出的分支，watcher 随即会在使用中途重新编译整棵树。只重启一次 watcher，且在提升之后，而不是让它观察每个中间状态。

## 2. 在一次性工作树中合并

创建一个使用独立分支的链接工作树。不要把分支命名为 `master`：正在服务的检出已经检出了它，Git 会以 `'master' is already used by worktree at …` 拒绝 `git worktree add ../enoa-merge master`。省略分支名会让 Git 从 `HEAD` 创建一个工作树本地分支：

```sh
git worktree add ../enoa-merge
cd ../enoa-merge
```

新工作树共享仓库的对象数据库，合并本身不需要第二次完整安装依赖——但它的首次验证需要依赖，所以像新克隆一样执行首次安装：`pnpm install`（它同时为该工作树安装 Lefthook 钩子；见[工作树本地钩子 note](../../.agents/notes/implemented/process/2026-07-27-worktree-local-lefthook.zh.md)）。

执行合并并解决冲突：

```sh
git merge upstream/master
```

本仓库常见表面的解决说明：

| 表面 | 解决方式 |
|---|---|
| `pnpm-lock.yaml` | 取任意一侧，然后从合并工作树运行 `pnpm install --lockfile-only` 重新计算 |
| `.i18n.yaml` 记录 | 先解决 Markdown，再运行 `pnpm run verify-translation-pairing --write <pair>`；见 [development.md](../development.zh.md#git-integrations) |
| `scripts/*.baseline.json` | 这些是记录的清单；保留传入的结构，验证完成后运行对应门并加 `--prune`，把它改写的内容一并提交 |
| `packages/client/ui-sidebar` 或其他共享组件 | 读传入提交的意图，而不只是 diff；冲突可能是对同一批行的两处修改（本分支的座位修复与一次上游重构）——合并前先判断一方是否已使另一方过时 |
| `package.json` 版本字段 | dsh 家族共享一个版本；解决后运行 `node --import tsx/esm scripts/release/verify.ts --family dsh` |
| `.github/workflows/e2e.yml` | 删除该文件：本分支不保留 DeepSeek 身份，其 `DEEPSEEK_API_KEY_EXTERNAL` 预检永远无法通过。每次合并后都要重新执行——参见 [FORK-CHANGES.md](../../FORK-CHANGES.md) |
| `plugin-compat*.yml`、`ci-master.yml` 演练、`sandbox.yml` macOS 任务 | 前者引用本账号无法解析的上游私有 action；其次面向上游私有的自托管池；后者在本账号的 macOS runner 上长期排队。确切差异由 FORK-CHANGES.md 记录 |

`pre-merge-commit` 在 Git 创建合并提交前执行 pairing 检查。如果它拒绝了一个本来干净的合并，Git 会把完整结果留在暂存区而不提交；修复失败原因后运行 `git commit`，或者运行 `git merge --abort`。

## 3. 提升前先验证

在 `../enoa-merge` 里用与 CI 相同的泳道运行检查：

```sh
pnpm run build          # build:artifacts + build:check; artifact consumers need it
pnpm run check:ci:static
pnpm run typecheck
```

`check:ci:static` 是 [ci.yml](../../.github/workflows/ci.yml) 的静态泳道：共享静态门、doc-sync 叶子门和 module graph。它不构建，因此当被改动的表面通过构建产物（Client `lib/` bundle、Typert 契约）消费时，先运行 `pnpm run build`。对于触及 Windows 泳道表面的合并，`pnpm run build` 加 `pnpm run docs:build` 覆盖 [ci-windows.yml](../../.github/workflows/ci-windows.yml) 的阻塞集合。阅读[推送前检查 skill](../../.agents/skills/dsh-pre-push-checks/SKILL.md) 把清单缩小到合并的实际 diff；一次改了 3992 个文件的合并足以运行完整的静态泳道，而小的合并则不必。

当所选的门全部成功退出时，验证才算完成。如果某个门在早于合并的本分支代码上失败，在合并工作树里把它作为合并的一部分修复，否则记录保留它的原因。[profile Agent Note](../../.agents/notes/implemented/process/2026-12-07-web-profile-without-bots.zh.md) 记录了一个树外后果：已安装 web profile 的 patch 行不受仓库门覆盖，因此表面删除需要对 `~/.enoa/profiles/*/cordis.patch.yml` 做一次手动检查。

## 4. 提升并清理

只有在门通过之后，才移动正在服务的检出：

```sh
cd ../enoa-harness
git merge --ff-only enoa-merge
```

`--ff-only` 把 `master` 移动到已验证的合并提交上，不会创建第二个合并提交，并且在此期间 `master` 上有其他提交时拒绝移动；如果它拒绝了，就在新的 head 上重跑合并步骤。然后重启该检出的所有服务，删除工作树和它的分支：

```sh
git worktree remove ../enoa-merge
git branch -d enoa-merge
```

`git branch -d` 会拒绝未合并的分支，因此成功提升后即可删除；如果验证通过但你用了其他方式提升，`-D` 会静默丢弃已验证的树——这时停下来检查发生了什么，而不是继续。

## 5. 推送并观察

按 [rebase Agent Note](../../.agents/notes/implemented/process/2026-11-19-prefer-rebase-with-rerere.zh.md) 要求的 lease 推送：

```sh
git push --force-with-lease=master:<observed-oid> origin master
```

合并提交不是改写，直接 `git push` 也可以；`--force-with-lease` 以同样的方式保护 head，同时拒绝过期的推送。阅读推送提交对应的 [CI workflow](../../.github/workflows/ci.yml) 运行记录。在本分支上，`CI master` 工作流的自托管备用演练由 `DSH_ENABLE_SELFHOSTED_DRILL` 变量控制，本仓库保持未设置——上游私有的 VM 池无法访问——因此工作流只运行托管任务即可完成，真正会报告的是 `Release (dsh)`、`Release (vendor)` 和 Windows 构建；E2E 与 plugin-compat 工作流在本分支上已移除（见上方的解决表）。仓库门只在 pull request 时通过 `check:ci:static` 运行；对直接推送到 `master` 的提交，第 3 步的工作树内验证就是覆盖率。

## 进一步阅读

- [development.md](../development.zh.md#git-integrations) — 合并期间运行的 Git 钩子，以及 pairing 记录的冲突路径。
- [使用 rerere 的 rebase Agent Note](../../.agents/notes/implemented/process/2026-11-19-prefer-rebase-with-rerere.zh.md) — 记录解决结果的机制及其 lease 规则。
- [工作树本地钩子 note](../../.agents/notes/implemented/process/2026-07-27-worktree-local-lefthook.zh.md) — 为什么链接工作树需要自己的钩子安装。
- [推送前检查 skill](../../.agents/skills/dsh-pre-push-checks/SKILL.md) — 如何为 diff 选择最小充分的检查集合。
- [dsh-create-upgrade-guide](../../.agents/skills/dsh-create-upgrade-guide/SKILL.md) — 什么时候合并进来的上游变更破坏了对外表面、需要 `docs/upgrade-guide/` 覆盖。

## Dev Note

工作树分支名与提升顺序是本文档自行测试过的流程，而不是工具强制的契约：Git 完全允许直接在服务的检出里合并。第 3 步的门清单反映的是 2026 年 12 月的合并；依赖某个具体门集合之前，先读 `scripts/run-gates.ts` 里每条泳道的当前组成。

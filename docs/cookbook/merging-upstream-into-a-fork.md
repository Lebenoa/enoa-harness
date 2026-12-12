# Merging upstream into a fork

English | [中文](merging-upstream-into-a-fork.zh.md)

A recurring three-step procedure for merging `upstream/master` into this fork's `master` while the serving checkout stays untouched until the merged tree is verified. The steps below were exercised against this repository's layout; each claims only what that run observed.

The serving checkout is the one running `pnpm run dev:web`, a profile, or any other long-lived process. A merge rewrites many files at once (the December 2026 merge changed 3992 files), and a running watcher or server compiles and serves a half-merged tree. The merge worktree is disposable: it exists only to resolve and verify, then merges forward into `master` and is removed.

## 1. Prepare

Run these once per clone, from the serving checkout:

```sh
git fetch upstream
git config rerere.enabled true
```

`rerere.enabled` records each conflict resolution; Git replays it when the same conflict recurs in a later merge or rebase. Replayed resolutions stay unstaged, so review before staging them. The [rebase-with-rerere Agent Note](../../.agents/notes/implemented/process/2026-11-19-prefer-rebase-with-rerere.md) owns that contract for PR refreshes; a fork merge is the same mechanism over a whole upstream drop.

Check what the merge will bring before creating anything:

```sh
git log --oneline master..upstream/master | head -20
git diff --stat master...upstream/master | tail -5
```

Stop any process serving or watching the serving checkout's files before step 3. A merge in another worktree does not touch these files, but `git merge --ff-only` at the end moves the same checked-out branch, so the watcher would then recompile the entire tree mid-use. Restart the watcher once, after the promotion, instead of letting it observe every intermediate state.

## 2. Merge in a disposable worktree

Create a linked worktree on its own branch. Do not name the branch `master`: the serving checkout already has it checked out, and Git rejects `git worktree add ../enoa-merge master` with `'master' is already used by worktree at …`. Omitting the branch name lets Git create a worktree-local branch from `HEAD`:

```sh
git worktree add ../enoa-merge
cd ../enoa-merge
```

The new worktree shares the repository's object database, so no second `pnpm install` of the full dependency graph is needed for the merge itself — but its first verification run needs dependencies, so run the same first-time setup there as for a fresh clone: `pnpm install` (which also installs that worktree's Lefthook hooks; see [the worktree-local hooks note](../../.agents/notes/implemented/process/2026-07-27-worktree-local-lefthook.md)).

Run the merge and resolve conflicts:

```sh
git merge upstream/master
```

Resolution notes for this repository's recurring surfaces:

| Surface | Resolution |
|---|---|
| `pnpm-lock.yaml` | take either side, then run `pnpm install --lockfile-only` from the merge worktree to recompute |
| `.i18n.yaml` records | resolve the Markdown first, then `pnpm run verify-translation-pairing --write <pair>`; see [development.md](../development.md#git-integrations) |
| `scripts/*.baseline.json` | these are recorded inventories; keep the incoming structure, then run the gate with `--prune` after verification and commit what it rewrites |
| `packages/client/ui-sidebar` or other shared components | read the incoming commit's intent, not only the diff; a conflict may be two changes to the same lines (this fork's placement fix and an upstream rework) — check whether one makes the other obsolete before combining |
| `package.json` version fields | the dsh family shares one version; run `node --import tsx/esm scripts/release/verify.ts --family dsh` after resolving |
| `.github/workflows/e2e.yml` | delete it; the fork keeps no DeepSeek identity, so its `DEEPSEEK_API_KEY_EXTERNAL` preflight can never pass. Re-apply after every merge — see [FORK-CHANGES.md](../../FORK-CHANGES.md) |
| `plugin-compat*.yml`, `ci-master.yml` drills, `sandbox.yml` macOS legs | the first use an upstream-private action the fork cannot resolve; the second target upstream's private self-hosted pool; the third starve on this account's macOS runners. FORK-CHANGES.md owns the exact divergences |

`pre-merge-commit` runs the pairing check before Git creates the merge commit. If it rejects an otherwise clean merge, Git leaves the result staged without a commit; repair the failure and run `git commit`, or `git merge --abort`.

## 3. Verify before promoting

Run the merge worktree's checks with the same lanes CI runs, from `../enoa-merge`:

```sh
pnpm run build          # build:artifacts + build:check; artifact consumers need it
pnpm run check:ci:static
pnpm run typecheck
```

`check:ci:static` is the static lane of [ci.yml](../../.github/workflows/ci.yml): the shared static gates, the doc-sync leaves, and the module graph. It does not build, so run `pnpm run build` first when a changed surface is consumed through built output (Client `lib/` bundles, Typert contracts). For a merge touching the Windows lane's surfaces, `pnpm run build` plus `pnpm run docs:build` cover [ci-windows.yml](../../.github/workflows/ci-windows.yml)'s blocking set. Read [the pre-push checks skill](../../.agents/skills/dsh-pre-push-checks/SKILL.md) to narrow the list to the merge's actual diff; a merge that touches 3992 files justifies the full static lane, while a small one does not.

Verification is complete when the selected gates exit successfully. Where a gate fails on fork-authored code that predates the merge, fix it in the merge worktree as part of the merge, or record the reason it must stay. [The profile Agent Note](../../.agents/notes/implemented/process/2026-12-07-web-profile-without-bots.md) records one such out-of-tree consequence: the installed web profile's patch rows are not covered by repository gates, so surface removals need a manual pass over `~/.enoa/profiles/*/cordis.patch.yml`.

## 4. Promote and clean up

Only after the gates pass, move the serving checkout:

```sh
cd ../enoa-harness
git merge --ff-only enoa-merge
```

`--ff-only` moves `master` to the verified merge commit without creating a second merge commit and refuses the move if anything else landed on `master` meanwhile; re-run the merge step on top of the new head if it refuses. Then restart whatever the checkout serves, delete the worktree, and delete its branch:

```sh
git worktree remove ../enoa-merge
git branch -d enoa-merge
```

The promotion only moves source; any long-lived process or watcher serving built artifacts keeps loading the artifacts built from the pre-merge source until they are rebuilt. After promotion, run `pnpm run build` in the serving checkout and restart the serving process once, so the running tree never mixes new source with old/stale artifacts. Systemd user units with `Restart=always` (like this fork's `enoa-web.service`) come back within the unit's `RestartSec` after `systemctl --user restart`.

`git branch -d` refuses an unmerged branch, so a successful promotion deletes it; if verification passed but you promoted by other means, `-D` would silently discard the verified tree, so stop and check what happened instead.

## 5. Push and watch

Push with the lease the [rebase Agent Note](../../.agents/notes/implemented/process/2026-11-19-prefer-rebase-with-rerere.md) requires:

```sh
git push --force-with-lease=master:<observed-oid> origin master
```

A merge commit is not a rewrite, so plain `git push` works; `--force-with-lease` protects the same head without allowing a stale push either way. Read the [CI workflow](../../.github/workflows/ci.yml) runs for the pushed commit. On this fork, the `CI master` workflow's self-hosted standby drills are gated behind a `DSH_ENABLE_SELFHOSTED_DRILL` variable this repo leaves unset — upstream's private VM pool is unreachable — so the workflow completes with its hosted jobs only, and the lanes that actually report are `Release (dsh)`, `Release (vendor)`, and the Windows build; the E2E and plugin-compat workflows are removed on this fork (see the resolution table above). The repository gates run in `check:ci:static` only for pull requests; for a direct push to `master`, the in-worktree verification of step 3 is the coverage.

## Further Exploration

- [development.md](../development.md#git-integrations) — the Git hooks that run during a merge, and the pairing-record conflict path.
- [The rebase-with-rerere Agent Note](../../.agents/notes/implemented/process/2026-11-19-prefer-rebase-with-rerere.md) — the recorded-resolution mechanism and its lease rules.
- [The worktree-local hooks note](../../.agents/notes/implemented/process/2026-07-27-worktree-local-lefthook.md) — why a linked worktree needs its own hook installation.
- [The pre-push checks skill](../../.agents/skills/dsh-pre-push-checks/SKILL.md) — how to pick the smallest sufficient check set for a diff.
- [dsh-create-upgrade-guide](../../.agents/skills/dsh-create-upgrade-guide/SKILL.md) — when a merged upstream change breaks an externally perceptible surface and needs `docs/upgrade-guide/` coverage.

## Dev Note

The worktree branch name and the promotion order are this document's own tested procedure, not a tool-enforced contract: Git will happily merge in the serving checkout directly. The gate list in step 3 reflects the December 2026 merge; read `scripts/run-gates.ts` for the current composition of each lane before relying on a specific gate set.

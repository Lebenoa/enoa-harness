# Agent Note: The bots plugin ships unmounted and the web profile drops its row

Status: implemented

English | [中文](2026-12-07-web-profile-without-bots.zh.md)

## Problem

The fork mounted `@deepseek-ai/dsh-bots` only through the installed web profile's `cordis.patch.yml` (`~/.enoa/profiles/web/`), a machine-local file no repo file tracks. When the sidebar rework made upstream's shell the base and the bots group lost its section seat, the plugin kept its out-of-tree mount row pointing at a deleted package: the profile patch named a dependency the workspace no longer had, and the profile tree still carried the stale `link:` dependency and lockfile entry. Nothing in the repository explained where that mount lived or why it differed from the bundles.

## Decision

The repository ships the bots capability unmounted: `packages/experimental/bots` is deleted, and no bundle patch or tracked overlay mounts it. The installed web profile is machine state, not repo state: its `cordis.patch.yml` no longer carries the bots insert row, its `package.json` no longer links the deleted package, and its lockfile no longer references it. The profile's notification-sound, model-provider, and trusted-host rows remain as they were — they are the deployment's own settings, out of this repository's scope.

Reintroducing bot teammates means restoring the package from git history (the last commit carrying it precedes the sidebar revert "refactor(client): revert ui-sidebar to upstream and remove the bots plugin") and re-adding an insert row to the profile patch:

```yaml
- insert:
    - id: bots
      name: '@deepseek-ai/dsh-bots'
      config:
        provider: <provider>
        model: <model>
```

Bot registry data under the Harness home (`bots/`) is untouched by either direction; the package owns its files, and removal deletes no data.

## Alternatives considered

**Keep the package but unmount it.** An unmounted experimental package stays in the release family, the hygiene gates, and the catalog generators while serving nobody. The plugin's only consumer was the web profile mount; with the sidebar seat gone, its surface had no entry point.

**Track the profile patch in the repository.** The patch carries deployment-local values (provider routes with account base URLs, notification sound choice, trusted hosts). Committing it would move machine credentials and personal settings into the repo, and every deployment of the fork would need a different file.

**git-init the profile tree.** Versioning `~/.enoa/profiles/web` in place records machine state but leaves the repository unable to explain the fork's deployment shape, and the tree contains generated and secret-bearing neighbors (`node_modules`, `.credentials.yaml` siblings) that should never enter version control.

## Consequences

The sidebar renders upstream's shell with the fork brand: no Bots group, no Home-import banner section (the banner rode the same deleted `sidebar.sections` slot; the Home migration panel and its navigation row remain). `check:ci:static` no longer sees the bots package in the name-exception map, the config catalog, the plugin-package reference, or the entry-export allowlist. The web profile's stale `@deepseek-ai/dsh-bots` dependency and lockfile entry are pruned; a future `pnpm install` in the profile tree cannot resurrect the link. The old patch is recoverable from the profile's own timestamped `cordis.patch.yml.bak-*` copies.

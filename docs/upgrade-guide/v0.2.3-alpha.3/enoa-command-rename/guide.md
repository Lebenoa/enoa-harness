---
kind: upgrade-guide
description: "The product launcher is `enoa`, its harness home defaults to `~/.enoa`, and the home override is `ENOA_HOME`; an existing `~/.dsh` is adopted so user data keeps working."
---

# Launcher and harness home rename

## Change

The command is `enoa`; the `dsh` binary is no longer installed. Every launcher invocation keeps its flags and arguments, so only the command word changes:

```sh
enoa web
enoa --profile headless "run the tests"
enoa plugin --profile tui add <package>
```

The harness home defaults to `~/.enoa`, and `ENOA_HOME` overrides it. `DSH_HOME` is no longer read.

The package scope is unchanged: installed packages are still `@deepseek-ai/dsh-*`, and profile and bundle manifests still declare their fields under `dsh` (`dsh.profile.bundles`, `dsh.bundle.patch`, `engines.dsh`). Plugin tooling keeps the `--dsh-version` flag because it takes a DSH runtime version.

Diagnostics, skipped-bundle reports, and profile warnings now start with `enoa:` instead of `dsh:`.

## Migration

1. Replace the command word in scripts, CI jobs, shell aliases, and service units: `dsh` becomes `enoa`. In this repository the source-launch script is now `pnpm enoa`.

   An older release installed globally keeps answering to `dsh`, so a stale habit starts that installation instead of your checkout: `pnpm dsh web` runs the globally installed CLI, which cannot resolve bundles or accept configuration written for this version. Its diagnostics and home path name the other installation, which is how to tell the two apart.

2. If you export `DSH_HOME`, rename the variable to `ENOA_HOME` and keep the same value. A launcher that resolves no home keeps using an existing `~/.dsh` by itself: the first run adopts that directory, exports its path as `ENOA_HOME`, and leaves every profile, session, credential, and attachment in place. Creating `~/.enoa` or setting `ENOA_HOME` ends that adoption, so a `~/.enoa` holding only freshly generated template profiles shadows the home that holds your data until you delete it or point `ENOA_HOME` at the old directory.

3. Boot one profile and confirm the printed diagnostics and the home path:

   ```sh
   enoa web --help
   ```

Rolling back means reinstalling the previous version; user data is untouched, because the adopted home is the same directory the previous version wrote and no file moves during adoption.

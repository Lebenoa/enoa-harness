---
kind: upgrade-guide
description: "Enoa stops adopting `~/.dsh` on its own; `enoa home import` copies that home into `~/.enoa` on request, and `--adopt-legacy-home` keeps the old shared-home behavior."
---

# Harness home isolation and guided migration

## Change

Starting Enoa no longer points itself at an existing `~/.dsh`. The harness home defaults to `~/.enoa`, and a fresh install creates it without reading or writing the pre-rename directory.

This matters because the two harnesses now write different formats into one home. Sessions carry a format version whose migrations run forward only, settings gain keys the older build rejects, and a profile lists bundles only one of them ships. Sharing a home therefore breaks the older installation, and a test install should never do that to a working one.

Migrating is an explicit command:

```sh
enoa home import --dry-run   # print the plan, copy nothing
enoa home import             # copy sessions, credentials, attachments, plugins
```

The import copies; it never moves, renames, or deletes anything in the source home. An existing target path is skipped, so a second run changes nothing and an earlier import is reported rather than repeated.

## Migration

1. **Switching from the pre-rename harness.** Run `enoa home import`. The old home stays usable, so both installations keep working while you decide. Remove `~/.dsh` yourself once you no longer need it.

2. **Keeping one shared home on purpose.** Start the launcher with `--adopt-legacy-home`:

   ```sh
   enoa web --adopt-legacy-home
   ```

   That flag restores the previous behavior: the launcher adopts `~/.dsh` and exports it as `ENOA_HOME`. Only do this when the other installation is not in use, for the format reasons above.

3. **Importing while the other harness runs.** The command refuses and names what it saw — a lock file, or a session store written moments ago — because a copy taken mid-write can capture a half-written store. Close the other harness, or pass `--force` and accept that risk.

   `rm ~/.enoa` returns to a fresh start, and a copied home leaves `~/.dsh` intact throughout, so no step here needs an undo.

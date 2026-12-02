---
description: "The migration panel: what `enoa home import` would copy from the pre-rename harness home, with the action that copies it, reading the Host's owner-only routes."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-home-import

## Summary

The browser half of the guided home migration. One page in the main panel surface, reachable from the sidebar navigation list, that lists every category the Host would copy or skip, warns when the previous home looks in use, and applies the import. It reads and writes only through `/home-import/api`, so the panel and `enoa home import` report the same plan.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

-----

<a id="use-this-package"></a>
## Use this package

The mounted Web bundle already includes this package. It registers two slots:

| Slot | What it contributes |
|---|---|
| `sidebar.panellist` | One navigation entry labelled from this plugin's dictionary |
| `main` | The page keyed `home-import`, which the entry opens |

The page starts empty, fills from `GET /home-import/api/status`, and posts `{ force }` to `apply`. Import stays disabled while the Host reports the source in use; **Copy anyway** appears in that state and sends `force: true`, which is the same decision the command's `--force` records.

## Understand the implementation

The plugin injects `slots` and `locale`, registers its eight dictionaries in one effect, and binds a translator once. The page keeps its own request state — loading, the last plan, the last message — because nothing else observes it.

Availability needs no flags: when the Host has no pre-rename home, status reports `sourceExists: false`, the page says there is nothing to import, and the entry stays harmless.

## Model Experience

None, as the panel renders Host state in the browser and registers nothing model-facing.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

- The panel lists categories, not individual files; a count or size per category is deferred.
- A source home that looks in use is reported as a warning with an override, not blocked outright, because only the person knows whether the other harness is really running.
- There is no first-run banner: the panel is reachable from the sidebar list only.

### Dev Note

The page fetches rather than threading a Remote service through the client assembly: the migration is a rare, owner-level action with no per-session data, and a route keeps the browser half free of generated transport types. The tradeoff is that the panel duplicates the CLI's display wording instead of sharing it, which is why both read the same plan from the engine rather than formatting from their own scan.

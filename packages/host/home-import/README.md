---
description: "Serves the guided migration of a pre-rename harness home to the Web client: status, in-use signals, and the copy the CLI also performs."
kind: "package-reference"
---

# @deepseek-ai/dsh-home-import

## Summary

The Web half of `enoa home import`. It exposes two owner-only routes over the same plan/apply pair the command uses, so the panel and the terminal cannot disagree about what would be copied. Nothing here writes to the source home: the migration is a copy, which lets the pre-rename harness keep running beside this one.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

-----

<a id="use-this-package"></a>
## Use this package

Mount it beside the Web server in any composition that serves the client:

```yaml
- name: '@deepseek-ai/dsh-home-import'
```

| Route | Method | Answers |
|---|---|---|
| `/home-import/api/status` | GET | Source and target homes, whether an import already happened, in-use signals, and one step per category |
| `/home-import/api/apply` | POST | `{ force }`; refuses a live source without it, then copies |

Both routes require an authenticated **owner** peer. A guest receives `403`, because the source home holds credentials.

| Config key | Default | Meaning |
|---|---|---|
| `source` | the pre-rename home | Home to import from |
| `target` | the current home | Home to import into |

## Understand the implementation

The plugin is a function plugin: `name`, `inject = ['webServer']`, `Config`, and `apply`. It owns no state — every request recomputes the plan from the two homes, so a second request after another harness writes is never stale.

The engine lives in `@deepseek-ai/dsh-home-paths`: `planHomeImport` reports what would move, `applyHomeImport` copies with skip-on-conflict and writes a receipt, and `detectHomeInUse` reports lock files and a recently written session store.

## Model Experience

None, as the routes serve the browser client and this package registers nothing model-facing.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

- Profiles are not carried: they must be re-derived from this harness's bundles, so porting customised rows is deferred.
- The in-use probe reads locks and session-store recency; it cannot prove a process is idle.
- The panel that consumes these routes is not part of this package.

### Dev Note

The routes recompute their plan per request instead of caching one: a migration is a rare, deliberate action, and a cached plan could describe a home that another harness has since changed. The source home is never written, which is what lets the pre-rename installation keep running; that property is why this is a copy rather than a rename, a junction, or an environment alias.

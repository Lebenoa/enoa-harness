---
description: "The fallback-chain search provider for ctx.web: one registered `auto` provider that runs the deployment's configured chain of registered search providers in order."
kind: "package-reference"
---

# @deepseek-ai/dsh-web-search-auto

English | [中文](README.zh.md)

## Summary

`dsh-web-search-auto` registers one search provider under the id `auto` that runs a configured chain of the other registered search providers: each search tries the chain members in order and advances on every failure, so a deployment combines a paid provider with a keyless fallback without writing orchestration of its own. Costs follow whichever member answers. The base bundle mounts it and pins the web service's `searchProvider: auto`; `dsh-tool-web` owns the model-facing `web_search` tool.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Mount the provider in a composition that already loads the web service; it registers as the `auto` search provider, and the base bundle pins it with `searchProvider: auto`. The provider is selectable immediately and answers readiness per search through its members. Its `chain` field names the member ids, comma-separated, tried first-to-last; the shipped default is `parallel, exa`, and the Web search settings page edits the same field under the chain panel.

### When to choose it

Choose this provider when a deployment wants web search to survive one backend's failure or rate limit: a keyless provider first and a paid one as backup, or the reverse. It is not a parallel dispatcher — members run one at a time, and a search is only as fast as the members it needs.

### Minimal configuration

```yaml
- name: '@deepseek-ai/dsh-web'
  config:
    searchProvider: auto
- name: '@deepseek-ai/dsh-web-search-auto'
  config:
    chain: parallel, exa
```

| Field | Default | Meaning |
|---|---|---|
| `chain` | `parallel, exa` | Comma-separated registered provider ids, tried in order; unknown names are skipped with a warning |

The generated [configuration catalog](../../../docs/config-catalog.md#deepseek-aidsh-web-search-auto) is the exhaustive source for every accepted field and its JSDoc.

### What a search returns

The first member that answers successfully supplies the result unchanged: `auto` adds nothing and rewrites nothing, so a member's sources, snippets, and summaries reach the model exactly as that member documents. A member whose id the registry does not hold is skipped with a logged warning, and an id that resolves to an unavailable member advances the chain like any other failure.

### Failures and recovery

A member failure advances the chain — endpoint errors, rate limits, missing credentials, unavailability — because "this backend cannot serve now" is what the next member answers. The caller's own cancellation (`WEB_ABORTED`) is never retried, whether a member wraps it or not: an unwrapped abort, or a member that fails after the caller's signal has aborted, surfaces as `WEB_ABORTED` and no later member runs. A chain that names no member warns on every search and fails with `no chain member could run`. When every member fails, the search fails with an aggregated error naming each attempt, in chain order.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

This section explains the design decisions behind the provider; the observable behavior is fully covered in [Use this package](#use-this-package).

### Design philosophy

Resolve late, advance on anything. Members are resolved through the registry at search time, not at registration, so providers that mount or unmount after this one join or leave the chain without touching it. Every member failure advances — the chain distinguishes only the caller's own cancellation — and a skip never fails a search. The chain adds no result mapping: the first successful member's answer is the search's answer.

### Source map

| File | Role |
|---|---|
| [`src/index.ts`](src/index.ts) | Plugin entry: config schema, live chain reads, provider registration |
| [`src/chain.ts`](src/chain.ts) | The `AutoSearchProvider`: ordered member dispatch, skip warnings, aggregated failure |

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

Read these pages when the package-level contract is not enough. They move from the shared vocabulary to the service, the model-facing tools, and the design rationale.

- [Web subsystem](../../../docs/subsystems/web.md) — the exhaustive search request/result vocabulary and error codes.
- [Web package map](../README.md) — the package family and each role.
- [dsh-web](../web/README.md) — the web service this provider registers into and the registry the chain reads.
- [dsh-tool-web](../tool-web/README.md) — the model-facing `web_search` tool.
- [Generated configuration catalog](../../../docs/config-catalog.md#deepseek-aidsh-web-search-auto) — every accepted config field and its source declaration.

-----

<a id="model-experience"></a>
## Model Experience

Indirectly, through `dsh-tool-web`, which renders the answering member's sources under its search-result wrapper while the chain order and member identities remain hidden. A total failure reaches the model as the aggregated error's coded message.

#### KV Cache effect

No direct invalidation; the named consumer owns any request-prefix changes.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>


These limits define when the provider is unsafe or a poor fit. They are current package constraints.

- **A double failure doubles the latency** — two sequential member requests run before an error surfaces; the chain never races members in parallel.
- **No per-member results** — the chain returns the first successful member's answer; it cannot merge or rank results across members.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>

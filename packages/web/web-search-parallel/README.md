---
description: "The Parallel Web Search backend for ctx.web: how deployments mount paid web search authenticated by a Parallel API key."
kind: "package-reference"
---

# @deepseek-ai/dsh-web-search-parallel

English | [中文](README.zh.md)

## Summary

With `dsh-web-search-parallel`, the harness can run web searches through Parallel and get citeable sources with excerpts, without any DeepSeek credential and with no sign-in: the default path uses Parallel's public keyless Search endpoint under its shared rate limits. An optional API key raises those limits and bills each search to its Parallel account. The provider is the search backend the base bundle mounts by default; `dsh-tool-web` owns the model-facing `web_search` tool.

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

Mount the provider in a composition that already loads the web service; it registers as the `parallel` search provider, and the base bundle pins it with `searchProvider: parallel`. It is ready immediately — no key, no login. Setting the `PARALLEL_API_KEY` environment variable or storing the key under the same credential reference only raises the rate limits and moves billing to the key's account.

### When to choose it

Choose this backend when a deployment needs web search that bills its own Parallel account instead of a model provider's: one HTTP request per search, no auxiliary model call, and a credential that rotates through the credentials store or the launch environment.

### Minimal configuration

```yaml
- name: '@deepseek-ai/dsh-web'
  config:
    searchProvider: parallel
- name: '@deepseek-ai/dsh-web-search-parallel'
```

| Field | Default | Meaning |
|---|---|---|
| `apiKeyEnv` | `PARALLEL_API_KEY` | Credential reference of the optional Parallel API key |
| `mode` | `advanced` | Search preset the paid API runs (`turbo`, `fast`, `basic`, `advanced`) |

The generated [configuration catalog](../../../docs/config-catalog.md#deepseek-aidsh-web-search-parallel) is the exhaustive source for every accepted field and its JSDoc.

### What a search returns

A successful call yields a `WebSearchResult` whose sources keep the backend's order: each URL with its title when available, the first excerpt as the display `snippet`, the joined excerpts as the model-facing `summary`, and the estimated publication date when the API supplies one. The seam truncates sources to the request's `maxResults`.

### Failures and recovery

Failures throw `WebError` with a machine-routable code: `WEB_PROVIDER_CREDENTIAL_MISSING` when the API rejects the key (HTTP 401/403), `WEB_PROVIDER_ERROR` for other endpoint failures, malformed bodies, and the keyless endpoint's shared rate limit (HTTP 429, whose message names a configured key as the recovery), and `WEB_ABORTED` on cancellation. A request that carries the key never follows a redirect, so the key cannot reach another origin.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

This section explains the design decisions behind the provider; the observable behavior is fully covered in [Use this package](#use-this-package).

### Design philosophy

One request, one mapping, two transports. The provider sends the search query as the `search_queries` single-element array. With a key it reads the key through the shared credentials helpers (`resolveCredentialRef`, `credentialRefConfigured`, `normalizeApiKey`) so a mounted credentials service is authoritative and only its absence falls back to the launch environment. Without a key it calls Parallel's public Search MCP endpoint keylessly; that endpoint requires an `objective`, which the query also supplies, and answers a result the same shape as the paid API. Both paths validate every response field before projecting it; nothing from a response reaches an error message except the backend's own failure detail.

### Source map

| File | Role |
|---|---|
| [`src/index.ts`](src/index.ts) | Plugin entry: config schema, credential resolution, provider registration |
| [`src/provider.ts`](src/provider.ts) | The `ParallelSearchProvider`: paid and keyless dispatch, redirect rejection, response validation |

### Redirect policy

The paid path's fetch runs with `redirect: 'error'`, so a redirect response fails the search before any target is contacted. This is the web group's rule for credential-bearing providers: the configured endpoint necessarily receives the key, and no other origin ever does. The keyless path sends no credential.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

Read these pages when the package-level contract is not enough. They move from the shared vocabulary to the service, the model-facing tools, and the design rationale.

- [Web subsystem](../../../docs/subsystems/web.md) — the exhaustive search request/result vocabulary and error codes.
- [Web package map](../README.md) — the package family and each role.
- [dsh-web](../web/README.md) — the web service this provider registers into.
- [dsh-tool-web](../tool-web/README.md) — the model-facing `web_search` tool.
- [Generated configuration catalog](../../../docs/config-catalog.md#deepseek-aidsh-web-search-parallel) — every accepted config field and its source declaration.

-----

<a id="model-experience"></a>
## Model Experience

Indirectly, through `dsh-tool-web`, which renders this provider's sources under its search-result wrapper while the endpoint, key, and request shape remain hidden. A failure reaches the model as its coded message.

#### KV Cache effect

No direct invalidation; the named consumer owns any request-prefix changes.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>


These limits define when the provider is unsafe or a poor fit. They are current package constraints.

- **The keyless path shares one rate limit with every other keyless caller** — a 429 fails the search and names a configured key as the recovery; there is no local pacing and no per-deployment quota.
- **One query per request** — the seam's `query` supplies both `objective` and the single `search_queries` entry; the API's multi-query feature is not exposed.
- **No fetch** — Parallel's Extract API is not mounted; `web_fetch` keeps the anonymous `http` fetch provider.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>

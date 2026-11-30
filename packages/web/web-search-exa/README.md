---
description: "The Exa web search backend for ctx.web: how deployments mount keyless web search through Exa's public MCP endpoint, with an optional API key for higher limits."
kind: "package-reference"
---

# @deepseek-ai/dsh-web-search-exa

English | [中文](README.zh.md)

## Summary

With `dsh-web-search-exa`, the harness can run web searches through Exa's public Search MCP endpoint and get citeable sources with highlights, without any DeepSeek credential and with no sign-in. The default path is keyless under Exa's shared rate limits; an optional API key is sent with the same request to raise them. Mount it alongside the default Parallel provider when a second keyless backend should be selectable; `dsh-tool-web` owns the model-facing `web_search` tool.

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

Mount the provider in a composition that already loads the web service; it registers as the `exa` search provider and is ready immediately — no key, no login. Setting the `EXA_API_KEY` environment variable or storing the key under the same credential reference only raises the rate limits; the key travels with the request to Exa's MCP endpoint.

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
| `apiKeyEnv` | `EXA_API_KEY` | Credential reference of the optional Exa API key |

The generated [configuration catalog](../../../docs/config-catalog.md#deepseek-aidsh-web-search-parallel) is the exhaustive source for every accepted field and its JSDoc.

### What a search returns

A successful call yields a `WebSearchResult` whose sources keep the backend's order: each URL with its title when available, the first highlight line as the display `snippet`, the full highlights as the model-facing `summary`, and the publication date when the report supplies one. The seam truncates sources to the request's `maxResults`.

### Failures and recovery

Failures throw `WebError` with a machine-routable code: `WEB_PROVIDER_ERROR` for endpoint failures, malformed bodies, an MCP-level error result, and the keyless endpoint's shared rate limit (HTTP 429, whose message names a configured key as the recovery), and `WEB_ABORTED` on cancellation. A request that carries the key never follows a redirect, so the key cannot reach another origin.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

This section explains the design decisions behind the provider; the observable behavior is fully covered in [Use this package](#use-this-package).

### Design philosophy

One request, one mapping. The provider sends the search query as the MCP tool's `query` argument and reads the optional key through the shared credentials helpers (`resolveCredentialRef`, `normalizeApiKey`) so a mounted credentials service is authoritative and only its absence falls back to the launch environment. The endpoint answers Server-Sent Events; the client parses the JSON-RPC frames, and the tool's answer is either structured JSON or a formatted text report whose `Title:`-delimited blocks project into sources. Blocks without a URL are skipped rather than failing the search; nothing from a response reaches an error message except the backend's own failure detail.

### Source map

| File | Role |
|---|---|
| [`src/index.ts`](src/index.ts) | Plugin entry: config schema, credential resolution, provider registration |
| [`src/provider.ts`](src/provider.ts) | The `ExaSearchProvider`: MCP dispatch, SSE parsing, text-report projection, redirect rejection |

### Redirect policy

The fetch runs with `redirect: 'error'`, so a redirect response fails the search before any target is contacted. This is the web group's rule for credential-bearing providers: the configured endpoint necessarily receives the key, and no other origin ever does. The keyless path sends no credential.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

Read these pages when the package-level contract is not enough. They move from the shared vocabulary to the service, the model-facing tools, and the design rationale.

- [Web subsystem](../../../docs/subsystems/web.md) — the exhaustive search request/result vocabulary and error codes.
- [Web package map](../README.md) — the package family and each role.
- [dsh-web](../web/README.md) — the web service this provider registers into.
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

- **One query per request** — the seam's `query` is the tool's whole argument; Exa's other MCP tools (fetch, people, companies) are not exposed.
- **The text report is an informal contract** — the keyless tool answers formatted text, not JSON, so a report layout change can drop sources (never inject them); the `Title:`-block parser is the compatibility surface.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>

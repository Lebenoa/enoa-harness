---
description: "Models settings page for the Enoa Harness web client: configure the providers the deployment mounts, their credentials, and their model lists."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-settings-models

English | [中文](README.zh.md)

## Summary

The Models page configures the model providers a deployment mounts. It joins the LLM provider directory, the Settings document, and credential descriptions into one snapshot, lists only providers that currently exist, and lets the user edit a provider's key, endpoint, models, and reasoning levels. Enoa ships no built-in provider and no onboarding wizard: a fresh install with no `llm-pi-ai` profiles shows an empty page until the deployment or user adds one.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

<a id="use-this-package"></a>
## Use this package

Open **Settings → Models**. Each row is one registered provider. A row with an editable configuration shows its API key field, endpoint, retry policy, and model catalog; a route without an installed catalog states that it serves the whole built-in catalog. **Add provider** creates a custom pi-ai route with a provider id, display name, API protocol, base URL, models, and an optional credential reference.

A typed API key is written through the credentials service and never read back. Model rows edit `id`, display name, context window, maximum output tokens, input types, and, where the adapter supports them, reasoning-effort levels. Unrelated fields in `cordis.patch.yml` survive edits. Every write validates against the namespace schema, and a refused write leaves the previous value in place.

The page never creates a provider row from nothing: a deployment composes `llm-pi-ai` (or its own adapter) and supplies provider profiles. The selection a session uses comes from the model picker or the `agent-default-model` entry, not from this page's layout.

<a id="understand-the-implementation"></a>
## Understand the implementation

`ModelsSection` registers the `settings.section` entry (`models`, order 10). `ModelsSettingsStore` derives one snapshot from `ctx.configForms`, `ctx.remote.llm`, and the credential describe read, and refreshes on settings, credential, and adapter invalidations plus `connection/reset`. `ProviderEditor` stages edits per provider and writes through the shared configuration forms; provider cards can be extended through `settings.models.provider-card` and footer entries. The page contains no vendor-specific card or onboarding step.

## Further Exploration

- [LLM](../../llm/llm/README.md) — the provider directory and adapter contract.
- [pi-ai](../../llm/llm-pi-ai/README.md) — the multi-provider adapter this page configures.
- [Settings](../ui-settings/README.md) — the shared configuration forms.
- [Credentials](../../credentials/README.md) — the write-only key boundary.

<a id="model-experience"></a>
## Model Experience

None, as the package is a browser settings surface that registers no prompt, tool, or Session event.

#### KV Cache effect

None; the page changes provider configuration, not request content by itself. A changed default model affects later requests through the model picker.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Enoa provides no built-in provider, so the page is empty until a deployment composes an adapter and profiles.
- Provider-specific advanced fields that have no editor remain `cordis.patch.yml` configuration.

### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>

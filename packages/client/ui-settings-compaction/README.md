---
description: "Settings for global and exact-model context compaction policies on the enoa web client's Plugins and Models pages."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-settings-compaction

English | [中文](README.zh.md)

## Summary

Open **Plugins** and select **Context compaction** to edit global pressure, retention, summary-output, and retry settings. In **Settings → Models**, open a provider card to edit exact model overrides. Both editors stage changes until Save; failed or invalid drafts remain visible, and reset restores the composition defaults. The pages appear while the Host serves the `compaction-basic` namespace.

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

The **Context compaction** card in the Official group owns the global policy. **Settings → Models** owns exact provider/model overrides. Expand a model row to edit pressure threshold, headroom, retained tail, summary route and output cap, or retry counts. Empty fields inherit the global policy. Save writes one provider's complete model-policy set; a failed save leaves the draft in place, and individual field resets clear only that override.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

The browser half shares one `configForms` scope between the Plugins card and the Models provider-card extension. `CompactionModelPoliciesController` stages one provider at a time and replaces the volatile `modelPolicies` array in one mutation, preserving composition and user rows owned by other providers. Field reset restores a composition value when present and otherwise removes that field from the user override. The Models page supplies model ids from the installed catalog and configured provider profiles; an id can also be entered directly. Both components register through Slots and share the package's `settings.compaction` dictionary.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [ui-plugin-manager](../ui-plugin-manager/README.md) — the Plugins page and the `plugins.item` slot the page registers into.
- [ui-settings](../ui-settings/README.md) — the settings scope and the served-namespace watch the page rides.
- [ui-primitives](../ui-primitives/README.md) — the settings form model and fields the page renders.
- [compaction-basic](../../compaction/compaction-basic/README.md) — the backend whose `compaction-basic` namespace this page edits.

-----

<a id="model-experience"></a>
## Model Experience

None, as the package is a browser-side settings surface that registers no model surface.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- **Automatic compaction switch** — `auto` remains a cordis.yml composition setting because changing it reloads the backend.
- **Catalog suggestions** — model IDs are suggestions, not validation. The backend matches the exact provider/model pair and accepts IDs absent from the current catalog.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>

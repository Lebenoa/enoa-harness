---
description: "Settings page of the context compaction backend on the enoa web client's Plugins page: pressure, retention, and retry tuning of the compaction-basic namespace."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-settings-compaction

English | [中文](README.zh.md)

## Summary

Open **Plugins** in the sidebar and select **Context compaction** in the Official group to tune when the compaction backend condenses conversation history: the pressure threshold and headroom, how much recent tail stays verbatim, the summary output cap, and the retry counts. The page stages what is typed and writes it only on save, marks a value the user overrode, and offers to reset it to the deployment's default. The page exists while the Host serves the `compaction-basic` namespace.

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

The **Context compaction** card in the Official group opens the page. **Pressure threshold** and **Headroom** decide when compaction begins; **Retained tail** keeps the recent conversation verbatim as a fraction or an absolute token budget; **Summary output cap** bounds the auxiliary summarization request; **Pressure retries** and **Overflow retries** bound the extra condensation attempts. Each field renders its effective value, and once overridden carries an **Overridden** badge with **Reset to default** beside it. Nothing is written until **Save**; leaving the page drops the draft, an empty field saves as a reset, and text that is not a number blocks the save and says so under the field. A save takes effect on the running backend without remounting it.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

The Host half is an empty `apply`, present only so the package holds a Loader row the client module system serves the browser half for. The browser half binds the `compaction-basic` namespace through `ctx.configForms.get`, keeps the staged form in `CompactionCardController` over the shared `SettingsFormModel` of `ui-primitives`, and registers `CompactionCard` into the Plugins page's `plugins.item` slot through `ctx.configForms.whileServed`. The page's copy lives in this package's `settings.compaction` dictionary.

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

- **Top-level policy only** — the per-model `modelPolicies` table and the `auto` switch stay cordis.yml composition concerns and have no field here; changing them reloads the backend.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>

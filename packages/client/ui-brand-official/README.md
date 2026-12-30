---
description: "Enoa Harness sidebar brand artwork: a neutral mark and product name for official client builds."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-brand-official

English | [中文](README.zh.md)

## Summary

An `official` client build fills the sidebar brand slots with a neutral **E** mark and the **Enoa Harness** name. Other build profiles keep the shell fallbacks, whose label is also Enoa Harness. The package ships no home-page mascot, canvas renderer, or image asset, and it adds no model requests.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

<a id="use-this-package"></a>
## Use this package

The Web and Desktop compositions mount this plugin. `DSH_CLIENT_BUILD_PROFILE=official` registers the sidebar mark and name; any other value leaves the shell's fallback mark and local-build label in place. Branding is presentation only: no conversation, composer, or Session state changes.

<a id="understand-the-implementation"></a>
## Understand the implementation

`src/client/index.ts` registers `sidebar.brand.mark` and `sidebar.brand.name` inside nested `ctx.slots.inject()` calls, so the occupants appear whether the plugin activates before or after the sidebar declaration and withdraw together when it collapses. `src/client/Brand.tsx` renders the mark as a sized, decorative span and the name as text; plain CSS-module classes use theme tokens. There is no canvas, pointer handling, or asset route.

## Further Exploration

- [Sidebar](../ui-sidebar/README.md) — the brand slots and their fallback label.
- [Theme](../ui-theme/README.md) — the tokens the mark and name use.

<a id="model-experience"></a>
## Model Experience

None, as the package contributes only sidebar presentation.

#### KV Cache effect

None; the package assembles and sends no model request.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- The mark is a plain **E** glyph, not final artwork; replacing it is a visual change inside `Brand.tsx`.
- The home-page decoration is intentionally absent, so the blank home has no animated background.

### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>

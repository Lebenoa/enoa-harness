---
description: "Records a persistence type transition and its compatibility acknowledgement."
kind: persistence-change
---

# 2026-12-07-elided-declaration

English | [中文](2026-12-07-elided-declaration.zh.md)

## Summary

A tool declaration in the session request header may now carry `elidedDeclaration: true`, declaring a tool with its name and description but an empty parameter schema so it stays callable on every provider while its real parameters remain out of the request; absence keeps the previous behavior of declaring the full parameter schema.

## Table of Contents

- [Declaration](#declaration)
- [Compatibility](#compatibility)
- [Verification](#verification)
- [Dev Note](#dev-note)

<a id="declaration"></a>
## Declaration

```yaml persistence-change
schemaVersion: 1
id: 2026-12-07-elided-declaration
baseline: false
changes:
  - root: "event:request/header"
    previous: "2026-09-16-session-format-v4"
    after: "8cd3078cc12022c7d9c3385d4973e7fa807ae554b0def531ab9bb9559e321fa0"
    decision: same-version
```

<a id="compatibility"></a>
## Compatibility

Existing records carry no `elidedDeclaration` and keep their meaning: the tool declares its full parameter schema in the request as before. A record with the flag declares the tool with an empty `parameters` object, which adapters replace with an elided object while the model discovers the real schema through the discovering tool. Readers that predate the flag ignore the extra property and read the declaration exactly as before; writers that predate it never emit it, so same-version reading stays safe under the optional-property rule of the session reader review.

<a id="verification"></a>
## Verification

detected and sealed by `verify-persistence-changes`; `verify-persistence-catalog` passes with the acknowledgement in place, and the request-header tool schema tests and repository typecheck pass on the merged tree.

<a id="dev-note"></a>
## Dev Note

None.

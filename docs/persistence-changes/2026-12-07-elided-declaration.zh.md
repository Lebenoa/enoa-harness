---
description: "记录持久化类型更改及其兼容性确认。"
kind: persistence-change
---

# 2026-12-07-elided-declaration

[English](2026-12-07-elided-declaration.md) | 中文

## 概述

会话请求头部中的工具声明现在可以携带 `elidedDeclaration: true`，以名称与描述声明工具但参数 schema 为空，使其在所有提供方上都可调用而真实参数不进入请求；缺省时保持原有行为，即声明完整的参数 schema。

## 目录

- [声明](#declaration)
- [兼容性](#compatibility)
- [验证](#verification)
- [开发备注](#dev-note)

<a id="declaration"></a>
## 声明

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
## 兼容性

已有记录不携带 `elidedDeclaration`，其含义不变：工具照旧在请求中声明完整参数 schema。带该标志的记录以空 `parameters` 声明工具，适配器将其替换为省略对象，模型通过发现工具获取真实 schema。早于该标志的读取方忽略此附加属性，与原样读取结果一致；早于它的写入方从不输出该标志，因此在会话读取方评审的可选属性规则下，同版本读取保持安全。

<a id="verification"></a>
## 验证

由 `verify-persistence-changes` 检测并封存；加入该确认后 `verify-persistence-catalog` 通过，请求头部工具 schema 测试与仓库类型检查在合并后的树上通过。

<a id="dev-note"></a>
## 开发备注

无。

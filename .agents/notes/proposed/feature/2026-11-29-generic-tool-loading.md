# Agent Note: Zero-catalog tool search for token-lean presets

Status: proposed

English | [中文](2026-11-29-generic-tool-loading.zh.md)

## Problem

Every visible tool definition is sent with every request. The parameter schema is most of a definition's size, and a full catalog can spend tens of thousands of tokens before the conversation starts. MCP servers can hide their tools behind a loader, and the LLM layer already projects tool additions per provider, but native tools have no preset-level way to hide the long tail. The fork wants a preset where the model knows only that tools exist and discovers them by search.

## Proposal

A new root registry (`@deepseek-ai/dsh-tool-search`, name to confirm) presents one eager tool, `search_tools`, and hides every other visible definition from the request entirely: no name, no description, no schema, and no `deferLoading` declaration. The system prompt carries one section:

> You have N tools available, but their names, descriptions, and schemas are not sent to you. Call `search_tools` with a description of the capability you need.

- `search_tools(query)` ranks the hidden visible set by tool name, description, and optional keywords, then returns **at most three** matches: each exact name and description, never the parameter schema. It never returns a tool the agent's restrictions hide. Fewer than three matches are returned as they are; no match says so and invites different words.
- `get_tool_schema(name)` validates the name against the hidden set, registers that definition in the calling Agent's scope, and returns its full parameter schema with a note that the tool is now callable. The Agent loop already logs a `developer/message` with `tool-addition`, and `projectToolUpdates` delivers the definition once per provider: Anthropic `tool_addition`, Codex `tool_search_output`, Chat Completions a system message.
- Discovery is two steps: search, then read the schema of the chosen tool. After the schema read the tool stays in the Agent's list, so later calls need no further discovery.
- `N` counts the hidden visible tools and changes only when the registry or restrictions change.

Providers without `toolUpdate` receive loaded definitions in full on the following request. That costs what today's catalog costs after the first load, so the fallback loses savings but never loses capability.

An eager core is a preset choice, not a package requirement: keeping shell, read, edit, and search eager removes the discovery turn from every session at the cost of their schemas. The fully hidden form is the default this note targets.

## Alternatives considered

**Prompt catalog of every tool's name and summary.** It is more discoverable and still much smaller than full schemas, but the catalog grows with the tool set and can approach the schema cost for long descriptions.

**Combined search-and-load.** Auto-loading the top three matches saves the schema-read round, but commits tokens and prefix changes before the model has seen any schema, and an irrelevant match pollutes the catalog.

**Generic `call_tool(name, arguments)`.** Search and schema reads would not need registration, but the model loses native tool definitions, per-tool approvals, and the provider's own function-calling path.

**Provider-native `deferLoading` for every tool.** It still sends names and descriptions, and activating a declaration needs a provider tool-search tool or an explicit-addition path the agent loop does not emit today.

**Permissive empty schemas for every tool.** Sends a name, description, and `{ "type": "object", "additionalProperties": true }` per tool; keeps everything callable and cache-stable, but the model guesses argument names and retries on validation errors.

**Static lean presets.** Fewer tools, no discovery, and deferred capabilities are simply absent.

## Consequences

The initial request shrinks to one tool schema plus one paragraph, so savings approach the whole catalog. The costs are discoverability and turns: a new capability needs a search round plus a schema-read round before the call, and a search whose vocabulary misses the tool costs another search. Tool descriptions must use task language (`read an image`, `apply a patch`), not implementation names. The schema read returns the full schema in the tool result and then sends the same definition in the next request header, so that tool's schema is paid twice in the turn that loads it and once thereafter; a session that loads most of the catalog converges on today's cost. Search and schema results are tool results in the history, and loaded definitions follow the MCP loader's semantics: agent-scoped, withdrawn with the mounting generation, never inherited by subagents, forks, or resumed Sessions. Each load ends prefix reuse at that request. Restrictions and approvals apply to loaded definitions. The change spans a root registry, a prompt section with the count, the search index and ranking, the schema-read tool, and tests for logging, provider projection, restrictions, isolation, reload, and withdrawal.

## Acceptance criteria

- The initial request contains only `search_tools` and any eager core; no hidden tool's name, description, or schema appears anywhere in it.
- The prompt states the hidden count, and the count follows registry and restriction changes.
- `search_tools` ranks visible, unrestricted tools and returns no more than three names and descriptions, never a schema.
- `get_tool_schema` loads exactly the named hidden tool and returns its full schema; unknown or unrestricted names are refused without changing the catalog.
- Each loaded tool produces exactly one `tool-addition`, and supported providers receive the definition once (Anthropic addition, Codex tool-search output, Chat Completions system message).
- Loaded tools are agent-scoped, not inherited by subagents/forks/resumed Sessions, and withdrawn with the mounting generation.
- A `lean` preset measures a material reduction against `standard`; a hybrid eager core is measurable as its own variant.
- Tests cover empty and unavailable registries, zero-result searches, restrictions, reload, and the fully hidden and hybrid configurations.

## Risks

- A model that never searches, or searches the wrong vocabulary, fails tasks it could have completed with a visible catalog.
- Search quality decides whether the preset is usable; ranking and descriptions need real-session evaluation, not only unit tests.
- Each discovery costs two turns (search, then schema), and each load invalidates reuse from that request.
- A three-result cap can miss the right tool on a vague query; ranking quality and retry wording carry the preset.
- Hiding shell and file tools makes the first action of every session a search; the hybrid core exists for that reason.
- Chat Completions injects loaded definitions as messages, which providers may weight differently from declared tools.

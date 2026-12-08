---
kind: upgrade-guide
description: "A deferred MCP server now reaches its tools through `mcp__<server>__call` instead of `mcp__<server>__search_tools`, and declares nothing into the request."
---

# MCP deferred tools dispatch through one call tool

## Change

A server configured with `toolLoading: listed` or `search` used to publish a discovery tool named `mcp__<serverName>__search_tools`. A capability query on it returned up to three matches and declared them in the calling agent's scope, so the next request carried them as ordinary active tools.

That tool is now `mcp__<serverName>__call`, and it dispatches instead of declaring:

- no arguments list the server's tools with a one-line summary each
- a tool name returns that tool's parameters (or pass `args: "--help"`)
- a tool name plus a JSON arguments object runs the tool through the shared execution pipeline, so approval, guards, and result rendering behave exactly as a direct call

Nothing is declared into the request, so the request's tool list stays fixed for the Session. The reason is prompt caching: `tools` precedes the system prompt and every message, so adding one entry invalidates the entire cached prefix and re-bills the conversation at its longest, once per discovery.

`call` takes `args` as a **plain JSON object** rather than a JSON string:

```json
{ "tool": "query", "args": { "statement": "select 1" } }
```

The string form is still accepted, so an existing prompt or saved instruction keeps working, but prefer the object, because encoding the arguments yourself means escaping every quote in a nested command and one wrong escape makes them unreadable to the server.

The settings value `search` is now spelled `dispatch`. `search` is still accepted as an alias and behaves identically, so an existing profile keeps loading.

## Migration

1. Rename any reference to the old tool name in your own material — agent presets, subagent prompts, skills, saved notes:

   ```text
   mcp__<serverName>__search_tools   →   mcp__<serverName>__call
   ```

2. In a profile patch or settings file, spell the mode `dispatch`. Leaving `search` works but is deprecated.

3. Confirm the surface by listing one server's tools through the new tool with no arguments. The listing names every tool the server offers and the modes' deferral marker is unchanged, so `toolLoading: listed` still declares names only.

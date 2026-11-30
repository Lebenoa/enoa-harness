---
description: "The MCP settings page on the dsh web client: live status of every managed MCP server, restart and probe actions, and the profile's server entries."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-settings-mcp

English | [中文](README.zh.md)

## Summary

**Settings → MCP** lists every server the Host's MCP manager holds, shows its live connection state, and offers **Restart** and **Test**. It also edits the profile's managed `servers` entries — add, change the command or URL, enable or disable, remove — through the same Settings form the rest of the configuration pages use. Status streams from the manager, and a save reconciles the fleet without restarting the Host.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

<a id="use-this-package"></a>
## Use this package

The shipped `dsh-web-app` bundle mounts this package as `ui-settings-mcp`, so the Web GUI lists **MCP** in the settings sidebar. The page shows one row per managed server:

- The name, the live status — connected with its tool count, connecting, reconnecting with the attempt budget, waiting for credentials or authorization, failed, cleanup incomplete, or disabled — and the reason a failed or waiting server reports.
- A switch that writes the entry's `enabled` field. Turning it off keeps the entry listed and unmounts its tools; turning it on mounts it again.
- **Restart** rebuilds the instance and resets its reconnect budget; **Test** probes the entry without touching the live instance and reports the advertised tool count or the failure.
- **Edit** opens the editor for that server's name, transport, command or URL, stdio arguments (one per line), and enabled state. **Remove** appears only for an entry the profile's user layer stores, because an inherited entry cannot be deleted, only overridden or disabled.

**Add server** opens the same editor with an empty name. A new entry needs a name and either a command for `stdio` or an endpoint URL for `streamable HTTP`; the Host validates headers, OAuth, templates, and budgets that the editor does not show, and refuses an entry it cannot run. Editing preserves fields the editor does not expose.

When the manager starts an OAuth authorization elsewhere, the row links to its authorization page.

<a id="understand-the-implementation"></a>
## Understand the implementation

The browser half registers one `settings.section` entry. A controller opens the manager's `watch` stream through `ctx.remote.$stream`, keeps the latest server list, and resolves the manager's Settings form under the profile entry id `mcp-manager`; status, the profile's resolved `servers` dictionary, and each entry's presence in the user layer are folded into one snapshot. Restart and probe call the manager's generated Remote methods. Saves are path-addressed Settings mutations on `servers.<name>`: the complete effective entry with the edited fields, so the stored override keeps headers, environment, OAuth, and budget fields the editor never showed; removing is an `unset` of that path.

The manager's volatile `servers` dictionary makes this work without a restart: Settings persists into the active profile's Cordis patch, the Loader commits the new value into the running reference, and the manager reconciles the fleet.

## Further Exploration

- [MCP manager](../../mcp/mcp-manager/README.md) — the server entries, statuses, `watch`, `restart`, and `probe`.
- [Settings](../ui-settings/README.md) — the configuration forms and revision-fenced writes.
- [Remote gateway](../../api/gateway/README.md) — the stream the page follows.

<a id="model-experience"></a>
## Model Experience

None, as the page edits Host MCP configuration and registers no model surface.

#### KV Cache effect

None; the page neither assembles nor sends a model request.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Authorizing a managed server starts on the Host, not from this page; the row only links to a running authorization.
- The editor exposes name, transport, command or URL, stdio arguments, and enabled state. Headers, environment, OAuth, and timeouts remain profile-patch edits.
- The page resolves the manager form under the profile entry id `mcp-manager`; a profile that mounts the manager under another id shows status and actions but no editor.

### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>

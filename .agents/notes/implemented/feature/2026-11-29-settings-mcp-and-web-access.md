# Agent Note: MCP and Web access settings sections

Status: implemented

English | [中文](2026-11-29-settings-mcp-and-web-access.zh.md)

## Problem

The Web GUI had no surface for the servers the MCP manager holds: seeing whether one connected, restarting a server whose reconnect budget ran out, or testing an entry required reading the Host log. Changing the managed `servers` dictionary meant editing `cordis.patch.yml` by hand, because no client page rendered that Settings form; the experimental Connectors tab edits server *rows*, not the manager's dictionary. The advertised URL and trusted hosts were similarly CLI or profile-patch only, so a deployment behind a proxy edited YAML and restarted to change them.

## Decision

`@deepseek-ai/dsh-client-ui-settings-mcp` registers one `settings.section` entry (`mcp`, order 27). A controller follows the manager's `watch` stream through `ctx.remote.$stream`, folds the latest server list with the Settings form for the `mcp-manager` entry, and exposes **Restart**, **Test**, enable/disable, add, edit, and remove. Restart and probe call the generated Remote methods; writes are path-addressed Settings mutations on `servers.<name>`. An edit sends the complete effective entry with the changed fields, so headers, environment, OAuth, and budgets the editor does not show survive the write. Remove is offered only for an entry the profile's user layer stores, because an inherited entry can be overridden or disabled but not deleted.

`@deepseek-ai/dsh-client-ui-settings-web-access` registers another section (`web-access`, order 26). `web-app.publicUrl` and `client-connection.trustedHosts` are now volatile, so the page's two `SettingsFormModel` cards write the active profile's Cordis patch and the Loader commits the values into the running references without a remount. `webApp.getAdvertisedUrl()` reads `publicUrl` on every use, and `HostConnectionService` takes a reader and exposes `allowsRemoteAuthorities` as a getter, so the fence and the QR-login address follow a save. The authority grammar moved into the Connection schema, which refuses a malformed Settings write before it persists; a rejected live update is logged and keeps the previous list.

`ConfigFormController.decode` now validates a structured clone. Schemastery's dict defaults mutate the candidate, and the snapshot store deep-freezes state outside production, so validating the stored value rejected every section with a dictionary default in development and test runs.

## Alternatives considered

**Reuse the Connectors tab.** It is experimental, off in shipped profiles, and manages server rows rather than the manager's `servers` dictionary, so it neither listed managed servers nor edited their statuses.

**Keep editing in `cordis.patch.yml`.** That is the state this change removes; it requires a manual reload and gives no live status.

**Non-volatile fields plus a reload.** A remount would tear down the transport, dropping every connected browser, for a change the fence can read per request.

**A raw JSON editor for `servers`.** It preserves unknown fields but offers no validation or structure, and it is worse than the profile patch it replaces.

## Consequences

MCP status, restart, and probe work in every profile that mounts the manager. Editing requires the manager's entry id to be `mcp-manager`; a profile that renames the row still shows status and actions without an editor. The editor exposes name, transport, command or URL, and enabled state; because it copies the effective entry, defaults the composition supplied become user-layer overrides after the first edit. OAuth authorization still starts on the Host, and a row only links to a running attempt.

`trustedHosts` is a top-level volatile Connection field, so its value also reaches the owner's browser through the synced Client Config. A Settings save replaces the row's command-line or patch expression with a literal list. Removing an authority takes effect on the next request, including the browser that made the change.

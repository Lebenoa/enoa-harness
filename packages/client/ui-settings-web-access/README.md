---
description: "The Web access settings page on the enoa web client: the advertised HTTP(S) root and the trusted request authorities, persisted through the profile Cordis patch."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-settings-web-access

English | [中文](README.zh.md)

## Summary

**Settings → Web access** edits the address the GUI advertises and the authorities its API accepts from browsers. Both controls stage edits and write only on **Save**; the write goes through the Settings service into the active profile's `cordis.patch.yml`, and the running Host applies the new values without a restart.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

<a id="use-this-package"></a>
## Use this package

The shipped `dsh-web-app` bundle mounts this package as `ui-settings-web-access`, so the Web GUI lists **Web access** in the settings sidebar. The page has two cards:

- **Advertised URL** writes `web-runtime.publicUrl`: the public HTTP(S) root the GUI prints, opens, exports as `DSH_WEB_URL`, reports as the agent's Web GUI URL, and uses for QR login. Leaving the field empty clears the override, so the GUI advertises the listener address again. The value must be an absolute `http` or `https` URL; the Host refuses anything else.
- **Trusted hosts** writes `connection.trustedHosts`: the `host` or `host:port` authorities whose browser requests the `/api` fence accepts beyond loopback and the listener's own bind address. Entries are comma-separated; an empty field stores an empty list, which removes every extra authority. Loopback and the bind address stay accepted regardless.

For managed MCP servers, enable the experimental [Connectors](../../experimental/client-ui-connectors/README.md) bundle. It contributes a Connectors tab on the Plugins page for server inventory, status, restart/probe, OAuth visibility, and credential-aware editing.

A field shows its effective value, marks an override the profile stores, and resets to the inherited value from the field's reset control. A save writes only the fields that changed; an invalid draft blocks it. The page states that the startup URL line does not change, because it was printed before the write.

<a id="understand-the-implementation"></a>
## Understand the implementation

The browser half registers one `settings.section` entry and two `SettingsFormModel` instances from `ui-primitives`, one per Host entry. `web-app` declares `publicUrl` volatile, and `client-connection` declares `trustedHosts` volatile with the authority validation inside its schema, so the Settings service validates a complete write before it persists and the Loader commits an accepted change into the running references. The `webApp` service reads `publicUrl` on every use, and `HostConnectionService` reads `trustedHosts` on every request, so neither needs a remount; a live update that fails validation is logged and leaves the previous list in place.

## Further Exploration

- [Web application](../../bundle/web-app/README.md) — the `publicUrl` contract and public deployments.
- [Connection](../../client/connection/README.md) — the Host/Origin trust fence and `trustedHosts`.
- [Settings](../ui-settings/README.md) — the shared configuration forms this page stages over.

<a id="model-experience"></a>
## Model Experience

Indirectly, through the Web GUI address this deployment advertises to the agent's runtime context.

#### KV Cache effect

A changed advertised URL changes the runtime-context section of later requests that carry it; earlier turns keep their cached prefix.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- The listener host, port, and TLS are not editable here; they remain composition and `enoa web` flag values.
- The startup URL line and the browser handoff keep the values read at launch.

### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>

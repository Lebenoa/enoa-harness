/**
 * MCP settings page, node half. The empty apply exists so the plugin appears in
 * the host cordis.yml / Loader; the browser half owns the page through
 * exports["./client"], discovered from the package.json dsh.client declaration.
 * The managed server entries and their live status are owned by the Host's MCP
 * manager, so this package registers no service.
 */

/** Host plugin body — no host-side behavior for this surface plugin. */
export function apply(): void {}

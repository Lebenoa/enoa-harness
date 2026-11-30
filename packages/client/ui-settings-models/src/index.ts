/**
 * Models settings page, node half. The empty apply exists so the plugin appears
 * in the host Loader; the browser half owns the page through
 * exports["./client"]. The page edits provider, credential, and default-model
 * settings through their existing services and registers no Host namespace of
 * its own.
 */

/** Host plugin body — no host-side behavior for this surface plugin. */
export function apply(): void {}

/**
 * HTTP implementation of the section's remote face: fetch against the host
 * routes registered by the bundle's node half (`/mcp-settings/*`). The
 * browser half is a plain bundle, so the standard fetch global is available.
 */

import type { McpApi } from './McpSection.tsx'

/** Fetch one JSON endpoint and throw on non-2xx. */
async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init)
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText}`)
  }
  return response.json() as Promise<T>
}

/** The section's data face over the web-server routes. */
export const httpApi: McpApi = {
  list: () => fetchJson('/mcp-settings/config'),

  appendServer: (args) => fetchJson('/mcp-settings/append', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  }),

  openFile: (args) => fetchJson('/mcp-settings/open', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  }),
}

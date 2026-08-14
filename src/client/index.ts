/**
 * dsh-mcp-settings client half: registers the [MCP] page into the settings
 * sidebar (settings.section slot) and talks to the host over the web-server
 * HTTP routes (fetch) — the portable channel for external bundles, since the
 * client remote assembly is compiled from generated contributions only.
 */

import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client'
// Type-only: pulls the settings shell's SlotMap merge ('settings.section').
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import { createElement } from 'react'
import { httpApi } from './http-api.ts'
import { McpSection } from './McpSection.tsx'

/** Required services (cordis fiber inject). */
export const inject = ['slots', 'locale']

/** Register the MCP section once the settings.section declaration is on the ledger. */
export function apply(ctx: ClientContext): void {
  ctx.slots.inject('settings.section', () => ctx.slots.register(
    { name: 'settings.section', id: 'mcp', order: 15, label: () => 'MCP' },
    () => createElement(McpSection, { api: httpApi }),
  ))
}

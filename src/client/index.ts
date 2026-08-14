/**
 * dsh-mcp-settings client half: registers the [MCP] page into the settings
 * sidebar (settings.section slot) and wires it to the host mcpConfig remote
 * service. Mounted via the dsh.client manifest; the row in cordis.patch.yml
 * is the host half.
 */

import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client'
// Type-only: pulls the settings shell's SlotMap merge ('settings.section').
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import { createElement } from 'react'
import { McpSection, type McpApi } from './McpSection.tsx'

/** Required services (cordis fiber inject). */
export const inject = ['slots', 'locale']

/** Register the MCP section once the settings.section declaration is on the ledger. */
export function apply(ctx: ClientContext): void {
  ctx.slots.inject('settings.section', () => ctx.slots.register(
    { name: 'settings.section', id: 'mcp', order: 15, label: () => 'MCP' },
    () => {
      // The remote face is resolved in apply; components never touch ctx.
      const remote = ctx.get('remote') as { mcpConfig?: McpApi } | undefined
      return createElement(McpSection, { api: remote?.mcpConfig })
    },
  ))
}

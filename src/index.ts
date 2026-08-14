/**
 * dsh-mcp-settings host half: exposes the MCP configuration snapshot to the
 * browser as a public Remote service (`mcpConfig`), plus the append/open-file
 * write branch actions. Mounted as a plain bundle row; the browser half is
 * discovered through the package.json dsh.client manifest.
 */

import type { Context } from '@deepseek-ai/cordis'
import { TypertRemoteService, Remote } from '@deepseek-ai/dsh-typert-protocol'
import { appendServer, collectMcpConfig, openFile, type McpConfigSnapshot } from './gateway.ts'

/** Remote-only gateway serving the MCP settings page. */
export class McpConfigGateway extends TypertRemoteService {
  static inject = ['loader']

  constructor(ctx: Context) {
    super(ctx, 'mcpConfig')
  }

  /** Read the composed + layered MCP configuration snapshot. */
  @Remote('list')
  list(): Promise<McpConfigSnapshot> {
    return collectMcpConfig(this.ctx)
  }

  /** Append one mcp-client insert block to a patch file (direct-save branch). */
  @Remote('appendServer')
  appendServer(args: { path: string; yaml: string }): Promise<{ ok: boolean; error?: string }> {
    return appendServer(this.ctx, args.path, args.yaml)
  }

  /** Open a patch file with the system default editor. */
  @Remote('openFile')
  openFile(args: { path: string }): Promise<{ ok: boolean; error?: string; exitCode?: unknown }> {
    return openFile(this.ctx, args.path)
  }
}

export default McpConfigGateway

/**
 * dsh-mcp-settings host half: serves the MCP configuration snapshot and the
 * append/open actions as plain HTTP routes on the web server; the browser
 * half fetches them.
 *
 * No generated Remote service: external bundles cannot join the compiled
 * client remote assembly (dsh-api-remotes imports a fixed set of generated
 * `/remote` contributions), so the HTTP route is the portable channel.
 */

import type { Context } from '@deepseek-ai/cordis'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { appendServer, collectMcpConfig, openFile } from './gateway.ts'

/** Plugin identity. */
export const name = 'mcp-settings'

/**
 * Hard dependency: the web server carrier must be registered before this
 * plugin applies (loader rows activate concurrently, and ctx.get in apply
 * would otherwise race the provider). Function plugins export named only —
 * a default export makes the loader unwrap to the bare function and drop
 * this inject declaration.
 */
export const inject = ['webServer']

interface WebRouteRegistrar {
  register(route: {
    kind: 'exact' | 'prefix'
    path: string
    handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>
  }): () => void
}

/** Send one JSON response. */
function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}

/** Collect the request body as UTF-8 text. */
function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => { chunks.push(chunk) })
    req.on('end', () => { resolve(Buffer.concat(chunks).toString('utf8')) })
    req.on('error', reject)
  })
}

/** Mount the HTTP routes; every registration is an effect of this fiber. */
export function apply(ctx: Context): void {
  const webServer = ctx.get('webServer') as WebRouteRegistrar | undefined
  if (webServer === undefined) return

  ctx.effect(() => webServer.register({
    kind: 'exact',
    path: '/mcp-settings/config',
    handler: async (_req, res) => {
      try {
        sendJson(res, 200, await collectMcpConfig(ctx))
      } catch (error) {
        sendJson(res, 500, { error: error instanceof Error ? error.message : String(error) })
      }
    },
  }))

  ctx.effect(() => webServer.register({
    kind: 'exact',
    path: '/mcp-settings/append',
    handler: async (req, res) => {
      try {
        const body = JSON.parse(await readBody(req)) as { path?: unknown; yaml?: unknown }
        if (typeof body.path !== 'string' || typeof body.yaml !== 'string') {
          sendJson(res, 400, { ok: false, error: '参数不合法' })
          return
        }
        sendJson(res, 200, await appendServer(ctx, body.path, body.yaml))
      } catch (error) {
        sendJson(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
      }
    },
  }))

  ctx.effect(() => webServer.register({
    kind: 'exact',
    path: '/mcp-settings/open',
    handler: async (req, res) => {
      try {
        const body = JSON.parse(await readBody(req)) as { path?: unknown }
        if (typeof body.path !== 'string') {
          sendJson(res, 400, { ok: false, error: '参数不合法' })
          return
        }
        sendJson(res, 200, await openFile(ctx, body.path))
      } catch (error) {
        sendJson(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
      }
    },
  }))
}

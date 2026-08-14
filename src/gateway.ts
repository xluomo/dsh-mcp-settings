/**
 * MCP configuration collection for the settings page.
 *
 * Two complementary views:
 * - Effective: `ctx.loader.entries()` filtered to @deepseek-ai/dsh-mcp-client —
 *   the composed, `!!js`-evaluated config with disabled/active state.
 * - Layer: the active profile's `cordis.patch.yml`, scanned with a lightweight
 *   indent-aware extractor (no YAML parser dependency); `--patch` overlays are
 *   shown as a note because their paths are not exposed at runtime.
 *
 * Path resolution deliberately avoids Contexts: the dynamic-guard lessons from
 * the prototype apply here too. `$DSH_HOME` comes from the settings document
 * path, the active profile name from a client bundle path, with an enum
 * fallback over `$DSH_HOME/profiles/*`.
 *
 * Writability is probed by a no-op write-back of the profile patch: when it
 * succeeds the UI offers direct save, otherwise copy-YAML + open-file.
 */

/** Minimal structural faces of the services this module reads. */
interface FsLike {
  resolve(path: string): Promise<unknown>
  stat(target: unknown): Promise<{ exists?: boolean } | undefined>
  readText(target: unknown): Promise<string>
  writeText(target: unknown, content: string): Promise<unknown>
  listDir(target: unknown): Promise<Array<{ name?: string }>>
}

interface LoaderEntry {
  options: { id: string; name: string; config?: Record<string, unknown> }
  disabled?: boolean
}

interface LoaderLike {
  entries(): LoaderEntry[]
}

/** One composed MCP server as the loader resolves it. */
export interface McpServerEffective {
  id: string
  disabled: boolean
  serverName: string | null
  transport: string | null
  command: string | null
  args: string[] | null
  url: string | null
  envKeys: string[]
  headersKeys: string[]
  toolCallTimeoutMs: number | null
  reconnectEnabled: boolean
}

/** One mcp-client row found in a source file. */
export interface LayerHit {
  id: string
  line: number
  serverName: string | null
  disabled: boolean
}

/** One parsed source layer. */
export interface LayerInfo {
  path: string
  exists: boolean
  hits: LayerHit[]
  error: string | null
}

/** The snapshot served to the settings page. */
export interface McpConfigSnapshot {
  effective: McpServerEffective[]
  layers: {
    profile?: LayerInfo
    overlay: { note: string }
  }
  profileDir: string | null
  writable: boolean
  writeError: string | null
}

/** The profile patch file name every profile owns. */
const PROFILE_PATCH = 'cordis.patch.yml'

/** Scan one patch file for @deepseek-ai/dsh-mcp-client rows. */
export function scanMcpRows(text: string): LayerHit[] {
  const lines = String(text).split('\n')
  const hits: LayerHit[] = []
  let current: { id: string; line: number; isMcp: boolean; serverName: string | null; disabled: boolean } | null = null
  const flush = (): void => {
    if (current !== null && current.isMcp) {
      hits.push({ id: current.id, line: current.line, serverName: current.serverName, disabled: current.disabled })
    }
    current = null
  }
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const idMatch = line.match(/^\s*-\s+id:\s*(\S+)/)
    if (idMatch) {
      flush()
      current = { id: idMatch[1]!, line: i + 1, isMcp: false, serverName: null, disabled: false }
      continue
    }
    if (current === null) continue
    if (/^\s*name:\s*['"]?@deepseek-ai\/dsh-mcp-client['"]?\s*$/.test(line)) {
      current.isMcp = true
      continue
    }
    if (current.serverName === null) {
      const serverNameMatch = line.match(/^\s*serverName:\s*['"]?([^'"]+)['"]?\s*$/)
      if (serverNameMatch) {
        current.serverName = serverNameMatch[1]!
        continue
      }
    }
    if (/^\s*disabled:\s*true\s*$/.test(line)) current.disabled = true
  }
  flush()
  return hits
}

/**
 * Collect the MCP snapshot from the running composition.
 * @param ctx - the plugin context (services read via ctx.get with absence checks).
 * @returns the snapshot for the settings page.
 */
export async function collectMcpConfig(ctx: unknown): Promise<McpConfigSnapshot> {
  const get = (name: string): unknown => (ctx as { get?(key: string): unknown }).get?.(name)
  const fsSvc = get('fs') as FsLike | undefined
  const loader = get('loader') as LoaderLike | undefined

  const out: McpConfigSnapshot = {
    effective: [],
    layers: { overlay: { note: '--patch overlay 在启动时注入,其行无法精确归因,已包含在生效视图中' } },
    profileDir: null,
    writable: false,
    writeError: null,
  }

  if (loader !== undefined && typeof loader.entries === 'function') {
    for (const entry of loader.entries()) {
      if (entry.options.name !== '@deepseek-ai/dsh-mcp-client') continue
      const cfg = entry.options.config ?? {}
      out.effective.push({
        id: entry.options.id ?? '',
        disabled: entry.disabled === true,
        serverName: typeof cfg.serverName === 'string' ? cfg.serverName : null,
        transport: typeof cfg.transport === 'string' ? cfg.transport : null,
        command: typeof cfg.command === 'string' ? cfg.command : null,
        args: Array.isArray(cfg.args) ? (cfg.args as string[]) : null,
        url: typeof cfg.url === 'string' ? cfg.url : null,
        envKeys: cfg.env !== null && typeof cfg.env === 'object' ? Object.keys(cfg.env as object) : [],
        headersKeys: cfg.headers !== null && typeof cfg.headers === 'object' ? Object.keys(cfg.headers as object) : [],
        toolCallTimeoutMs: typeof cfg.toolCallTimeoutMs === 'number' ? cfg.toolCallTimeoutMs : null,
        reconnectEnabled: cfg.reconnect !== null && typeof cfg.reconnect === 'object'
          ? (cfg.reconnect as { enabled?: boolean }).enabled !== false
          : true,
      })
    }
  }

  // Resolve the active profile directory without touching Contexts.
  let dshHome: string | null = null
  let profileName: string | null = null

  const settingsSvc = get('settings') as { prepareDocument?(): Promise<string | undefined> } | undefined
  if (settingsSvc !== undefined && typeof settingsSvc.prepareDocument === 'function') {
    try {
      const doc = await settingsSvc.prepareDocument()
      if (typeof doc === 'string' && doc.includes('/')) {
        dshHome = doc.slice(0, doc.lastIndexOf('/'))
      }
    } catch {
      /* contained: path discovery is best-effort */
    }
  }

  const clientModules = get('clientModules') as { clientPath?(id: string): string | undefined } | undefined
  if (clientModules !== undefined && typeof clientModules.clientPath === 'function') {
    try {
      const path = clientModules.clientPath('@deepseek-ai/dsh-client-runtime')
      if (typeof path === 'string') {
        const index = path.indexOf('/profiles/')
        if (index >= 0) {
          if (dshHome === null) dshHome = path.slice(0, index)
          const rest = path.slice(index + '/profiles/'.length)
          const name = rest.slice(0, rest.indexOf('/'))
          if (name) profileName = name
        }
      }
    } catch {
      /* contained */
    }
  }

  if (profileName === null && dshHome !== null && fsSvc !== undefined) {
    try {
      const dirTarget = await fsSvc.resolve(`${dshHome}/profiles`)
      const entries = await fsSvc.listDir(dirTarget)
      const candidates: string[] = []
      for (const entry of entries) {
        const name = entry.name
        if (typeof name !== 'string') continue
        const target = await fsSvc.resolve(`${dshHome}/profiles/${name}/${PROFILE_PATCH}`)
        const stat = await fsSvc.stat(target)
        if (stat !== undefined) candidates.push(name)
      }
      if (candidates.length > 0) profileName = candidates[0]!
    } catch {
      /* contained */
    }
  }

  const profileDir = dshHome !== null && profileName !== null ? `${dshHome}/profiles/${profileName}` : null
  if (profileDir !== null) out.profileDir = profileDir

  const profilePath = profileDir !== null ? profileDir.replace(/\/+$/, '') + `/${PROFILE_PATCH}` : null

  if (profilePath !== null && fsSvc !== undefined) {
    try {
      const target = await fsSvc.resolve(profilePath)
      const info = await fsSvc.stat(target)
      if (info === undefined) {
        out.layers.profile = { path: profilePath, exists: false, hits: [], error: null }
      } else {
        const text = await fsSvc.readText(target)
        out.layers.profile = { path: profilePath, exists: true, hits: scanMcpRows(text), error: null }
      }
    } catch (error) {
      out.layers.profile = {
        path: profilePath,
        exists: false,
        hits: [],
        error: error instanceof Error ? error.message : String(error),
      }
    }

    // Writability probe: no-op write-back of the profile patch.
    try {
      const target = await fsSvc.resolve(profilePath)
      const info = await fsSvc.stat(target)
      if (info === undefined) {
        out.writeError = `profile patch 不存在:${profilePath}`
      } else {
        const text = await fsSvc.readText(target)
        await fsSvc.writeText(target, text)
        out.writable = true
      }
    } catch (error) {
      out.writable = false
      out.writeError = error instanceof Error ? error.message : String(error)
    }
  }

  return out
}

/**
 * Append one mcp-client insert block to a patch file (the direct-save branch).
 * @param ctx - the plugin context.
 * @param path - target patch file.
 * @param yaml - the insert block, already serialized by the client.
 * @returns the outcome.
 */
export async function appendServer(ctx: unknown, path: string, yaml: string): Promise<{ ok: boolean; error?: string }> {
  const get = (name: string): unknown => (ctx as { get?(key: string): unknown }).get?.(name)
  const fsSvc = get('fs') as FsLike | undefined
  try {
    if (fsSvc === undefined) return { ok: false, error: 'fs service unavailable' }
    const target = await fsSvc.resolve(path)
    const info = await fsSvc.stat(target)
    let text = ''
    if (info !== undefined) text = await fsSvc.readText(target)
    const sep = text.length === 0 || text.endsWith('\n') ? '' : '\n'
    await fsSvc.writeText(target, `${text}${sep}${yaml}\n`)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

/**
 * Open a patch file with the system default editor (macOS `open`).
 * @param ctx - the plugin context.
 * @param path - the file to open.
 * @returns the outcome.
 */
export async function openFile(ctx: unknown, path: string): Promise<{ ok: boolean; error?: string; exitCode?: unknown }> {
  const get = (name: string): unknown => (ctx as { get?(key: string): unknown }).get?.(name)
  const subprocess = get('subprocess') as {
    spawn?(spec: { argv: string[]; cwd: string; stdio: { stdin: string; stdout: string; stderr: string }; graceMs: number }): {
      done: Promise<{ exitCode: number | null; signal: string | null }>
    }
  } | undefined
  try {
    if (subprocess === undefined || typeof subprocess.spawn !== 'function') {
      return { ok: false, error: 'subprocess service unavailable' }
    }
    const handle = subprocess.spawn({
      argv: ['/usr/bin/open', path],
      cwd: '/',
      stdio: { stdin: 'ignore', stdout: 'ignore', stderr: 'ignore' },
      graceMs: 1000,
    })
    const timer = get('timer') as { timeout?(delay: number): Promise<void> } | undefined
    let exitCode: unknown = null
    if (timer !== undefined && typeof timer.timeout === 'function') {
      exitCode = await Promise.race([
        handle.done.then((outcome) => (outcome.exitCode === null ? `signal ${outcome.signal}` : outcome.exitCode)),
        timer.timeout(400).then(() => undefined),
      ])
    }
    return { ok: true, exitCode }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

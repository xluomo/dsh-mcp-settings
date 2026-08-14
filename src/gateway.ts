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
 * path, the active profile name from a client bundle path, with fallbacks over
 * `$DSH_HOME/profiles/*`, the `DSH_HOME` environment, the home-directory
 * default, and finally the `web` profile — so the expected user-level profile
 * path always resolves, even on a machine that never ran dsh. All paths are
 * normalized to forward slashes first because settings and bundle paths use
 * the platform separator.
 *
 * Writability is probed by a no-op write-back of the profile patch: when it
 * succeeds the UI offers direct save, otherwise copy-YAML + open-file.
 */

import { homedir } from 'node:os'

/** Normalize a path to forward slashes so the '/'-based parsers work on every platform. */
function toPosix(path: string): string {
  return path.replace(/\\/g, '/')
}

/**
 * Every manager mutation writes with explicit full access: this host plugin is
 * agentless, so `sandboxPolicy.resolve()` would fall back to the deployment
 * root and deny every write (surfacing the raw sandbox error in the UI).
 */
const WRITE_POLICY = { mode: 'danger-full-access' } as const

/** Minimal structural faces of the services this module reads. */
interface FsLike {
  resolve(path: string): Promise<unknown>
  stat(target: unknown): Promise<{ exists?: boolean } | undefined>
  readText(target: unknown): Promise<string>
  writeText(target: unknown, content: string, expected?: unknown, signal?: unknown, sandboxPolicy?: unknown): Promise<unknown>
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

/** Last-resort profile name when the runtime cannot identify the active profile. */
const DEFAULT_PROFILE = 'web'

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
      if (typeof doc === 'string') {
        const normalized = toPosix(doc)
        if (normalized.includes('/')) dshHome = normalized.slice(0, normalized.lastIndexOf('/'))
      }
    } catch {
      /* contained: path discovery is best-effort */
    }
  }

  const clientModules = get('clientModules') as { clientPath?(id: string): string | undefined } | undefined
  if (clientModules !== undefined && typeof clientModules.clientPath === 'function') {
    try {
      const resolved = clientModules.clientPath('@deepseek-ai/dsh-client-runtime')
      if (typeof resolved === 'string') {
        const path = toPosix(resolved)
        const index = path.indexOf('/profiles/')
        if (index >= 0) {
          if (dshHome === null) dshHome = path.slice(0, index)
          const rest = path.slice(index + '/profiles/'.length)
          const name = rest.slice(0, rest.indexOf('/'))
          // The launcher-maintained flat fallback under profiles/node_modules
          // is not a profile.
          if (name !== '' && name !== 'node_modules') profileName = name
        }
      }
    } catch {
      /* contained */
    }
  }

  // Expected-home fallback: $DSH_HOME, then the home-directory default.
  if (dshHome === null) {
    const fromEnv = process.env.DSH_HOME
    dshHome = typeof fromEnv === 'string' && fromEnv.trim() !== ''
      ? toPosix(fromEnv)
      : `${toPosix(homedir())}/.dsh`
  }

  if (profileName === null && fsSvc !== undefined) {
    try {
      const dirTarget = await fsSvc.resolve(`${dshHome}/profiles`)
      const entries = await fsSvc.listDir(dirTarget)
      const names: string[] = []
      for (const entry of entries) {
        if (typeof entry.name === 'string' && entry.name !== 'node_modules') names.push(entry.name)
      }
      // Prefer the first profile whose patch file already exists; otherwise
      // the first profile directory (a fresh install may not have written
      // cordis.patch.yml yet).
      for (const name of names) {
        const target = await fsSvc.resolve(`${dshHome}/profiles/${name}/${PROFILE_PATCH}`)
        const stat = await fsSvc.stat(target)
        if (stat !== undefined) {
          profileName = name
          break
        }
      }
      if (profileName === null && names.length > 0) profileName = names[0]!
    } catch {
      /* contained */
    }
  }

  // Last resort: this settings page renders only inside the web app, whose
  // profile dsh auto-initializes on first use.
  if (profileName === null) profileName = DEFAULT_PROFILE

  const profileDir = `${dshHome}/profiles/${profileName}`
  out.profileDir = profileDir

  const profilePath = profileDir.replace(/\/+$/, '') + `/${PROFILE_PATCH}`

  // The layer always carries the expected path; a missing patch file is the
  // first-use state, not a resolution failure.
  let layer: LayerInfo = { path: profilePath, exists: false, hits: [], error: null }
  if (fsSvc !== undefined) {
    try {
      const target = await fsSvc.resolve(profilePath)
      const info = await fsSvc.stat(target)
      if (info !== undefined) {
        const text = await fsSvc.readText(target)
        layer = { path: profilePath, exists: true, hits: scanMcpRows(text), error: null }
      }
    } catch (error) {
      layer = {
        path: profilePath,
        exists: false,
        hits: [],
        error: error instanceof Error ? error.message : String(error),
      }
    }
  }
  out.layers.profile = layer

  // Writability: presence implies readable and likely writable; the profile
  // patch is NOT written back here — every atomic write bumps mtime (an
  // observable side effect a read-only settings view must not have) and, when
  // the sandbox denies it, leaks the raw English error into the UI. Actual
  // write failures surface when the user saves.
  if (fsSvc !== undefined) {
    try {
      const target = await fsSvc.resolve(profilePath)
      const info = await fsSvc.stat(target)
      if (info === undefined) {
        out.writeError = '配置文件不存在,新增时打开文件,复制生成的配置到文件中保存'
      } else {
        out.writable = true
      }
    } catch (error) {
      out.writable = false
      out.writeError = '无法检测配置文件可写性,新增时请打开文件手动保存'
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
    await fsSvc.writeText(target, `${text}${sep}${yaml}\n`, undefined, undefined, WRITE_POLICY)
    return { ok: true }
  } catch (error) {
    // Normalize: never leak the raw sandbox/fs error into the UI.
    return { ok: false, error: '保存失败,请打开配置文件手动粘贴' }
  }
}

/**
 * Open a patch file with the system default application. Platform dispatch
 * mirrors dsh's native path opener: `open` on macOS, `Invoke-Item` through
 * PowerShell on Windows, `xdg-open` on Linux.
 * @param ctx - the plugin context.
 * @param path - the file to open.
 * @returns the outcome.
 */
export async function openFile(ctx: unknown, path: string): Promise<{ ok: boolean; error?: string; exitCode?: unknown }> {
  const get = (name: string): unknown => (ctx as { get?(key: string): unknown }).get?.(name)
  const fsSvc = get('fs') as FsLike | undefined
  const subprocess = get('subprocess') as {
    spawn?(spec: { argv: string[]; cwd: string; stdio: { stdin: string; stdout: string; stderr: string }; graceMs: number }): {
      done: Promise<{ exitCode: number | null; signal: string | null }>
    }
  } | undefined
  try {
    if (subprocess === undefined || typeof subprocess.spawn !== 'function') {
      return { ok: false, error: 'subprocess service unavailable' }
    }
    // A missing config file has nothing to open: create an empty patch first
    // (the same ensure-on-open the project layer uses), so the opener never
    // silently no-ops on a nonexistent path.
    if (fsSvc !== undefined) {
      try {
        const target = await fsSvc.resolve(path)
        const info = await fsSvc.stat(target)
        if (info === undefined) {
          await fsSvc.writeText(target, '- insert: []\n', { kind: 'createIfAbsent' }, undefined, WRITE_POLICY)
        }
      } catch {
        /* contained: if we cannot stat or create, the open below reports */
      }
    }
    const argv = process.platform === 'win32'
      ? ['powershell.exe', '-NoProfile', '-Command', `Invoke-Item -LiteralPath '${path.replace(/'/g, "''")}'`]
      : process.platform === 'darwin'
        ? ['/usr/bin/open', path]
        : ['xdg-open', path]
    const handle = subprocess.spawn({
      argv,
      // A non-existent cwd would fail the spawn; '/' is the POSIX root and
      // Windows resolves it to the current drive root.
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

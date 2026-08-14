/**
 * MCP settings page: composed servers as cards, the profile patch as the
 * single configuration source, and an add form that either writes the patch
 * file directly (when the host reports it writable) or offers
 * copy-YAML + open-file. All colors resolve through --dsw-alias-* theme
 * tokens; the transport picker follows the Language selector pattern.
 */

import { useEffect, useState, type ReactNode } from 'react'
import type { McpConfigSnapshot, McpServerEffective, LayerHit } from '../gateway.ts'

/** Remote face consumed by the section. */
export interface McpApi {
  list(): Promise<McpConfigSnapshot>
  appendServer(args: { path: string; yaml: string }): Promise<{ ok: boolean; error?: string }>
  openFile(args: { path: string }): Promise<{ ok: boolean; error?: string }>
}

/** Section props: the remote face, resolved at apply time. */
export interface McpSectionProps {
  api: McpApi | undefined
}

/**
 * Section styles, settings-panel design language (Models section): 14/22
 * body, 12/18 caption, capsule controls (Button outline+sm: h28 r14,
 * padding 0 10), 32px fields on bg-layer-1 inside a bg-layer-2 dialog, all
 * via --dsw-alias-* tokens. Injected as a <style> element by the section
 * (no CSS Modules in this package's build).
 */
const STYLES = `
.dshmcp-wrap{display:flex;flex-direction:column;gap:16px;padding:2px 0;max-width:760px}
.dshmcp-head{display:flex;align-items:center;gap:10px}
.dshmcp-title{font-size:16px;line-height:24px;font-weight:500;margin:0;color:var(--dsw-alias-label-primary)}
.dshmcp-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;height:28px;padding:0 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:14px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer}
.dshmcp-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.dshmcp-btn:disabled{opacity:.4;cursor:default}
.dshmcp-btn-primary{background:var(--dsw-alias-button-primary-fill);border-color:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}
.dshmcp-btn-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}
.dshmcp-btn-danger{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary)}
.dshmcp-btn-danger:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-danger)}
.dshmcp-muted{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}
.dshmcp-error{color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px}
.dshmcp-ok{color:var(--dsw-alias-state-success-primary);font-size:12px;line-height:18px}
.dshmcp-group{display:flex;flex-direction:column;gap:8px}
.dshmcp-group-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dshmcp-group-title{font-size:13px;font-weight:500;margin:0;color:var(--dsw-alias-label-primary)}
.dshmcp-path{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);font-family:ui-monospace,Menlo,Consolas,monospace;word-break:break-all}
.dshmcp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:8px}
.dshmcp-card{border:1px solid var(--dsw-alias-border-l2);border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:6px;background:transparent}
.dshmcp-card-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.dshmcp-name{font-weight:500;font-size:14px;line-height:22px;color:var(--dsw-alias-label-primary)}
.dshmcp-badge{display:inline-block;padding:1px 6px;border:1px solid var(--dsw-alias-border-l3);border-radius:4px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}
.dshmcp-badge-stdio{color:var(--dsw-alias-brand-primary)}
.dshmcp-badge-http{color:var(--dsw-alias-state-success-primary)}
.dshmcp-badge-active{color:var(--dsw-alias-state-success-primary)}
.dshmcp-badge-disabled{color:var(--dsw-alias-label-tertiary)}
.dshmcp-row{font-size:12px;line-height:18px;display:flex;gap:6px;align-items:baseline}
.dshmcp-row-label{color:var(--dsw-alias-label-secondary);flex:none}
.dshmcp-code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;line-height:18px;word-break:break-all;color:var(--dsw-alias-label-primary)}
.dshmcp-chip{display:inline-block;font-size:11px;line-height:16px;padding:1px 6px;border:1px solid var(--dsw-alias-border-l2);border-radius:4px;margin:2px 4px 2px 0;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary)}
.dshmcp-hit{font-size:12px;line-height:18px;display:flex;gap:8px;align-items:baseline}
.dshmcp-line{color:var(--dsw-alias-label-tertiary);font-size:11px}
.dshmcp-overlay{position:fixed;inset:0;background:var(--dsw-alias-bg-mask-1);backdrop-filter:var(--dsw-mask-blur);display:flex;align-items:flex-start;justify-content:center;z-index:100;overflow:auto;padding:48px 16px}
.dshmcp-form{box-sizing:border-box;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-inverted);border-radius:24px;padding:24px;width:min(560px,100%);display:flex;flex-direction:column;gap:12px;box-shadow:var(--dsw-shadow-lv3)}
.dshmcp-field{display:flex;flex-direction:column;gap:6px}
.dshmcp-label{font-size:12px;line-height:18px;font-weight:500;color:var(--dsw-alias-label-secondary)}
.dshmcp-input{box-sizing:border-box;width:100%;height:32px;padding:0 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;font:inherit;font-size:14px;line-height:22px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}
.dshmcp-input:focus{outline:none;border-color:var(--dsw-alias-brand-primary)}
.dshmcp-input::placeholder{color:var(--dsw-alias-label-dimmed)}
.dshmcp-input:disabled{opacity:.6;cursor:default}
.dshmcp-select{box-sizing:border-box;display:inline-flex;align-items:center;gap:12px;height:36px;padding:0 14px;border:none;border-radius:18px;background:var(--dsw-alias-bg-module-platform);font:inherit;font-size:14px;line-height:22px;color:var(--dsw-alias-label-primary);cursor:pointer;position:relative;z-index:51}
.dshmcp-select:hover{background:var(--dsw-alias-interactive-bg-hover)}
.dshmcp-select-chevron{flex:none;width:9px;height:9px;border-right:1.5px solid currentcolor;border-bottom:1.5px solid currentcolor;transform:rotate(45deg) translate(-1px,-1px)}
.dshmcp-menu{box-sizing:border-box;position:absolute;top:calc(100% + 4px);left:0;min-width:100%;z-index:52;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);border-radius:12px;box-shadow:var(--dsw-shadow-lv3);padding:4px;display:flex;flex-direction:column}
.dshmcp-menu-item{box-sizing:border-box;display:flex;align-items:center;width:100%;text-align:left;padding:8px 10px;border:none;border-radius:8px;background:transparent;font:inherit;font-size:13px;line-height:18px;color:var(--dsw-alias-label-primary);cursor:pointer;white-space:nowrap}
.dshmcp-menu-item:hover{background:var(--dsw-alias-interactive-bg-hover)}
.dshmcp-menu-item-active{color:var(--dsw-alias-brand-primary)}
.dshmcp-kvrow{display:flex;gap:6px;align-items:center}
.dshmcp-kvkey{flex:1}
.dshmcp-kvval{flex:1.6}
.dshmcp-preview{box-sizing:border-box;font-size:12px;line-height:18px;font-family:ui-monospace,Menlo,Consolas,monospace;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:8px 10px;white-space:pre;overflow:auto;max-height:180px;color:var(--dsw-alias-label-primary)}
`

/** Inline stylesheet: keeps every section view styled without CSS Modules. */
function StyleSheet(): ReactNode {
  return <style>{STYLES}</style>
}

interface FormState {
  id: string
  serverName: string
  transport: 'stdio' | 'streamable-http'
  command: string
  args: string
  url: string
  envRows: Array<{ key: string; value: string }>
  headersRows: Array<{ key: string; value: string }>
}

interface LoadState {
  status: 'loading' | 'ready' | 'error'
  data: McpConfigSnapshot | null
  error: string | null
}

/** Serialize the form into the patch insert block the host appends or the user pastes. */
function buildYaml(form: FormState): string {
  const lines: string[] = []
  const id = form.id.trim() || `mcp-${form.serverName.trim().replace(/[^A-Za-z0-9_-]/g, '-')}`
  const quote = (value: string): string => JSON.stringify(value)
  lines.push('- insert:')
  lines.push(`    - id: ${id}`)
  lines.push(`      name: '@deepseek-ai/dsh-mcp-client'`)
  lines.push('      config:')
  lines.push(`        serverName: ${quote(form.serverName.trim())}`)
  lines.push(`        transport: ${quote(form.transport)}`)
  if (form.transport === 'stdio') {
    if (form.command.trim()) lines.push(`        command: ${quote(form.command.trim())}`)
    const args = form.args.trim().split(/\s+/).filter(Boolean)
    if (args.length > 0) lines.push(`        args: [${args.map(quote).join(', ')}]`)
    const env = form.envRows.filter((row) => row.key.trim())
    if (env.length > 0) {
      lines.push('        env:')
      for (const row of env) lines.push(`          ${row.key.trim()}: ${quote(row.value)}`)
    }
  } else {
    if (form.url.trim()) lines.push(`        url: ${quote(form.url.trim())}`)
    const headers = form.headersRows.filter((row) => row.key.trim())
    if (headers.length > 0) {
      lines.push('        headers:')
      for (const row of headers) lines.push(`          ${row.key.trim()}: ${quote(row.value)}`)
    }
  }
  return lines.join('\n')
}

const css = {
  wrap: 'dshmcp-wrap',
  head: 'dshmcp-head',
  title: 'dshmcp-title',
  btn: 'dshmcp-btn',
  btnPrimary: 'dshmcp-btn dshmcp-btn-primary',
  btnDanger: 'dshmcp-btn dshmcp-btn-danger',
  muted: 'dshmcp-muted',
  error: 'dshmcp-error',
  ok: 'dshmcp-ok',
  group: 'dshmcp-group',
  groupHead: 'dshmcp-group-head',
  groupTitle: 'dshmcp-group-title',
  path: 'dshmcp-path',
  grid: 'dshmcp-grid',
  card: 'dshmcp-card',
  cardHead: 'dshmcp-card-head',
  name: 'dshmcp-name',
  badge: 'dshmcp-badge',
  badgeStdio: 'dshmcp-badge dshmcp-badge-stdio',
  badgeHttp: 'dshmcp-badge dshmcp-badge-http',
  badgeActive: 'dshmcp-badge dshmcp-badge-active',
  badgeDisabled: 'dshmcp-badge dshmcp-badge-disabled',
  row: 'dshmcp-row',
  rowLabel: 'dshmcp-row-label',
  code: 'dshmcp-code',
  chip: 'dshmcp-chip',
  hit: 'dshmcp-hit',
  line: 'dshmcp-line',
  overlay: 'dshmcp-overlay',
  form: 'dshmcp-form',
  field: 'dshmcp-field',
  label: 'dshmcp-label',
  input: 'dshmcp-input',
  kvrow: 'dshmcp-kvrow',
  kvkey: 'dshmcp-input dshmcp-kvkey',
  kvval: 'dshmcp-input dshmcp-kvval',
  select: 'dshmcp-select',
  selectChevron: 'dshmcp-select-chevron',
  menu: 'dshmcp-menu',
  menuItem: 'dshmcp-menu-item',
  menuItemActive: 'dshmcp-menu-item dshmcp-menu-item-active',
  preview: 'dshmcp-preview',
}

function Badge({ className, text }: { className: string; text: string }): ReactNode {
  return <span className={className}>{text}</span>
}

function ServerCard({ server }: { server: McpServerEffective }): ReactNode {
  const stdio = server.transport === 'stdio'
  return (
    <div className={css.card}>
      <div className={css.cardHead}>
        <span className={css.name}>{server.serverName ?? server.id}</span>
        {stdio
          ? <Badge className={css.badgeStdio} text="stdio" />
          : <Badge className={css.badgeHttp} text="streamable-http" />}
        {server.disabled
          ? <Badge className={css.badgeDisabled} text="disabled" />
          : <Badge className={css.badgeActive} text="active" />}
      </div>
      {stdio && server.command !== null && (
        <div className={css.row}><span className={css.rowLabel}>命令</span><code className={css.code}>{server.command}</code></div>
      )}
      {stdio && server.args !== null && server.args.length > 0 && (
        <div className={css.row}><span className={css.rowLabel}>参数</span><code className={css.code}>{server.args.join(' ')}</code></div>
      )}
      {!stdio && server.url !== null && (
        <div className={css.row}><span className={css.rowLabel}>URL</span><code className={css.code}>{server.url}</code></div>
      )}
      {server.envKeys.length > 0 && (
        <div className={css.row}>
          <span className={css.rowLabel}>环境变量</span>
          <span>{server.envKeys.map((key) => <span className={css.chip} key={key}>{key}: ••••</span>)}</span>
        </div>
      )}
      {server.headersKeys.length > 0 && (
        <div className={css.row}>
          <span className={css.rowLabel}>请求头</span>
          <span>{server.headersKeys.map((key) => <span className={css.chip} key={key}>{key}: ••••</span>)}</span>
        </div>
      )}
      {server.toolCallTimeoutMs !== null && (
        <div className={css.row}><span className={css.rowLabel}>调用超时</span><span>{server.toolCallTimeoutMs} ms</span></div>
      )}
    </div>
  )
}

function Hits({ hits }: { hits: LayerHit[] }): ReactNode {
  if (hits.length === 0) return <div className={css.muted}>无 MCP 行</div>
  return (
    <div>
      {hits.map((hit) => (
        <div className={css.hit} key={`${hit.id}:${hit.line}`}>
          <code className={css.code}>{hit.serverName ?? hit.id}</code>
          <span className={css.line}>第 {hit.line} 行</span>
          {hit.disabled ? <span className={css.line}>(disabled)</span> : null}
        </div>
      ))}
    </div>
  )
}

function KVRows({ rows, setRows, keyPh, valPh }: {
  rows: Array<{ key: string; value: string }>
  setRows: (rows: Array<{ key: string; value: string }>) => void
  keyPh: string
  valPh: string
}): ReactNode {
  const update = (index: number, key: string, value: string): void => {
    const next = rows.slice()
    next[index] = { key, value }
    setRows(next)
  }
  const add = (): void => setRows(rows.concat([{ key: '', value: '' }]))
  const remove = (index: number): void => setRows(rows.filter((_, i) => i !== index))
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {rows.map((row, index) => (
        <div className={css.kvrow} key={index}>
          <input className={css.kvkey} placeholder={keyPh} value={row.key}
            onChange={(event) => update(index, event.target.value, row.value)} />
          <input className={css.kvval} placeholder={valPh} value={row.value}
            onChange={(event) => update(index, row.key, event.target.value)} />
          <button type="button" className={css.btnDanger} onClick={() => remove(index)}>删</button>
        </div>
      ))}
      <button type="button" className={css.btn} onClick={add}>+ 添加</button>
    </div>
  )
}

function SelectMenu({ value, options, onChange }: {
  value: string
  options: Array<{ value: string; label: string }>
  onChange: (value: string) => void
}): ReactNode {
  const [open, setOpen] = useState(false)
  const active = options.find((option) => option.value === value)
  return (
    <div style={{ position: 'relative', display: 'inline-flex' }}>
      {open && <div style={{ position: 'fixed', inset: 0, zIndex: 50 }} onClick={() => setOpen(false)} />}
      <button type="button" className={css.select} aria-haspopup="menu" aria-expanded={open}
        onClick={() => setOpen((current) => !current)}>
        {active !== undefined ? active.label : value}
        <span className={css.selectChevron} />
      </button>
      {open && (
        <div className={css.menu}>
          {options.map((option) => (
            <button type="button" key={option.value}
              className={option.value === value ? css.menuItemActive : css.menuItem}
              onClick={() => { onChange(option.value); setOpen(false) }}>
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function AddForm({ api, path, writable, onClose, onSaved }: {
  api: McpApi
  path: string
  writable: boolean
  onClose: () => void
  onSaved: () => void
}): ReactNode {
  const [form, setForm] = useState<FormState>({
    id: '', serverName: '', transport: 'stdio', command: '', args: '', url: '',
    envRows: [{ key: '', value: '' }], headersRows: [{ key: '', value: '' }],
  })
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const set = <K extends keyof FormState>(key: K, value: FormState[K]): void => setForm({ ...form, [key]: value })
  const yaml = buildYaml(form)

  const save = (): void => {
    if (!form.serverName.trim()) { setMessage('serverName 必填'); return }
    setSaving(true)
    api.appendServer({ path, yaml }).then((result) => {
      setSaving(false)
      if (result.ok) { onSaved(); onClose() }
      else setMessage(`保存失败: ${result.error ?? '未知错误'}`)
    }, (error: unknown) => {
      setSaving(false)
      setMessage(`保存失败: ${error instanceof Error ? error.message : String(error)}`)
    })
  }
  const copy = (): void => {
    navigator.clipboard.writeText(yaml).then(
      () => setMessage('已复制到剪贴板,请粘贴到打开的配置文件中'),
      () => setMessage('复制失败,请从下方预览手动复制'),
    )
  }
  const open = (): void => {
    api.openFile({ path }).then((result) => {
      if (result.ok) setMessage('已请求打开文件')
      else setMessage(`打开失败: ${result.error ?? '未知错误'}`)
    }, (error: unknown) => {
      setMessage(`打开失败: ${error instanceof Error ? error.message : String(error)}`)
    })
  }

  const actions = writable
    ? (
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" className={css.btn} onClick={onClose}>取消</button>
        <button type="button" className={css.btnPrimary} onClick={save} disabled={saving}>
          {saving ? '保存中…' : '保存'}
        </button>
      </div>
    )
    : (
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" className={css.btn} onClick={onClose}>取消</button>
        <button type="button" className={css.btnPrimary} onClick={copy}>复制新增配置</button>
        <button type="button" className={css.btnPrimary} onClick={open}>打开配置</button>
      </div>
    )

  return (
    <div className={css.overlay} onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className={css.form}>
        <div className={css.label}>新增 MCP 服务器</div>
        <div className={css.muted}>写入: {path}</div>
        <div className={css.field}>
          <span className={css.label}>serverName(必填,唯一命名空间)</span>
          <input className={css.input} value={form.serverName} onChange={(event) => set('serverName', event.target.value)} />
        </div>
        <div className={css.field}>
          <span className={css.label}>id(可选,默认 mcp-&lt;serverName&gt;)</span>
          <input className={css.input} value={form.id} onChange={(event) => set('id', event.target.value)} />
        </div>
        <div className={css.field}>
          <span className={css.label}>传输方式</span>
          <SelectMenu value={form.transport} onChange={(value) => set('transport', value as FormState['transport'])}
            options={[
              { value: 'stdio', label: 'stdio(子进程)' },
              { value: 'streamable-http', label: 'streamable-http(HTTP URL)' },
            ]} />
        </div>
        {form.transport === 'stdio' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className={css.field}>
              <span className={css.label}>command(可执行文件)</span>
              <input className={css.input} value={form.command} onChange={(event) => set('command', event.target.value)} />
            </div>
            <div className={css.field}>
              <span className={css.label}>args(空格分隔)</span>
              <input className={css.input} value={form.args} onChange={(event) => set('args', event.target.value)} />
            </div>
            <div className={css.field}>
              <span className={css.label}>env(环境变量)</span>
              <KVRows rows={form.envRows} setRows={(rows) => set('envRows', rows)} keyPh="KEY" valPh="值" />
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className={css.field}>
              <span className={css.label}>url(MCP 端点)</span>
              <input className={css.input} value={form.url} onChange={(event) => set('url', event.target.value)} />
            </div>
            <div className={css.field}>
              <span className={css.label}>headers(请求头)</span>
              <KVRows rows={form.headersRows} setRows={(rows) => set('headersRows', rows)} keyPh="KEY" valPh="值" />
            </div>
          </div>
        )}
        <div className={css.field}>
          <span className={css.label}>将写入的 YAML 预览</span>
          <div className={css.preview}>{yaml}</div>
        </div>
        {message === null ? null : <div className={/失败/.test(message) ? css.error : css.ok}>{message}</div>}
        {actions}
      </div>
    </div>
  )
}

/** The MCP settings section. */
export function McpSection({ api }: McpSectionProps): ReactNode {
  const [state, setState] = useState<LoadState>({ status: 'loading', data: null, error: null })
  const [form, setForm] = useState<{ path: string; writable: boolean } | null>(null)

  const load = (): void => {
    if (api === undefined) {
      setState({ status: 'error', data: null, error: 'mcpConfig remote service 不可用' })
      return
    }
    setState({ status: 'loading', data: null, error: null })
    api.list().then(
      (data) => setState({ status: 'ready', data, error: null }),
      (error: unknown) => setState({
        status: 'error',
        data: null,
        error: error instanceof Error ? error.message : String(error),
      }),
    )
  }

  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  if (state.status === 'error') {
    return (
      <div className={css.wrap}>
        <StyleSheet />
        <div className={css.head}>
          <h2 className={css.title}>MCP</h2>
          <button type="button" className={css.btn} onClick={load}>重试</button>
        </div>
        <div className={css.error}>加载失败: {state.error}</div>
      </div>
    )
  }
  if (state.status === 'loading' || state.data === null) {
    return (
      <div className={css.wrap}>
        <StyleSheet />
        <div className={css.head}>
          <h2 className={css.title}>MCP</h2>
        </div>
        <div className={css.muted}>正在读取 MCP 配置…</div>
      </div>
    )
  }

  const data = state.data
  const writable = data.writable === true
  const profile = data.layers.profile

  return (
    <div className={css.wrap}>
      <StyleSheet />
      <div className={css.head}>
        <h2 className={css.title}>MCP</h2>
        <button type="button" className={css.btn} onClick={load} disabled={false}>刷新</button>
      </div>

      <div className={css.group}>
        <h3 className={css.groupTitle}>生效中的 MCP 服务器({data.effective.length})</h3>
        {data.effective.length === 0
          ? <div className={css.muted}>当前组合未挂载任何 MCP 服务器</div>
          : <div className={css.grid}>{data.effective.map((server) => <ServerCard key={server.id} server={server} />)}</div>}
      </div>

      {profile !== undefined && !profile.exists ? (
        <div className={css.muted}>配置文件{profile.path}不存在</div>
      ) : (
        <div className={css.muted}>
          {writable
            ? `写探测: ${profile?.path ?? ''} 成功`
            : `写探测: ${profile?.path ?? ''} ${data.writeError ?? ''}。新增配置时打开文件,复制生成的配置到文件中保存`}
        </div>
      )}

      <div className={css.group}>
        <div className={css.groupHead}>
          <h3 className={css.groupTitle}>全局级(profile 用户层)</h3>
          <code className={css.path}>{profile?.path ?? '(未知)'}</code>
          {profile !== undefined && api !== undefined && (
            <button type="button" className={css.btnPrimary}
              onClick={() => setForm({ path: profile.path, writable })}>新增</button>
          )}
        </div>
        {profile !== undefined && <Hits hits={profile.hits} />}
        <div className={css.muted}>{data.layers.overlay.note}</div>
      </div>

      {form !== null && api !== undefined && (
        <AddForm key={form.path} api={api} path={form.path} writable={form.writable}
          onClose={() => setForm(null)} onSaved={() => load()} />
      )}
    </div>
  )
}

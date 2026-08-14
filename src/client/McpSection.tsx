/**
 * MCP settings page, laid out like the Plugins settings section: the effective
 * server list on top, then the global profile declaration below. Cards are
 * PluginCard-style (collapsed by default, click to expand); the add form is an
 * inline editor in the Models custom-provider style. Global (profile patch) is
 * the single configuration source.
 *
 * All colors resolve through --dsw-alias-* tokens; the stylesheet is injected
 * as a <style> element (no CSS Modules in this package's build).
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
 * Section styles in the settings-panel design language: cards mirror PluginCard,
 * the editor mirrors the Models custom-provider form. Every color resolves
 * through a --dsw-alias-* token.
 */
const STYLES = `
.dshmcp-wrap{display:flex;flex-direction:column;gap:16px;padding:2px 0;max-width:760px}
.dshmcp-head{display:flex;align-items:center;gap:10px}
.dshmcp-title{font-size:16px;line-height:24px;font-weight:500;margin:0;color:var(--dsw-alias-label-primary)}
.dshmcp-muted{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}
.dshmcp-error{color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px;margin:0}
.dshmcp-ok{color:var(--dsw-alias-state-success-primary);font-size:12px;line-height:18px}
.dshmcp-group{display:flex;flex-direction:column;gap:8px}
.dshmcp-group-title{font-size:13px;font-weight:500;margin:0;color:var(--dsw-alias-label-primary)}
.dshmcp-path{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);font-family:ui-monospace,Menlo,Consolas,monospace;word-break:break-all}
.dshmcp-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;height:28px;padding:0 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:14px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer}
.dshmcp-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.dshmcp-btn:disabled{opacity:.4;cursor:default}
/* full-width dashed add button (Models add-button vocabulary) */
.dshmcp-add-button{box-sizing:border-box;width:100%;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:44px;border:1px dashed var(--dsw-alias-border-l3);border-radius:12px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:14px;line-height:22px;cursor:pointer}
.dshmcp-add-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.dshmcp-add-button:disabled{opacity:.4;cursor:default}
/* PluginCard disclosure card */
.dshmcp-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.dshmcp-card{list-style:none;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-3);transition:border-color .16s,background .16s}
.dshmcp-card:hover{border-color:var(--dsw-alias-label-dimmed)}
.dshmcp-card-open{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-label-dimmed)}
.dshmcp-card-header{width:100%;appearance:none;border:0;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer;display:flex;align-items:center;gap:12px;padding:14px 16px;border-radius:12px}
.dshmcp-card-header:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
.dshmcp-card-head-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.dshmcp-card-name-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
.dshmcp-card-name{font-size:15px;font-weight:600;line-height:1.4;color:var(--dsw-alias-label-primary)}
.dshmcp-card-desc{font-size:13px;line-height:1.5;color:var(--dsw-alias-label-tertiary);word-break:break-all}
.dshmcp-chevron{flex:none;width:9px;height:9px;border-right:1.5px solid currentcolor;border-bottom:1.5px solid currentcolor;transform:rotate(45deg) translate(-1px,-1px);transition:transform .16s;color:var(--dsw-alias-label-tertiary)}
.dshmcp-chevron-open{transform:rotate(-135deg) translate(-1px,-1px)}
.dshmcp-card-body{border-top:1px solid var(--dsw-alias-border-l2);margin:0 16px;padding:12px 0 8px;display:flex;flex-direction:column;gap:6px}
.dshmcp-badge{flex:none;padding:1px 6px;border:1px solid var(--dsw-alias-border-l3);border-radius:4px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}
.dshmcp-badge-stdio{color:var(--dsw-alias-brand-primary)}
.dshmcp-badge-http{color:var(--dsw-alias-state-success-primary)}
.dshmcp-badge-active{color:var(--dsw-alias-state-success-primary)}
.dshmcp-badge-disabled{color:var(--dsw-alias-label-tertiary)}
.dshmcp-row{font-size:12px;line-height:18px;display:flex;gap:6px;align-items:baseline}
.dshmcp-row-label{color:var(--dsw-alias-label-secondary);flex:none}
.dshmcp-code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;line-height:18px;word-break:break-all;color:var(--dsw-alias-label-primary)}
.dshmcp-chip{display:inline-block;font-size:11px;line-height:16px;padding:1px 6px;border:1px solid var(--dsw-alias-border-l2);border-radius:4px;margin:2px 4px 2px 0;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary)}
/* Models custom-provider editor form */
.dshmcp-editor{border-radius:12px;background:var(--dsw-alias-bg-module-platform);padding:14px 16px;display:flex;flex-direction:column;gap:14px}
.dshmcp-editor-header{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.dshmcp-editor-title{font-size:14px;line-height:22px;font-weight:500;color:var(--dsw-alias-label-primary)}
.dshmcp-editor-route{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);font-family:ui-monospace,Menlo,Consolas,monospace;word-break:break-all}
.dshmcp-field{display:flex;flex-direction:column;gap:6px}
.dshmcp-field-label{font-size:12px;line-height:18px;font-weight:500;color:var(--dsw-alias-label-secondary)}
.dshmcp-input{box-sizing:border-box;width:100%;height:32px;padding:0 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;font:inherit;font-size:14px;line-height:22px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}
.dshmcp-input:focus{outline:none;border-color:var(--dsw-alias-brand-primary)}
.dshmcp-input::placeholder{color:var(--dsw-alias-label-dimmed)}
.dshmcp-input:disabled{opacity:.6;cursor:default}
select.dshmcp-input{max-width:240px;cursor:pointer;appearance:none;padding-right:32px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M3 4.5L6 7.5L9 4.5' stroke='%2381858C' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 12px center;background-size:12px 12px}
.dshmcp-kvrow{display:flex;gap:6px;align-items:center}
.dshmcp-kvkey{flex:1}
.dshmcp-kvval{flex:1.6}
.dshmcp-preview{box-sizing:border-box;font-size:12px;line-height:18px;font-family:ui-monospace,Menlo,Consolas,monospace;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:8px 10px;white-space:pre;overflow:auto;max-height:180px;color:var(--dsw-alias-label-primary)}
.dshmcp-editor-actions{display:flex;justify-content:flex-end;gap:8px}
.dshmcp-editor-actions .dshmcp-btn-secondary,.dshmcp-editor-actions .dshmcp-btn-primary{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;height:36px;padding:0 14px;border:none;border-radius:18px;font:inherit;font-size:14px;line-height:22px;cursor:pointer}
.dshmcp-editor-actions .dshmcp-btn-secondary{border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary)}
.dshmcp-editor-actions .dshmcp-btn-secondary:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-solid)}
.dshmcp-editor-actions .dshmcp-btn-primary{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}
.dshmcp-editor-actions .dshmcp-btn-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}
.dshmcp-editor-actions .dshmcp-btn-secondary:disabled,.dshmcp-editor-actions .dshmcp-btn-primary:disabled{opacity:.4;cursor:default}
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
  muted: 'dshmcp-muted',
  error: 'dshmcp-error',
  ok: 'dshmcp-ok',
  group: 'dshmcp-group',
  groupTitle: 'dshmcp-group-title',
  path: 'dshmcp-path',
  btn: 'dshmcp-btn',
  addButton: 'dshmcp-add-button',
  list: 'dshmcp-list',
  card: 'dshmcp-card',
  cardOpen: 'dshmcp-card dshmcp-card-open',
  cardHeader: 'dshmcp-card-header',
  cardHeadText: 'dshmcp-card-head-text',
  cardNameRow: 'dshmcp-card-name-row',
  cardName: 'dshmcp-card-name',
  cardDesc: 'dshmcp-card-desc',
  chevron: 'dshmcp-chevron',
  chevronOpen: 'dshmcp-chevron dshmcp-chevron-open',
  cardBody: 'dshmcp-card-body',
  badge: 'dshmcp-badge',
  badgeStdio: 'dshmcp-badge dshmcp-badge-stdio',
  badgeHttp: 'dshmcp-badge dshmcp-badge-http',
  badgeActive: 'dshmcp-badge dshmcp-badge-active',
  badgeDisabled: 'dshmcp-badge dshmcp-badge-disabled',
  row: 'dshmcp-row',
  rowLabel: 'dshmcp-row-label',
  code: 'dshmcp-code',
  chip: 'dshmcp-chip',
  editor: 'dshmcp-editor',
  editorHeader: 'dshmcp-editor-header',
  editorTitle: 'dshmcp-editor-title',
  editorRoute: 'dshmcp-editor-route',
  field: 'dshmcp-field',
  fieldLabel: 'dshmcp-field-label',
  input: 'dshmcp-input',
  selectInput: 'dshmcp-input',
  kvrow: 'dshmcp-kvrow',
  kvkey: 'dshmcp-input dshmcp-kvkey',
  kvval: 'dshmcp-input dshmcp-kvval',
  preview: 'dshmcp-preview',
  editorActions: 'dshmcp-editor-actions',
  btnSecondary: 'dshmcp-btn-secondary',
  btnPrimary36: 'dshmcp-btn-primary',
}

/** One row-tag badge. */
function Badge({ className, text }: { className: string; text: string }): ReactNode {
  return <span className={className}>{text}</span>
}

/**
 * PluginCard-style disclosure card: a header that names the entry, collapsed
 * by default; clicking discloses the body (details + optional footer actions).
 */
function DisclosureCard({ name, badges, description, children }: {
  name: string
  badges?: ReactNode[]
  description?: ReactNode
  children?: ReactNode
}): ReactNode {
  const [open, setOpen] = useState(false)
  return (
    <li className={open ? css.cardOpen : css.card}>
      <button
        type="button"
        className={css.cardHeader}
        aria-expanded={open}
        aria-label={`${open ? '折叠' : '展开'}: ${name}`}
        onClick={() => { setOpen(!open) }}
      >
        <span className={css.cardHeadText}>
          <span className={css.cardNameRow}>
            <span className={css.cardName}>{name}</span>
            {badges}
          </span>
          {description !== undefined && <span className={css.cardDesc}>{description}</span>}
        </span>
        <span className={open ? css.chevronOpen : css.chevron} />
      </button>
      {open
        ? <div className={css.cardBody}>{children}</div>
        : null}
    </li>
  )
}

/** A composed (global) MCP server card in the effective list. */
function ServerCard({ server }: { server: McpServerEffective }): ReactNode {
  const stdio = server.transport === 'stdio'
  const description = stdio
    ? [server.command ?? '', server.args?.join(' ') ?? ''].filter(Boolean).join(' ')
    : (server.url ?? '')
  const rows: ReactNode[] = []
  if (stdio && server.command !== null) {
    rows.push(<div className={css.row} key="cmd"><span className={css.rowLabel}>命令</span><code className={css.code}>{server.command}</code></div>)
  }
  if (stdio && server.args !== null && server.args.length > 0) {
    rows.push(<div className={css.row} key="args"><span className={css.rowLabel}>参数</span><code className={css.code}>{server.args.join(' ')}</code></div>)
  }
  if (!stdio && server.url !== null) {
    rows.push(<div className={css.row} key="url"><span className={css.rowLabel}>URL</span><code className={css.code}>{server.url}</code></div>)
  }
  if (server.envKeys.length > 0) {
    rows.push((
      <div className={css.row} key="env">
        <span className={css.rowLabel}>环境变量</span>
        <span>{server.envKeys.map((key) => <span className={css.chip} key={key}>{key}: ••••</span>)}</span>
      </div>
    ))
  }
  if (server.headersKeys.length > 0) {
    rows.push((
      <div className={css.row} key="headers">
        <span className={css.rowLabel}>请求头</span>
        <span>{server.headersKeys.map((key) => <span className={css.chip} key={key}>{key}: ••••</span>)}</span>
      </div>
    ))
  }
  if (server.toolCallTimeoutMs !== null) {
    rows.push(<div className={css.row} key="timeout"><span className={css.rowLabel}>调用超时</span><span>{server.toolCallTimeoutMs} ms</span></div>)
  }
  return (
    <DisclosureCard
      name={server.serverName ?? server.id}
      description={description || undefined}
      badges={[
        stdio
          ? <Badge key="transport" className={css.badgeStdio} text="stdio" />
          : <Badge key="transport" className={css.badgeHttp} text="streamable-http" />,
        server.disabled
          ? <Badge key="state" className={css.badgeDisabled} text="disabled" />
          : <Badge key="state" className={css.badgeActive} text="active" />,
      ]}
    >
      {rows}
    </DisclosureCard>
  )
}

/** A global declaration row (profile patch hit) merged with its effective server. */
function GlobalRowCard({ hit, server }: {
  hit: LayerHit
  server?: McpServerEffective
}): ReactNode {
  const stdio = server?.transport === 'stdio'
  const rows: ReactNode[] = []
  if (stdio && server !== undefined && server.command !== null) {
    rows.push(<div className={css.row} key="cmd"><span className={css.rowLabel}>命令</span><code className={css.code}>{server.command}</code></div>)
  }
  if (!stdio && server !== undefined && server.url !== null) {
    rows.push(<div className={css.row} key="url"><span className={css.rowLabel}>URL</span><code className={css.code}>{server.url}</code></div>)
  }
  if (server?.envKeys !== undefined && server.envKeys.length > 0) {
    rows.push((
      <div className={css.row} key="env">
        <span className={css.rowLabel}>环境变量</span>
        <span>{server.envKeys.map((key) => <span className={css.chip} key={key}>{key}: ••••</span>)}</span>
      </div>
    ))
  }
  return (
    <DisclosureCard
      name={hit.serverName ?? hit.id}
      description={`第 ${hit.line} 行`}
      badges={[
        hit.disabled
          ? <Badge key="state" className={css.badgeDisabled} text="disabled" />
          : server !== undefined
            ? <Badge key="state" className={css.badgeActive} text="生效中" />
            : <Badge key="state" className={css.badge} text="未生效" />,
      ]}
    >
      {rows}
    </DisclosureCard>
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
          <button type="button" className={css.btn} aria-label="删除该行" onClick={() => remove(index)}>删</button>
        </div>
      ))}
      <button type="button" className={css.btn} onClick={add}>+ 添加</button>
    </div>
  )
}

/** Models custom-provider style editor for the global profile patch. */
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

  return (
    <div className={css.editor}>
      <div className={css.editorHeader}>
        <span className={css.editorTitle}>新增 MCP 服务器</span>
        <span className={css.editorRoute}>{path}</span>
      </div>
      <div className={css.field}>
        <span className={css.fieldLabel}>serverName(必填,唯一命名空间)</span>
        <input className={css.input} value={form.serverName} onChange={(event) => set('serverName', event.target.value)} />
      </div>
      <div className={css.field}>
        <span className={css.fieldLabel}>id(可选,默认 mcp-&lt;serverName&gt;)</span>
        <input className={css.input} value={form.id} onChange={(event) => set('id', event.target.value)} />
      </div>
      <div className={css.field}>
        <span className={css.fieldLabel}>传输方式</span>
        <select className={css.selectInput} value={form.transport}
          onChange={(event) => set('transport', event.target.value as FormState['transport'])}>
          <option value="stdio">stdio(子进程)</option>
          <option value="streamable-http">streamable-http(HTTP URL)</option>
        </select>
      </div>
      {form.transport === 'stdio' ? (
        <>
          <div className={css.field}>
            <span className={css.fieldLabel}>command(可执行文件)</span>
            <input className={css.input} value={form.command} onChange={(event) => set('command', event.target.value)} />
          </div>
          <div className={css.field}>
            <span className={css.fieldLabel}>args(空格分隔)</span>
            <input className={css.input} value={form.args} onChange={(event) => set('args', event.target.value)} />
          </div>
          <div className={css.field}>
            <span className={css.fieldLabel}>env(环境变量)</span>
            <KVRows rows={form.envRows} setRows={(rows) => set('envRows', rows)} keyPh="KEY" valPh="值" />
          </div>
        </>
      ) : (
        <>
          <div className={css.field}>
            <span className={css.fieldLabel}>url(MCP 端点)</span>
            <input className={css.input} value={form.url} onChange={(event) => set('url', event.target.value)} />
          </div>
          <div className={css.field}>
            <span className={css.fieldLabel}>headers(请求头)</span>
            <KVRows rows={form.headersRows} setRows={(rows) => set('headersRows', rows)} keyPh="KEY" valPh="值" />
          </div>
        </>
      )}
      <div className={css.field}>
        <span className={css.fieldLabel}>将写入的 YAML 预览</span>
        <div className={css.preview}>{yaml}</div>
      </div>
      {message === null ? null : <div className={/失败/.test(message) ? css.error : css.ok}>{message}</div>}
      <div className={css.editorActions}>
        <button type="button" className={css.btnSecondary} onClick={onClose} disabled={saving}>取消</button>
        {writable
          ? <button type="button" className={css.btnPrimary36} onClick={save} disabled={saving}>
            {saving ? '保存中…' : '保存'}
          </button>
          : (
            <>
              <button type="button" className={css.btnPrimary36} onClick={copy}>复制新增配置</button>
              <button type="button" className={css.btnPrimary36} onClick={open}>打开配置</button>
            </>
          )}
      </div>
    </div>
  )
}

/** The MCP settings section: effective servers on top, global profile below. */
export function McpSection({ api }: McpSectionProps): ReactNode {
  const [state, setState] = useState<LoadState>({ status: 'loading', data: null, error: null })
  const [showForm, setShowForm] = useState(false)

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

  const effectiveCards = data.effective.length === 0
    ? <div className={css.muted}>当前组合未挂载任何 MCP 服务器</div>
    : <ul className={css.list}>{data.effective.map((server) => <ServerCard key={server.id} server={server} />)}</ul>

  return (
    <div className={css.wrap}>
      <StyleSheet />
      <div className={css.head}>
        <h2 className={css.title}>MCP</h2>
        <button type="button" className={css.btn} onClick={load} disabled={false}>刷新</button>
      </div>

      <div className={css.group}>
        <h3 className={css.groupTitle}>生效中的 MCP 服务器({data.effective.length})</h3>
        {effectiveCards}
      </div>

      {profile !== undefined && (
        <div className={css.group}>
          <h3 className={css.groupTitle}>全局级(profile 用户层)</h3>
          <div className={css.row}>
            <span className={css.rowLabel}>配置地址:</span>
            <code className={css.path}>{profile.path}</code>
            {profile.exists
              ? (writable
                ? <span className={css.ok}>可写</span>
                : <span className={css.error}>{data.writeError ?? '不可写'}</span>)
              : <span className={css.muted}>文件不存在</span>}
          </div>
          {api !== undefined && (
            <button type="button" className={css.addButton}
              onClick={() => setShowForm(!showForm)}>
              + 新增 MCP 配置
            </button>
          )}
          {showForm && api !== undefined && profile !== undefined && (
            <AddForm key={profile.path} api={api} path={profile.path} writable={writable}
              onClose={() => setShowForm(false)} onSaved={() => load()} />
          )}
          {profile.hits.length === 0
            ? <div className={css.muted}>profile 中无 MCP 声明</div>
            : (
              <ul className={css.list}>
                {profile.hits.map((hit) => {
                  const server = data.effective.find((entry) => entry.serverName === hit.serverName)
                  return <GlobalRowCard key={`${hit.id}:${hit.line}`} hit={hit} server={server} />
                })}
              </ul>
            )}
          <div className={css.muted}>{data.layers.overlay.note}</div>
        </div>
      )}
    </div>
  )
}

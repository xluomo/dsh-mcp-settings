/**
 * dsh-mcp-settings build: the node half (lib/index.js) plus the browser
 * client bundle (lib/client.js) in the module-table format the web client
 * loader consumes (window.__ModuleLoader__.load). Externals come from the
 * shared platform module table; everything else is inlined.
 *
 * Types are emitted by tsc (lib/types); tsdown ships JS only.
 */
import { defineConfig } from 'tsdown'

/** Specifiers the shell shares into the frozen browser module table. */
const PLATFORM_MODULES = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-web-react',
  '@deepseek-ai/dsh-client-ui-primitives',
] as const

/** Documented module-table exemption: the snapshot-store engine. */
const RUNTIME_STORE = '@deepseek-ai/dsh-client-runtime/client'

/** Everything the client bundle leaves to the loader module table. */
const CLIENT_EXTERNALS: readonly string[] = [...PLATFORM_MODULES, RUNTIME_STORE]

/** Node-half runtime dependencies, resolved from the host's own packages. */
const NODE_EXTERNALS: readonly string[] = ['@deepseek-ai/cordis', '@deepseek-ai/dsh-typert-protocol']

export default defineConfig([
  {
    name: 'dsh-mcp-settings',
    entry: { index: 'src/index.ts' },
    outDir: 'lib',
    format: ['esm'],
    platform: 'node',
    target: 'es2022',
    dts: false,
    clean: true,
    fixedExtension: false,
    deps: {
      neverBundle: [...NODE_EXTERNALS],
      alwaysBundle: (id: string) => !NODE_EXTERNALS.includes(id),
    },
  },
  {
    name: 'dsh-mcp-settings/client',
    entry: { client: 'src/client/index.ts' },
    outDir: 'lib',
    format: 'cjs',
    platform: 'browser',
    target: 'es2022',
    dts: false,
    clean: false,
    sourcemap: true,
    fixedExtension: false,
    deps: {
      neverBundle: [...CLIENT_EXTERNALS],
      alwaysBundle: (id: string) => !CLIENT_EXTERNALS.includes(id),
    },
    define: {
      'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV ?? 'production'),
    },
    outputOptions: {
      entryFileNames: 'client.js',
      banner: 'window.__ModuleLoader__.load({ id: "dsh-mcp-settings", factory: (require) => {',
      footer: 'return module.exports; } });',
      intro: 'var module = { exports: {} }; var exports = module.exports;',
    },
  },
])

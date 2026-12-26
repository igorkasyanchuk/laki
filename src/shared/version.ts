// A9: Laki's version: the build's (electron.vite.config.ts' define, from package.json), else package.json's beside the
// source (run from src/: tests, bin/laki.js before a build). Never the app binary's: run bare, it opens the window
import { readFileSync } from 'node:fs'

declare const __VERSION__: string | undefined
export const VERSION: string =
  typeof __VERSION__ === 'string'
    ? __VERSION__
    : (() => {
        try {
          return String(JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version)
        } catch {
          return 'unknown'
        }
      })()

// E43: the commit it was built from, its tree, with changes not committed or not, when; {} run from source
export type BuildOf = { sha?: string; tree?: string; dirty?: boolean; at?: string }
declare const __BUILD__: BuildOf | undefined
export const BUILD: BuildOf = typeof __BUILD__ === 'object' ? __BUILD__ : {}
// the app this code is in, or its checkout: where it was started from (never its environment)
const HERE = decodeURIComponent(new URL('.', import.meta.url).pathname)
export const BUILT_FROM = /^(.*?\.app)\/Contents\//.exec(HERE)?.[1] ?? HERE.replace(/^(.*)\/(out|src)\/.*$/, '$1')

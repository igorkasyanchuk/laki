// The sidebar's look (Settings › Appearance) as attributes and variables on it: apart from SettingsLook.tsx, whose page
// and Find a setting's map load with Settings, not with the window
import type { CSSProperties } from 'react'
import type { ProjectLook, SideLook } from '../../shared/types'

// Settings › Appearance › Project names: what's not the theme's goes on the sidebar, as data-ph-* (styles.css) and
// the values as --ph-* (spacing, size, weight: any CSS value; a font by its name: data-ph-font custom, --ph-font)
const own = (pl: ProjectLook | undefined, k: keyof ProjectLook) => (pl?.[k] && pl[k] !== 'theme' ? pl[k] : undefined)
const named = (f?: string) => !!f && f !== 'ui' && f !== 'mono'
const fontVar = (f: string) => `${JSON.stringify(f)}, var(--ui-font)`
// color: unset is auto (the accent, in every theme but a look whose head is a band: styles.css), else as set
export const phAttrs = (pl?: ProjectLook) => ({
  ...Object.fromEntries((['font', 'case', 'spacing', 'size', 'weight'] as const).flatMap(k => (own(pl, k) ? [[`data-ph-${k}`, k === 'font' ? (named(own(pl, k)) ? 'custom' : own(pl, k)) : k === 'case' ? own(pl, k) : '']] : []))),
  ...(pl?.color !== 'theme' && { 'data-ph-color': pl?.color ?? 'auto' }),
})
export const phVars = (pl?: ProjectLook) => ({ ...Object.fromEntries((['spacing', 'size', 'weight'] as const).flatMap(k => (own(pl, k) ? [[`--ph-${k}`, own(pl, k)]] : []))), ...(named(own(pl, 'font')) && { '--ph-font': fontVar(own(pl, 'font')!) }) }) as CSSProperties
// …and its lines and rows (SideLook): the variables looks set (styles.css .project-ws), nearer than the theme's; its font
const SIDE_VARS = { guide: '--ws-guide', divider: '--proj-divider', indent: '--ws-indent', rows: '--ws-h', text: '--ws-font', icons: '--ws-icon', head: '--ph-h', gap: '--proj-gap', rowGap: '--ws-gap' } as const
export const sideVars = (sl?: SideLook) => ({ ...Object.fromEntries((Object.keys(SIDE_VARS) as (keyof typeof SIDE_VARS)[]).flatMap(k => (sl?.[k] && sl[k] !== 'theme' ? [[SIDE_VARS[k], sl[k]]] : []))), ...(sl?.font && { '--side-font': fontVar(sl.font) }) }) as CSSProperties
export const sideAttrs = (sl?: SideLook, pl?: ProjectLook) => ({ ...phAttrs(pl), ...(sl?.font && { 'data-side-font': '' }) })

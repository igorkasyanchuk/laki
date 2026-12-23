// F67: which view a file an agent shows gets (ShownBody.tsx Plain), by what the daemon read of it, and its icon in the strip
import type { IconName } from '../../shared/icons.ts'
import type { ShowKind } from '../../shared/showQueue.ts'

type Read = { image?: string; src?: string; media?: string; text?: string; pdf?: { pages: unknown[] }; doc?: unknown; slides?: unknown; sheets?: unknown[] }
export type ShownView = 'image' | 'video' | 'audio' | 'pdf' | 'doc' | 'slides' | 'sheets' | 'md' | 'text' | 'card'
export const shownView = (kind: ShowKind, got: Read): ShownView =>
  got.image ? 'image'
    : got.src && kind === 'video' ? 'video'
      : got.src && got.media === 'audio' ? 'audio'
        : got.pdf?.pages.length ? 'pdf'
          : got.doc ? 'doc'
            : got.slides ? 'slides'
              : got.sheets?.length ? 'sheets'
                : typeof got.text === 'string' && kind === 'md' ? 'md'
                  : typeof got.text === 'string' && kind !== 'page' ? 'text'
                    : 'card'

const KIND_ICON: Partial<Record<ShowKind, IconName>> = { image: 'image', video: 'film', page: 'globe', pdf: 'fileText', md: 'fileText' }
const EXT_ICON: [RegExp, IconName][] = [[/\.docx?$|\.docm$/i, 'fileText'], [/\.xls[xm]?$/i, 'table'], [/\.pptx?$/i, 'layout'], [/\.(mp3|wav|m4a|aac|ogg|flac)$/i, 'music']]
export const shownIcon = (kind: ShowKind, name: string): IconName => KIND_ICON[kind] ?? EXT_ICON.find(([re]) => re.test(name))?.[1] ?? 'file'

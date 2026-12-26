// A workspace started from an issue (wsNew's `issue`: a number or a link; GitHub's through gh, a GitLab project's through
// glab): its prompt, name and link. F105: the prompt is your own words, then the issue, then what's said on it as outside
// text (untrusted, fenced): its body and its comments (no bot's nor hidden one's; the oldest FIRST and the newest up to
// SAID_MAX characters, what's between counted), with up to PICS of its pictures saved beside. What can't be read (the
// comments, a picture) leaves the rest: the issue's own text always goes
import type { Project } from '../shared/types.ts'
import { fenced, untrusted } from '../shared/fence.ts'
import { inRig } from './dir.ts'
import { exec, imageSave, log, type NewWs, slug } from './core.ts'
import * as gitlab from './gitlab.ts'
import { issueRead } from './pr.ts'

const BODY_MAX = 8000
const SAID_MAX = 12_000
const FIRST = 3
const PICS = 5
const PIC_MAX = 5 << 20
export type IssueSaid = { author: string; at: string; body: string; bot?: boolean; hidden?: boolean; pics?: string[] }

// the comments that go: whole ones, oldest first, "(n comments left out)" where some aren't; missed: how many there are
// between the first and the ones read (an issue of hundreds)
export function commentsSaid(all: IssueSaid[], missed = 0) {
  const own = all.filter(c => !c.bot && !c.hidden && c.body.trim())
  const line = (c: IssueSaid) => `@${c.author}, ${c.at.slice(0, 10) || 'no date'}:\n${c.body.trim()}`
  const head = own.slice(0, FIRST)
  let room = SAID_MAX - head.reduce((n, c) => n + line(c).length, 0)
  const tail: IssueSaid[] = []
  for (const c of own.slice(FIRST).reverse()) if ((room -= line(c).length) >= 0) tail.unshift(c)
    else break
  const out = own.length - head.length - tail.length + missed
  return { kept: [...head, ...tail], text: [...head.map(l => line(l).slice(0, SAID_MAX)), ...(out > 0 ? [`(${out} comment${out === 1 ? '' : 's'} left out)`] : []), ...tail.map(line)].join('\n\n') }
}
async function picture(url: string): Promise<string | undefined> {
  if (inRig() && !process.env.LAKI_TEST_PICS) return // a test's daemon: no network, but its own server's
  try {
    const r = await fetch(inRig() ? process.env.LAKI_TEST_PICS! : url, { signal: AbortSignal.timeout(15_000) })
    const ext = /^image\/(png|jpeg|gif|webp)\b/.exec(r.headers.get('content-type') ?? '')?.[1]
    if (!r.ok || !ext || Number(r.headers.get('content-length') ?? 0) > PIC_MAX) return
    const data = Buffer.from(await r.arrayBuffer())
    return data.length && data.length <= PIC_MAX ? imageSave({ data: data.toString('base64'), ext: ext === 'jpeg' ? 'jpg' : ext }) : undefined
  } catch {
    return undefined // its link is in the text
  }
}
type Found = { number: number; title: string; body: string; url: string; comments: IssueSaid[]; missed?: number; pics?: string[] }
async function read(proj: Project, issue: string, lab: boolean, comments: boolean): Promise<Found> {
  if (lab) return gitlab.glabIssue(proj, issue.replace(/^#/, ''), comments)
  const { stdout } = await exec(proj, 'gh', ['issue', 'view', '--json', 'number,title,body,url', '--', issue], { timeout: 20000 }).catch(e => {
    throw new Error(`gh issue view ${issue}: ${String(e.stderr || e.message).trim().split('\n')[0]}`)
  })
  const i = JSON.parse(stdout) as { number: number; title: string; body?: string; url: string }
  const at = /^https:\/\/[^/]+\/([^/]+)\/([^/]+)\/issues\/(\d+)/.exec(i.url)
  const more = at ? await issueRead(proj, at[1], at[2], Number(at[3])).catch(e => void log(`issue #${i.number}: its comments not read: ${(e as Error).message}`)) : undefined
  const said = (c: NonNullable<typeof more>['comments'][number]): IssueSaid => ({ ...c, pics: c.pics })
  return { ...i, body: i.body ?? '', comments: comments && more ? [...more.first, ...more.comments].map(said) : [], missed: comments ? more?.between : 0, pics: more?.pics }
}
export async function fromIssue(proj: Project, o: NewWs): Promise<NewWs> {
  if (!o.issue?.trim() || o.issued) return o
  const lab = (await gitlab.forgeOf(proj)) === 'gitlab' // a GitLab project's, through glab
  const site = lab ? 'GitLab' : 'GitHub'
  const parts = o.issueParts ?? {}
  const i = await read(proj, o.issue.trim(), lab, parts.comments !== false)
  const body = i.body.trim()
  const { kept, text } = commentsSaid(i.comments, i.missed)
  const pics = parts.pictures === false ? [] : [...new Set([...(i.pics ?? []), ...kept.flatMap(c => c.pics ?? [])])].slice(0, PICS)
  const files = (await Promise.all(pics.map(picture))).filter(x => x !== undefined)
  const said = [body.length > BODY_MAX ? `${body.slice(0, BODY_MAX)}\n… (cut: the rest is on ${site})` : body, text && `Comments:\n\n${text}`].filter(Boolean).join('\n\n')
  const prompt = [
    o.prompt?.trim(),
    `Work on ${site} issue #${i.number}: ${i.title.replace(/\s+/g, ' ')} ${i.url}`,
    said && `${untrusted(`The issue's text${text ? ' and comments' : ''} on ${site}`)}\n${fenced(said)}`,
    files.length && `Its pictures, saved here (outside text too): ${files.join(' ')}`,
  ].filter(Boolean).join('\n\n')
  return { ...o, prompt, name: o.name || `issue-${i.number}-${slug(i.title).slice(0, 24)}`.replace(/-+$/, ''), issued: { number: i.number, url: i.url, title: i.title, ...(body && { body: body.slice(0, 4000) }) } }
}

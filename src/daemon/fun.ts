// The header's fun button: a random meme, for a break, from r/memes, r/ProgrammerHumor or r/wholesomememes, pictures
// only. A subreddit's hot posts come from Reddit (hot.json), else meme-api.com, which serves the same (Reddit's bot wall,
// "blocked by network security", turns requests away now and then, more so from some networks); they're kept 15 minutes,
// and a click gets one at random that wasn't shown yet (the last 500). Only on a click; nothing NSFW or spoilered; the
// picture comes back as a data: URL (the page's CSP loads nothing from the web), 8 MB at most.
// LAKI_MEME_API: tests' fake server for both, on this Mac only.
import { readCapped } from '../shared/conn.ts'

const UA = 'web:laki:v1.0.0 (by /u/laki-app)' // Reddit's format: <platform>:<app>:<version> (by /u/<user>)
const MAX = 8 << 20
const fake = () => (/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(process.env.LAKI_MEME_API ?? '') ? process.env.LAKI_MEME_API! : '')

export type Meme = { title: string; link: string; image: string; by?: string; sub?: string }
type Post = { title: string; link: string; url: string; by?: string; sub: string }
type Raw = { title?: unknown; url?: unknown; author?: string; permalink?: string; postLink?: string; over_18?: boolean; nsfw?: boolean; spoiler?: boolean; stickied?: boolean } // a post as the site sends it

const SUBS = ['memes', 'ProgrammerHumor', 'wholesomememes']
const KEEP = 15 * 60000
const pools = new Map<string, { at: number; posts: Post[] }>() // each subreddit's pictures, as last fetched
const seen: string[] = [] // pictures shown (their URLs), oldest first

const LIST_MAX = 2 << 20 // a list of posts: 2 MB read at most
// a list: no redirect followed (an answer elsewhere isn't the list), 2 MB at most
const json = async (url: string) => {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(8000), redirect: 'error' })
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`)
  const { text, cut } = await readCapped(r, LIST_MAX)
  if (cut) throw new Error(`${new URL(url).host} answered more than ${LIST_MAX >> 20} MB`)
  return JSON.parse(text)
}
// a picture's URL: https (or the fake server's), a still or a GIF
const safe = (u: string) => u.startsWith('https://') || (!!fake() && u.startsWith(`${fake()}/`))
const picture = (u: unknown): u is string => typeof u === 'string' && /\.(png|jpe?g|gif|webp)(\?|$)/i.test(u) && safe(u)

async function fromReddit(sub: string): Promise<Post[]> {
  const d = await json(`${fake() || 'https://www.reddit.com'}/r/${sub}/hot.json?limit=100&raw_json=1`)
  return (d?.data?.children ?? [])
    .map((c?: { data?: Raw }) => c?.data)
    .filter((p?: Raw): p is Raw & { url: string } => !!p && !p.over_18 && !p.spoiler && !p.stickied && picture(p.url))
    .map((p: Raw & { url: string }) => ({ title: String(p.title ?? ''), link: `https://www.reddit.com${p.permalink ?? ''}`, url: p.url, by: p.author, sub }))
}

async function fromMirror(sub: string): Promise<Post[]> {
  const d = await json(`${fake() || 'https://meme-api.com'}/gimme/${sub}/50`)
  return (Array.isArray(d?.memes) ? d.memes : [])
    .filter((p?: Raw): p is Raw & { url: string } => !!p && !p.nsfw && !p.spoiler && picture(p.url))
    .map((p: Raw & { url: string }) => ({ title: String(p.title ?? ''), link: p.postLink && /^https:\/\//.test(p.postLink) ? p.postLink : `https://www.reddit.com/r/${sub}`, url: p.url, by: p.author, sub })) // a link it gives: only https
}

// a subreddit's pictures: the kept ones, fetched again once 15 minutes old or all shown
async function postsOf(sub: string) {
  const kept = pools.get(sub)
  if (kept && Date.now() - kept.at < KEEP && kept.posts.some(p => !seen.includes(p.url))) return kept.posts
  const posts = await fromReddit(sub).then(
    ps => (ps.length ? ps : fromMirror(sub)),
    () => fromMirror(sub),
  )
  pools.set(sub, { at: Date.now(), posts })
  return posts
}

const shuffle = <T>(a: T[]) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export async function meme(): Promise<Meme> {
  let why = ''
  for (const sub of shuffle([...SUBS])) {
    try {
      const posts = await postsOf(sub)
      const fresh = posts.filter(p => !seen.includes(p.url))
      for (const m of shuffle(fresh.length ? fresh : [...posts]).slice(0, 3)) {
        seen.push(m.url)
        if (seen.length > 500) seen.shift()
        const r = await fetch(m.url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(10000) }).catch(e => ((why = (e as Error).message), null))
        const type = (r?.headers.get('content-type') ?? '').split(';')[0]
        if (!r?.ok || !safe(r.url) || !type.startsWith('image/') || Number(r.headers.get('content-length')) > MAX) {
          void r?.body?.cancel().catch(() => {}) // its connection let go now, not at GC
          continue // redirected: still https
        }
        const parts: Buffer[] = []
        let size = 0
        for await (const b of r.body ?? []) {
          if ((size += b.length) > MAX) break // no content-length, or a wrong one: no more than 8 MB read (break cancels it)
          parts.push(Buffer.from(b))
        }
        if (size > MAX) continue
        const buf = Buffer.concat(parts)
        return { title: m.title, link: m.link, by: m.by, sub, image: `data:${type};base64,${buf.toString('base64')}` }
      }
    } catch (e) {
      why = (e as Error).message
    }
  }
  throw new Error(`no meme this time${why ? ` (${why})` : ''}: try Next again`)
}

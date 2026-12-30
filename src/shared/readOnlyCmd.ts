// A355: a bot's "Read-only commands without asking" (Bot.readOnly, off by default): whether a command only reads, decided on
// all of it, never on how it starts. It fails closed: what isn't known here in full is a no, and the command gets Ask me's
// card as before. Read by the shell's own rules for the little it lets through: words of plain characters or whole quotes
// ('…', or "…" with nothing the shell expands), and | between commands that are each on the list. No ;, &, <, >, $, `, (, ),
// {, }, \, #, !, ~, *, ?, [, a newline or a control character outside quotes, no VAR=x before a command. Each command has
// its flags by name (no other), and its paths come back for the caller to check (botWork.ts: inside the bot's folders, no
// secret's file). Nothing here can write, run another program, wait for ever or print the environment: so no git (its
// config runs programs: laki_git, laki_diff), find (-exec, -delete), env, awk, sed, xargs, curl; ps by its columns alone,
// never a process's arguments or environment; sort without -o, uniq without its second file, date and hostname without what
// sets them
const MAX = 1000
const PLAIN = /[\w./:@%+,=-]/

// the words of each command of a pipeline, or nothing: something in it isn't plain
export function plainWords(cmd: string): string[][] | undefined {
  if (!cmd.trim() || cmd.length > MAX) return
  const out: string[][] = [[]]
  let word: string | undefined
  const end = () => (word !== undefined && out.at(-1)!.push(word), (word = undefined))
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i]
    if (c === ' ') end()
    else if (c === '|') {
      end()
      if (cmd[i + 1] === '|' || cmd[i + 1] === '&' || !out.at(-1)!.length) return
      out.push([])
    } else if (c === "'" || c === '"') {
      const to = cmd.indexOf(c, i + 1)
      if (to < 0) return
      const s = cmd.slice(i + 1, to)
      if (/[^\x20-\x7e\u00a1-\u1fff\u2c00-\ud7ff\u3000-\ufdcf\ufe30-\ufefe]/.test(s) || (c === '"' && /[$`\\!]/.test(s))) return // a control or hidden character; what "…" expands
      word = (word ?? '') + s
      i = to
    } else if (PLAIN.test(c)) word = (word ?? '') + c
    else return
  }
  end()
  return out.every(w => w.length) ? out : undefined
}

// short: one-letter flags, together or apart (-lah); valued: ones that take a value, in the same word or the next, each with
// what it may be; long: whole words. args: what the rest may be: none, paths, or a check of its own (its paths back)
type Rule = { short?: string; valued?: Record<string, RegExp>; long?: RegExp; need?: (flags: string[]) => boolean; args?: 'none' | 'paths' | ((a: string[]) => string[] | undefined) }
const N = /^\d{1,7}$/
const NUM = /^[+-]?\d{1,9}$/
const COL = '(?:pid|ppid|pgid|pcpu|%cpu|pmem|%mem|rss|vsz|etime|time|stat|state|user|uid|tty|nice|pri|lstart|ucomm|comm)=?' // never args, command, environ
const COLS = new RegExp(`^${COL}(?:,${COL})*$`)
const LIST: Record<string, Rule> = {
  pwd: {}, uptime: {}, whoami: {}, arch: {}, vm_stat: {}, sw_vers: { long: /^-{1,2}(?:productName|productVersion|buildVersion)$/ }, hostname: { short: 's' }, uname: { short: 'amnprsv' }, id: { short: 'un' },
  date: { short: 'u', args: a => (a.length <= 1 && a.every(x => x.startsWith('+')) ? [] : undefined) }, // date 0101…: sets it
  sysctl: { short: 'n', args: a => (a.length && a.every(x => /^[a-z][\w.]*$/.test(x) && !/env|args|proc/i.test(x)) ? [] : undefined) }, // name=value: sets it
  ps: { short: 'Aaxcrm', valued: { o: COLS, p: /^\d+(?:,\d+)*$/ }, need: f => f.includes('o') },
  top: { valued: { l: /^1$/, n: N, o: /^[-+]?(?:cpu|mem|rsize|pid|time)$/ }, need: f => f.includes('l') },
  df: { short: 'hHkmiPl', args: 'paths' }, du: { short: 'hskmcax', valued: { d: N }, args: 'paths' },
  ls: { short: 'aAlhtrSR1FdpGiTnogcu', args: 'paths' }, stat: { short: 'xsl', args: 'paths' },
  cat: { short: 'nbsv', args: 'paths' }, wc: { short: 'lwcm', args: 'paths' },
  head: { valued: { n: NUM, c: N }, long: /^-\d{1,7}$/, args: 'paths' }, tail: { short: 'r', valued: { n: NUM, c: NUM }, long: /^-\d{1,7}$/, args: 'paths' }, // no -f: it never ends
  grep: { short: 'invclLwxoqshHEF', valued: { A: N, B: N, C: N, m: N }, args: a => (a.length ? a.slice(1) : undefined) }, // no -r (every file under it, an .env too), no -f
  sort: { short: 'nrufhbd', valued: { k: /^[\d.,nrbfd]+$/, t: /^[^\0]$/ }, args: 'paths' },
  uniq: { short: 'cdui', args: a => (a.length <= 1 ? a : undefined) }, // its second is written
  cut: { short: 's', valued: { d: /^[^\0]$/, f: /^[\d,-]+$/, c: /^[\d,-]+$/ }, args: 'paths' },
  tr: { short: 'dsc', args: a => (a.length && a.length <= 2 ? [] : undefined) },
  lsof: { short: 'nPi', long: /^(?:-i(?:TCP|UDP)?(?::\d{1,5})?|-sTCP:LISTEN|-nP|-Pn)$/, need: f => f.some(x => x === 'i' || x.startsWith('-i')) },
}
function ruled([name, ...rest]: string[]): string[] | undefined {
  const rule = Object.hasOwn(LIST, name) ? LIST[name] : undefined
  if (!rule) return
  const [flags, args]: string[][] = [[], []]
  for (let i = 0, over = false; i < rest.length; i++) {
    const w = rest[i]
    if (over || !w.startsWith('-') || w === '-') {
      if (!w) return
      args.push(w)
      continue
    }
    if (args.length) return // a flag after a word: some programs read it as one, some as a file's name
    if (w === '--') (over = true)
    else if (rule.long?.test(w)) flags.push(w)
    else
      for (let j = 1; j < w.length; j++) {
        const f = w[j]
        const is = rule.valued && Object.hasOwn(rule.valued, f) ? rule.valued[f] : undefined
        if (is) {
          const v = j + 1 < w.length ? w.slice(j + 1) : rest[++i]
          if (v === undefined || !is.test(v)) return
          flags.push(f)
          break
        }
        if (!rule.short?.includes(f)) return
        flags.push(f)
      }
  }
  if (rule.need && !rule.need(flags)) return
  const a = rule.args ?? 'none'
  if (a === 'none') return args.length ? undefined : []
  return a === 'paths' ? args : a(args)
}

// the paths it reads when all of it only reads; nothing: it doesn't, or that isn't sure
export function readOnlyCmd(cmd: string): string[] | undefined {
  const paths: string[] = []
  for (const c of plainWords(cmd) ?? [[]]) {
    const got = c.length ? ruled(c) : undefined
    if (!got) return
    paths.push(...got.filter(p => p !== '-'))
  }
  return paths
}

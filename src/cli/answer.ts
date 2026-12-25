// laki answer <ws|.>[/<tab>] [<n>] [why] (A122): an agent's question answered from a terminal of yours. No number: what it
// asks and its choices; a number: that choice, words after a no as why. What was shown last is kept by its mark
// (<data>/cli-asks.json), so an answer to one it asks no more is refused (core.ts answer's seen); nothing shown before: said
// with the answer. A plan, a form, a secret, several questions on one card, or one a rule of yours holds: Laki's window.
// Exit 0: shown or answered; 2: not, and why. An agent's: refused by the daemon (gates.ts)
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { askMark, optLabel, sayable, secretText } from '../shared/ask.ts'
import { dataDir, rpc } from '../shared/conn.ts'
import type { TabView, View } from '../shared/types.ts'
import { wsNamed } from './check.ts'

// an agent's words on your terminal: no escape or control character of theirs, which could redraw what you read
const plain = (s: string) => s.replace(/\r\n?/g, '\n').replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ')
const file = () => join(dataDir(), 'cli-asks.json')
function shown(): Record<string, string> {
  try {
    return JSON.parse(readFileSync(file(), 'utf8'))
  } catch {
    return {} // none yet
  }
}
function keep(tab: string, mark?: string) {
  const { [tab]: _, ...rest } = shown()
  try {
    writeFileSync(file(), JSON.stringify(Object.fromEntries([...Object.entries(rest), ...(mark ? [[tab, mark]] : [])].slice(-20))), { mode: 0o600 })
  } catch {} // no data folder here: the next answer says the question again
}

const asked = (t: TabView) => {
  const a = t.ask!
  const what = a.tool && a.tool !== 'AskUserQuestion' ? `${a.tool}${a.cmd || a.what ? `: ${a.cmd ?? a.what}` : ''}` : ''
  return plain([`${t.name} asks: ${what || a.question || 'pick one'}`, what && a.question, secretText(a)].filter(Boolean).join('\n'))
}
const choices = (t: TabView) => t.ask!.options.map(o => `  ${o.n}  ${plain(optLabel(t.ask!, o))}`).join('\n')
// one only the window can answer, and why
const windowOnly = (t: TabView) =>
  t.planAsk || t.ask?.tool === 'ExitPlanMode' ? 'has a plan to approve' : t.secret ? 'asks for a secret' : t.elicit ? 'asks you to fill in a form' : t.ask?.steps ? 'asks several questions at once' : t.ask?.guard ? `asks what a rule of yours holds (${plain(t.ask.guard.note)})` : !t.ask?.options.length ? 'waits for you, with no choices Laki can read' : ''

export async function answerCmd(ref: string | undefined, n: string | undefined, say: string, from?: object): Promise<{ code: 0 | 2; text?: string; error?: string; tab?: string; picked?: string; question?: string; options?: { n: number; label: string }[] }> {
  try {
    const [w, ...name] = (ref ?? '').split('/')
    const tabName = name.join('/')
    if (!w) throw new Error('usage: laki answer <ws|.>[/<tab>] [<n>] ["why, with a no"] (. only in a Laki tab)')
    if (n !== undefined && !/^\d+$/.test(n)) throw new Error(`${n}: the choice's number first, then why`)
    const v = await rpc<View>('state')
    const ws = wsNamed(v.workspaces, w)
    if (!ws) throw new Error(`no workspace ${w}`)
    const its = v.tabs.filter(t => t.workspace === ws.id && (!tabName || t.id === tabName || t.name === tabName))
    if (tabName && !its.length) throw new Error(`no tab ${tabName} in ${ws.name ?? ws.id}`)
    const waits = its.filter(t => t.status === 'waiting')
    if (!waits.length) throw new Error(`${tabName ? its[0].name : `no agent in ${ws.name ?? ws.id}`} ${tabName ? "isn't" : 'is'} asking anything now`)
    if (waits.length > 1) return { code: 2, error: `${waits.length} agents ask there: laki answer ${w}/<tab>`, text: waits.map(t => `${t.id}  ${t.ask ? asked(t).split('\n')[0] : t.name}`).join('\n') }
    const [t] = waits
    const no = windowOnly(t)
    if (no) throw new Error(`${t.name} ${no}: answer it in Laki's window`)
    const a = t.ask!
    const mark = askMark(a)
    const info = { tab: t.id, question: asked(t), options: a.options.map(o => ({ n: o.n, label: plain(optLabel(a, o)) })) }
    if (n === undefined) return keep(t.id, mark), { code: 0, ...info, text: `${info.question}\n${choices(t)}\nlaki answer ${ref} <n>${a.options.some(o => sayable(o.label)) ? ' ["why", with a no]' : ''}` }
    const was = shown()[t.id]
    const o = a.options.find(x => x.n === Number(n))
    if (was && was !== mark) throw new Error(`${t.name} asks something else now: laki answer ${ref} shows it`)
    if (!o) throw new Error(`${t.name} has no choice ${n}: laki answer ${ref} shows them`)
    const r = await rpc<{ picked: string }>('answer', { tab: t.id, n: o.n, label: o.label, seen: mark, ...(say && { say }), from: from as { ws?: string; tab?: string } })
    keep(t.id)
    return { code: 0, ...info, picked: r.picked, text: `${was ? '' : `${info.question}\n`}answered: ${plain(r.picked)}${say ? `: ${say}` : ''}` }
  } catch (e) {
    return { code: 2, error: (e as Error).message }
  }
}

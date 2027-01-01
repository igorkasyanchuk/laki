// A workspace's info panel (the ⓘ in the tab bar) and its PR in the status bar: CI, review, and the
// switches that send failing CI or new review comments to the agent. App.tsx maps a
// workspace to WsInfo.
import type { Gating } from '../../shared/types'
import { gateAt, GateTime } from './GateTime'
import { checkKeys, checksView } from './checksView'
import { type CSSProperties, type MouseEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import type { ConsultRecord } from '../../shared/types'
import { api } from './api'
import { type AgentDid, jobOf, runOf, tallyOf, type MadeBy, MERGE_METHODS, type MergeMethod, type PRLabel, type PRPerm, type PRStuck } from '../../shared/types'
import { Folded } from './MarkdownView'
import { ciBreak, ciShort, prName, prNo, shortPath } from './text'
import { hhmm } from '../../shared/tray'
import { type Tunnel } from './Tunnel'
import { SpendSection, type SpendView, type TrimApi } from './Spend'
import { Fold, Icon, IconButton, type IconName, type MenuItem, Switch, useMenu } from './ui'

export type Check = { name: string; state: 'pass' | 'fail' | 'pending' | 'skip' | 'cancelled'; url?: string; took?: number; optional?: true } // took: seconds (an older daemon: none); optional: the base doesn't require it
export type PRInfo = {
  number: number
  forge?: 'gitlab' // a GitLab MR: !n, no PR switches (GitHub's only)
  state: string // OPEN, MERGED, CLOSED
  url: string
  checks: '' | 'pass' | 'fail' | 'pending' | 'cancelled'
  failedOptional?: true // every failed check is one the base doesn't require: amber
  head?: string // its head commit (a review thread's Fixed in)
  queued?: { position?: number; state: string } // R231: in GitHub's own merge queue; queueOut: left it, why
  queueOut?: string
  stuck?: PRStuck // #3: it just sits (pr.ts stuckOf)
  asked?: string[] // the people asked to review who haven't yet (a team's left out): a stuck one's Nudge
  list?: Check[]
  title?: string
  author?: string
  mine?: boolean // you opened it
  draft?: boolean
  review?: string // APPROVED, CHANGES_REQUESTED, REVIEW_REQUIRED
  approved?: string[] // who approved it (each one's latest review); an older daemon: none
  changes?: string[] // who asked for changes
  again?: string[] // of those, whose changes are pushed
  conflict?: boolean // merge conflicts with its base branch
  held?: number // a fork's: its runs GitHub holds for a maintainer's approval (Approve and run)
  ready?: boolean // GitHub would merge it now; false: blocked, behind, unstable…
  base?: string
  additions?: number
  deletions?: number
  body?: string
  updated?: string
  labels?: PRLabel[] // an older daemon: none
  asOf?: number // GitHub didn't answer three scans in a row: what this says is as of then (dimmed)
  signedOut?: true // or gh isn't signed in
}
export type WsInfo = {
  prNone?: string // R141: why it has no PR to look for (not on GitHub)
  prNever?: true // U359
  url?: string // F5: its own address to $PORT (wsProxy.ts)
  id: string
  project?: string // its project (Hide tests is kept per project)
  name?: string
  branch: string
  base: string
  path: string
  storage?: string // $LAKI_STORAGE_FOLDER: made with its first tab
  reviewed?: { at: number } // R11: Since I reviewed's mark
  links?: { path: string; url: string; title: string; pin?: true }[] // its .url files there: what its agents published; pin: pinned, first
  port: number
  ports?: number[] // listening
  kind: string
  created?: number // ms
  pr?: PRInfo
  autoFix?: boolean
  autoReview?: boolean
  autoMerge?: boolean
  autoLand?: boolean // merge when green
  allow?: Record<PRPerm, boolean> // what its project lets the app do to the PR (prAllows)
  method?: MergeMethod // its project's last merge
  prLinked?: boolean // the PR a prompt named, not checked out: no auto switches
  stat?: { files: number } // its changes (the view's stat): none, Changes opens on the PR
  ciRerun?: string // F173: why this commit's failed checks were run again once, before the agent
  fixTries?: number // failing CI sent this many times in a row for the current PR
  fixSaved?: string[] // W28: each try's diff, kept in its Artifacts
  mergeTries?: number // and its merge conflicts
  prScan: number // minutes between PR checks (Settings › Pull requests)
  prQuiet: number // a quiet PR's (open, nothing running): no sooner than prScan
  prTries: number // failing CI or conflicts go to the agent this many times in a row
  checking?: boolean // its Merge's gates run: Checking… on the button
  gating?: Gating[] // F127: a step's gates each: since when, and their limit
  tunnels?: Tunnel[] // ports exposed to the world
  related?: string[] // other GitHub PRs and issues it's about (not its PR): its prompt's, a PR its own replaced
  from?: { id: string; name: string; tab?: { id: string; label: string } } // the workspace whose agent started it; tab: that agent's (creatorOf), while open
  started?: { id: string; name: string }[] // the ones its agents started
  client?: string // T1: the trusted client that started it (laki client)
  fromBot?: { id: string; name: string } // Bots: the bot that started it
  keptBy?: { id: string; name: string } // W54: the one you gave it to
  copied?: { behind: string[]; diverged: string[] } // copied.ts: copied files (.env…) the checkout changed since
  tabBy?: MadeBy // who made its open tab (types.ts madeBy), when that's not you
}
export type AutoKey = 'autoFix' | 'autoReview' | 'autoMerge' | 'autoLand'
export type FixWhat = 'ci' | 'review' | 'conflict' // what prFix sends
export type FixAsk = FixWhat | 'stronger' // A231: the failing CI again, one turn on a stronger model (tryStronger)
export type PRAct = 'approve' | 'close' | 'merge' | 'draft' | 'revert' | 'ci' | 'rerun' | 'again' // again: F101, the reviewers asked again; rerun: prRerun, a check's (onAct's check) or every failed one; prAct: gh as you, after a confirm (draft: Convert to draft / Ready for review, none; ci: a fork's held runs, Approve and run)
// the PR's labels: the repo's (prLabels), and one put on or taken off (prLabel)
export type LabelApi = { list: () => Promise<PRLabel[]>; set: (name: string, on: boolean) => void }
export const MERGE_WORDS: Record<MergeMethod, string> = { squash: 'Squash and merge', merge: 'Create a merge commit', rebase: 'Rebase and merge' }
const FIXES: AutoKey[] = ['autoFix', 'autoReview', 'autoMerge']
const LAB_FIXES: AutoKey[] = ['autoFix'] // a GitLab MR's: failing CI only (the daemon's gitlab.ts labCiLogs)

// CI in a few characters: ✓ 5/5, ✗ 2 failing, … 3 running; bare: without the mark (CiMark draws it)
export function ciText(pr: PRInfo, bare = false) {
  const n = (s?: Check['state']) => pr.list?.filter(c => (s ? c.state === s : c.state !== 'skip')).length ?? 0
  const some = (s: Check['state']) => (n(s) ? `${n(s)} ` : '')
  const mark = (g: string, s: string) => (bare ? s : s ? `${g} ${s}` : g)
  if (pr.checks === 'fail') return mark(pr.failedOptional ? '!' : '✗', `${some('fail')}${pr.failedOptional ? 'optional failed' : 'failing'}${n('pending') ? ` · ${n('pending')} running` : ''}`)
  if (pr.checks === 'pending') return mark('…', `${some('pending')}running`)
  if (pr.checks === 'cancelled') return mark('⊘', `${some('cancelled')}cancelled`)
  if (pr.checks === 'pass') return mark('✓', n() ? `${n('pass')}/${n()}` : '')
  return 'no checks'
}
// ciText with its mark drawn, as the checks list draws it (the status bar's, the board's, a row's card)
export function CiMark({ pr, tip = true }: { pr: PRInfo; tip?: boolean }) {
  if (!pr.checks) return <span className="ci-mark">{ciText(pr)}</span>
  return (
    <span className={`ci-mark${pr.failedOptional ? ' opt' : ''}`} data-tip={(tip && ciBreak(tallyOf(pr.list))) || undefined}>
      <Icon name={CK[pr.checks].icon} size={11} />
      {ciText(pr, true) || CK[pr.checks].word /* a bare ✓ (nothing counted): words, so the mark isn't all there is */}
    </span>
  )
}

// a PR author's GitHub picture (the CSP lets avatars.githubusercontent.com in), a bot's too (gh's app/dependabot is
// GitHub's dependabot[bot]); none for a failed one, nor any with Settings' GitHub pictures off (App sets avatarsOn)
let avatarsOn = true
export const showAvatars = (on: boolean) => void (avatarsOn = on)
export const Avatar = ({ login, size = 14 }: { login?: string; size?: number }) =>
  (m => (avatarsOn && m ? <img className="avatar" src={`https://avatars.githubusercontent.com/${m[2]}${m[1] || m[3] ? '%5Bbot%5D' : ''}?s=${size * 2}`} width={size} height={size} alt="" loading="lazy" onLoad={e => (e.currentTarget.hidden = false)} onError={e => unpictured(e.currentTarget)} /> : null))(login ? /^(app\/)?([\w-]+)(\[bot\])?$/.exec(login) : null)
// a picture that didn't load (offline, GitHub's hiccup): hidden, asked again a minute later, 5 times at most (it stayed
// hidden for good before, until its row was drawn anew)
function unpictured(img: HTMLImageElement) {
  img.hidden = true
  const n = Number(img.dataset.tries ?? 0)
  if (n < 5) setTimeout(() => img.isConnected && ((img.dataset.tries = String(n + 1)), (img.src = img.src)), 60_000)
}

export const prStale = (pr: { asOf?: number; signedOut?: true }) => (pr.asOf ? `as of ${hhmm(pr.asOf)}, ${pr.signedOut ? 'gh signed out' : "GitHub isn't answering"}` : '')
export const prState = (pr: PRInfo) => (pr.draft && pr.state === 'OPEN' ? 'draft' : pr.state.toLowerCase())
export const REVIEW: Record<string, string> = { APPROVED: 'approved', CHANGES_REQUESTED: 'changes requested', REVIEW_REQUIRED: 'review required' }

// who reviewed it, as a line: the status bar's tip, the hover card
export const reviewersText = (pr: PRInfo) =>
  [pr.approved?.length && `approved by ${pr.approved.join(', ')}`, pr.changes?.length && `changes requested by ${pr.changes.join(', ')}`].filter(Boolean).join(' · ')

// the PR section's: each kind of review, its people with their pictures
function Reviewers({ pr, onAgain }: { pr: PRInfo; onAgain: () => void }) {
  const rows: [string, string, string[] | undefined][] = [
    ['approved', 'Approved by', pr.approved],
    ['changes', 'Changes requested by', pr.changes],
  ]
  if (!rows.some(([, , who]) => who?.length)) return null
  return (
    <div className="pr-reviewers">
      {rows.map(
        ([k, word, who]) =>
          !!who?.length && (
            <div key={k} className={`pr-rv pr-rv-${k}`}>
              <Icon name={k === 'approved' ? 'check' : 'x'} />
              <span className="muted">{word}</span>
              {who.map(l => (
                <span key={l} className="pr-by">
                  <Avatar login={l} /> {l}
                </span>
              ))}
              {k === 'changes' && !!pr.again?.length && (
                <button className="small" onClick={onAgain} data-tip={`The changes ${pr.again.join(', ')} asked for are pushed: a review asked again on GitHub, as you`}>
                  Ask {pr.again.length === who.length ? '' : `${pr.again.join(', ')} `}again
                </button>
              )}
            </div>
          ),
      )}
    </div>
  )
}

export const ago = (t?: string | number) => {
  if (!t) return ''
  const s = (Date.now() - new Date(t).getTime()) / 1000
  if (!(s >= 0)) return ''
  return s < 90 ? 'just now' : s < 5400 ? `${Math.round(s / 60)}m ago` : s < 129600 ? `${Math.round(s / 3600)}h ago` : `${Math.round(s / 86400)}d ago`
}

// the auto switches, in the status bar and the panel; the panel's (under "Let the agent fix") are rows: names, and
// row's Send now after each
// (merge when green last, where the project allows it, unless keys say)
export function AutoToggles({ w, onToggle, names = ['fix CI', 'review', 'fix conflicts', 'merge when green'], row, keys = w.allow?.land ? [...FIXES, 'autoLand'] : FIXES }: { w: WsInfo; onToggle: (k: AutoKey, v: boolean) => void; names?: string[]; row?: (k: AutoKey) => ReactNode; keys?: AutoKey[] }) {
  if (w.prLinked)
    return (
      <span className="muted small" data-tip="Linked: the prompt named this PR, or you attached it. This workspace has its own branch, not the PR's, so the agent can't push to the PR and the auto-fix switches are off. To work on the PR itself: a new workspace from it (laki new --pr). Once this branch has a PR of its own, that one takes over.">
        linked PR
      </span>
    )
  const mins = (n: number) => (n === 1 ? 'minute' : `${n} minutes`)
  const when = `Checked every ${mins(w.prScan)} (with nothing running, every ${mins(w.prQuiet)}) and after each turn; the prompt and pace: Settings › Pull requests.`
  const tips: Record<AutoKey, string> = {
    autoFix: `Failing CI on a new commit goes to the agent, with the failed logs: it fixes and pushes. Up to ${w.prTries} tries in a row, then it's over to you. ${when}`,
    autoReview: `New review comments on the PR go to the agent: it addresses them and pushes. ${when}`,
    autoMerge: `Merge conflicts with the base branch go to the agent: it merges the base in and pushes. Up to ${w.prTries} tries in a row, then it's over to you. ${when}`,
    autoLand: `Laki merges the PR (${MERGE_WORDS[w.method ?? 'squash'].toLowerCase()}, the last way used here) and deletes its branch on GitHub once every check passes, it has no conflicts, isn't a draft, is approved if the repo asks for a review and the agent isn't working. ${when}`,
  }
  return (
    <>
      {keys.map(k => {
        const i = (['autoFix', 'autoReview', 'autoMerge', 'autoLand'] as const).indexOf(k)
        const s = (
          <Switch key={k} on={w[k]} tip={tips[k]} onChange={v => onToggle(k, v)}>
            {names[i]}
          </Switch>
        )
        return row ? (
          <div key={k} className="pr-fix">
            {s}
            {row(k)}
          </div>
        ) : (
          s
        )
      })}
    </>
  )
}

export const short = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n))
// a PR at a glance: a row's hover card and the status bar's (face: the author's picture, unless it's yours and Settings
// leaves yours out)
export function PrCard({ pr, linked, face = true, onOpen }: { pr: PRInfo; linked?: boolean; face?: boolean; onOpen: (url: string) => void }) {
  return (
    <div className="wp-pr">
      <a href={pr.url} onClick={e => (e.preventDefault(), onOpen(pr.url))}>
        {face && <Avatar login={pr.author} size={16} />}
        <span className={`wp-pr-state ${prState(pr)}`}>{prState(pr)}</span>
        <span className="wp-pr-title">
          {prNo(pr)} {pr.title}
        </span>
      </a>
      <div className="wp-pr-meta">
        {pr.asOf && <span className="warn-soft">{prStale(pr)}</span>}
        {pr.author && !pr.mine && <span>by {pr.author}</span>}
        {pr.list?.length || pr.checks ? <span className={`ci-${pr.checks}`}><CiMark pr={pr} /></span> : null}
        {pr.review && REVIEW[pr.review] && <span>{REVIEW[pr.review]}</span>}
        {pr.conflict && pr.state === 'OPEN' && <span className="ci-fail">conflicts</span>}
        {pr.additions || pr.deletions ? <span className="ws-stat"><span className="add">+{short(pr.additions ?? 0)}</span> <span className="del">−{short(pr.deletions ?? 0)}</span></span> : null}
        {linked && <span>linked</span>}
      </div>
      {reviewersText(pr) && <div className="wp-pr-meta">{reviewersText(pr)}</div>}
    </div>
  )
}

// the PR's switches in its ⋯ menu (App's prMenu): each one's words
export const AUTO_LABEL: Record<AutoKey, string> = { autoFix: 'Fix failing CI', autoReview: 'Address new review comments', autoMerge: 'Fix merge conflicts', autoLand: 'Merge when green' } // the PR menu's (App's prMenu)
export const AUTO_SAYS: Record<AutoKey, string> = { autoFix: 'Failing CI goes to the agent, with the logs', autoReview: 'New review comments go to the agent', autoMerge: 'Conflicts with the base: the agent merges it in', autoLand: 'Laki merges it once every check passes' }
// the status bar's PR: number, CI, then its ⋯ (refresh, merge, the switches: what Laki does on its own); resting on its
// number: PrCard above it. onMenu: the ⋯ and a right click
// conflicts: where merging its base in conflicts (the stat's, #C1): the chip says how many files and places, its click onConflicts (a list)
export const conflictWords = (c: { places: number }[], more = 0) => (n => `${n} file${n === 1 ? '' : 's'}, ${(p => `${p}${more ? '+' : ''} place${p === 1 && !more ? '' : 's'}`)(c.reduce((a, x) => a + x.places, 0))}`)(c.length + more) // more: files past the listed ones, their places not counted
// #3: a stuck PR in words: how long, and what to do
const hoursSince = (t: number) => Math.max(1, Math.round((Date.now() - t) / 3600_000))
// (no one to nudge, a team only, or a check with no link: its click opens the PR)
export const stuckTip = (st: PRStuck, asked?: string[]) => (st.kind === 'review' ? `A review was asked for ${hoursSince(st.since)} h ago with no answer: click to ${asked?.length ? 'nudge the reviewers' : 'open the PR'}` : `${st.check ?? 'A check'} has run for ${hoursSince(st.since)} h: click to open ${st.url ? 'it' : 'the PR'}`)
export function PRStatus({ w, face, onOpen, onToggle, onMenu, conflicts, conflictsMore, onConflicts, onStuck }: { w: WsInfo; face?: boolean; onOpen: (url: string) => void; onToggle: (k: AutoKey, v: boolean) => void; onMenu?: (e: MouseEvent<HTMLElement>) => void; conflicts?: { path: string; places: number }[]; conflictsMore?: number; onConflicts?: (e: MouseEvent<HTMLElement>) => void; onStuck?: (e: MouseEvent<HTMLElement>) => void }) {
  const pr = w.pr
  const [card, setCard] = useState<{ left: number; bottom: number } | null>(null)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const rest = (el?: HTMLElement) => {
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => (r => setCard(r ? { left: Math.max(8, Math.min(r.left, innerWidth - 328)), bottom: innerHeight - r.top + 6 } : null))(el?.getBoundingClientRect()), el ? (card ? 0 : 450) : 200)
  }
  if (!pr) return null
  const keys: AutoKey[] = pr.forge === 'gitlab' ? LAB_FIXES : w.allow?.land ? [...FIXES, 'autoLand'] : FIXES
  const n = pr.state === 'OPEN' && !w.prLinked ? keys.filter(k => w[k]).length : -1 // -1: no switches
  return (
    <span className={`pr-status${pr.asOf ? ' stale' : ''}`} onContextMenu={onMenu}>
      <button className={`pr pr-${pr.checks || 'none'} pr-${pr.state.toLowerCase()}`} draggable onDragStart={e => (e.dataTransfer.setData('text/uri-list', pr.url), e.dataTransfer.setData('text/plain', pr.url)) /* onto a prompt box: its URL, as # puts it in */} aria-label={`${prName(pr)}: ${pr.title ?? ''}`} onPointerEnter={e => e.pointerType === 'mouse' && rest(e.currentTarget)} onPointerLeave={() => rest()} onPointerDown={() => (clearTimeout(timer.current), setCard(null))} onClick={() => onOpen(pr.url)}>
        {prNo(pr)}
      </button>
      {card && (
        <div className="ws-peek pr-peek" style={{ left: card.left, bottom: card.bottom }} onPointerEnter={() => clearTimeout(timer.current)} onPointerLeave={() => rest()}>
          <PrCard pr={pr} linked={w.prLinked} face={face} onOpen={onOpen} />
          {onMenu && <div className="wp-line">⋯ or right click: refresh, merge, what Laki does on its own…</div>}
        </div>
      )}
      {pr.state === 'OPEN' && (
        <>
          <button className={`pr pr-${pr.checks || 'none'}`} data-tip={`${(b => (b ? `${b}. ` : ''))(ciBreak(tallyOf(pr.list)))}Checks on GitHub${pr.asOf ? ` · ${prStale(pr)}` : ''} · right click to refresh`} onClick={() => onOpen(`${pr.url}/checks`)}>
            <CiMark pr={pr} tip={false} /* the button's tip has the breakdown */ />
          </button>
          {pr.conflict && (
            <button className="pr pr-conflict" data-tip={conflicts?.length ? 'Where merging its base in conflicts: click for the files' : 'Merge conflicts with its base branch: merge or rebase it'} onClick={e => (conflicts?.length && onConflicts ? onConflicts(e) : onOpen(pr.url))}>
              <Icon name="conflict" size={11} /> {conflicts?.length ? conflictWords(conflicts, conflictsMore) : 'conflicts'}
            </button>
          )}
          {pr.stuck && ( // #3: it just sits: Nudge reviewers or Open the slow check
            <button className="pr pr-stuck" data-tip={stuckTip(pr.stuck, pr.asked)} onClick={e => (onStuck ? onStuck(e) : onOpen(pr.stuck!.url ?? pr.url))}>
              <Icon name="hourglass" size={11} /> {pr.stuck.kind === 'review' ? 'review waits' : 'slow check'}
            </button>
          )}
          {w.prLinked && <AutoToggles w={w} onToggle={onToggle} /> /* a linked PR: its words why none */}
        </>
      )}
      {onMenu && (
        <button type="button" className={`pr pr-more ${n > 0 ? 'on' : ''}`} aria-haspopup="menu" aria-label={`${prName(pr)}: more`} data-tip={`${prName(pr)}: refresh, merge${n < 0 ? '…' : `, what Laki does on its own (${n} of ${keys.length} on)`}`} onClick={onMenu}>
          <Icon name="more" size={12} />
        </button>
      )}
    </span>
  )
}

// a fact: its name, the value on one line (cut short, all of it in the tip), a copy button (and acts) on hover
// copied files the checkout changed since they were copied (copied.ts): behind ones with Update; a diverged one (the
// worktree's changed too) only with a yes, an .env's differing keys by name a click away
export type KeyDiff = { added: string[]; removed: string[]; changed: string[] }
export type CopiedApi = { update: (files?: string[]) => Promise<unknown>; keys: (file: string) => Promise<KeyDiff> }
const ENVISH = /(^|\/)\.env[\w.-]*$|\.env$/
function CopiedRow({ c, api }: { c: NonNullable<WsInfo['copied']>; api?: CopiedApi }) {
  const [keys, setKeys] = useState<Record<string, KeyDiff>>({})
  const [sure, setSure] = useState('')
  const [err, setErr] = useState('')
  const go = (p: Promise<unknown>) => (setErr(''), void p.then(() => setSure(''), (e: Error) => setErr(e.message)))
  const keysOf = (f: string) => go(api!.keys(f).then(k => setKeys(x => ({ ...x, [f]: k }))))
  const said = (k: KeyDiff) => [k.added.length && `only in the checkout: ${k.added.join(', ')}`, k.removed.length && `only here: ${k.removed.join(', ')}`, k.changed.length && `differ: ${k.changed.join(', ')}`].filter(Boolean).join(' · ') || 'the same keys'
  return (
    <>
      {c.behind.length > 0 && (
        <Row k="copied" tip="Copied in when the worktree was made; the project's checkout has changed them since" acts={api && <button type="button" className="link small" onClick={() => go(api.update())}>Update</button>}>
          <span className="warn">Behind the checkout: </span>
          <span className="mono">{c.behind.join(', ')}</span>
        </Row>
      )}
      {c.diverged.map((f, i) => (
        <Row key={f} k={i || c.behind.length ? '' : 'copied'} tip="Changed here and in the checkout since it was copied: Overwrite puts the checkout's over this one">
          <span className="mono">{f}</span> <span className="muted">changed here and in the checkout</span>
          {api && ENVISH.test(f) && !keys[f] && <button type="button" className="link small" onClick={() => keysOf(f)}> Keys</button>}
          {keys[f] && <span className="muted small"> · {said(keys[f])}</span>}
          {api && (sure === f ? (
            <span className="small"> · Overwrite this one? <button type="button" className="link" onClick={() => go(api.update([f]))}>Overwrite</button> <button type="button" className="link" onClick={() => setSure('')}>Keep</button></span>
          ) : (
            <button type="button" className="link small" onClick={() => setSure(f)}> Overwrite…</button>
          ))}
        </Row>
      ))}
      {err && <span className="field-err">{err}</span>}
    </>
  )
}

function Row({ k, children, tip, copy, acts }: { k: string; children: ReactNode; tip?: string; copy?: () => void; acts?: ReactNode }) {
  return (
    <div className="info-row">
      <span className="info-k">{k}</span>
      <span className="info-v" data-tip={tip}>
        {children}
      </span>
      {acts}
      {copy && <IconButton icon="copy" title="Copy" onClick={copy} />}
    </div>
  )
}

// a GitHub PR or issue link as a few words: PR #12 · repo
export const refLabel = (url: string) => {
  const m = /github\.com\/[\w.-]+\/([\w.-]+)\/(pull|issues)\/(\d+)/.exec(url)
  return m ? `${m[2] === 'pull' ? 'PR' : 'Issue'} #${m[3]} · ${m[1]}` : url
}

// checks, failing first, then running, passing, skipped
const CK: Record<Check['state'], { order: number; word: string; icon: IconName }> = {
  fail: { order: 0, word: 'failing', icon: 'x' },
  pending: { order: 1, word: 'running', icon: 'unread' },
  cancelled: { order: 2, word: 'cancelled', icon: 'stopCircle' },
  pass: { order: 3, word: 'passing', icon: 'check' },
  skip: { order: 4, word: 'skipped', icon: 'minus' },
}
const took = (s: number) => (s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${Math.floor(s / 3600)}h ${Math.floor(s / 60) % 60}m`)

const STATES = ['fail', 'pending', 'cancelled', 'pass', 'skip'] as const
const checksOpen = new Set<string>() // V108: the lines opened, `<the PR's URL> <pass or skip>`: while this window lives
// onLog: a failing GitHub Actions check's Log button (other CI has no job to read); onRerun: its Re-run (a GitHub Actions
// run's or a GitLab job's: an outside status has none)
const rerunOk = (url?: string) => !!runOf(url) || /\/-\/jobs\/\d+/.test(url ?? '')
function Checks({ pr, onOpen, onLog, onRerun }: { pr: PRInfo; onOpen: (url: string) => void; onLog?: (c: Check) => void; onRerun?: (c: Check) => void }) {
  const list = pr.list ?? []
  const count = (s: Check['state']) => list.filter(c => c.state === s).length
  const v = checksView(list)
  const lines = [['pass', v.passed, `${v.passed.length} passed`], ['skip', v.skipped, `${v.skipped.length} skipped`]] as const
  const folds = lines.some(([, l]) => l.length > 0)
  const [, again] = useState(0)
  const isOpen = (s: string) => checksOpen.has(`${pr.url} ${s}`)
  const flip = (s: string) => (k => (checksOpen.delete(k) || checksOpen.add(k), again(n => n + 1)))(`${pr.url} ${s}`)
  // every row in one list by its name: one that turns green goes under its line with the fold's motion (Fold), not at once
  const keys = checkKeys(list)
  const keyOf = (c: Check) => keys[list.indexOf(c)]
  return (
    <div className="pr-block">
      <h4>
        Checks
        <span className="pr-sum">
          {(['fail', 'pending', 'cancelled', ...(folds ? [] : (['pass', 'skip'] as const))] as const).map(s => count(s) > 0 && <span key={s} className={`ck-${s}`}>{`${count(s)} ${CK[s].word}`}</span>)}
        </span>
      </h4>
      {!list.length && <span className="muted small">No checks</span>}
      {folds && (
        <div className="pr-bar" role="img" aria-label={STATES.flatMap(s => (count(s) ? [`${count(s)} ${CK[s].word}`] : [])).join(', ')}>
          {STATES.map(s => count(s) > 0 && <i key={s} className={`ck-${s}`} style={{ flexGrow: count(s) }} />)}
        </div>
      )}
      {[...v.shown.map(c => [c, true] as const), ...lines.flatMap(([s, l, words]) => (l.length ? [[s, words] as const, ...l.map(c => [c, isOpen(s)] as const)] : []))].map(([c, shown]) => {
        if (typeof c === 'string')
          return (
            <button key={c} type="button" className={`pr-check pr-check-more ck-${c}`} aria-expanded={isOpen(c)} onClick={() => flip(c)}>
              <Icon name={CK[c].icon} />
              <span className="pr-check-name">{shown}</span>
              {c === 'pass' && v.slowest > 0 && <span className="muted">slowest {took(v.slowest)}</span>}
              <Icon name="chevron" size={12} />
            </button>
          )
        const row = (
          <a className={`pr-check ck-${c.state}${c.optional && c.state === 'fail' ? ' may' : ''}`} href={c.url} data-tip={c.url && 'Its details and log'} onClick={e => (e.preventDefault(), c.url && onOpen(c.url))}>
            <Icon name={CK[c.state].icon} />
            <span className="pr-check-name">{c.name}</span>
            {c.optional && <span className="muted" data-tip="The base branch doesn't require it">optional</span>}
            {!!c.took && <span className="muted">{took(c.took)}</span>}
          </a>
        )
        const log = onLog && jobOf(c.url)
        const rerun = onRerun && rerunOk(c.url)
        const line = c.state === 'fail' && (log || rerun) ? (
          <div className="pr-check-row">
            {row}
            {log && (
              <button className="pr-send" data-tip="Its failed steps' log, at the first error" onClick={() => onLog!(c)}>
                <Icon name="fileText" /> Log
              </button>
            )}
            {rerun && (
              <button className="pr-send" data-tip="Run its failed jobs again" onClick={() => onRerun!(c)}>
                <Icon name="refresh" /> Re-run
              </button>
            )}
          </div>
        ) : (
          row
        )
        return <Fold key={keyOf(c)} open={!!shown}>{on => on && line}</Fold>
      })}
    </div>
  )
}

const FIX: Partial<Record<AutoKey, FixWhat>> = { autoFix: 'ci', autoReview: 'review', autoMerge: 'conflict' }
const SEND: Record<FixWhat, [string, string]> = {
  ci: ['Send failing CI', 'the failing checks and their logs, to the agent'],
  review: ['Send review comments', 'the open ones, to the agent'],
  conflict: ['Send conflicts', 'the agent merges the base branch in and pushes'],
}

// the PR: title, state, actions, its description, checks, and what the agent fixes (info panel, side panel)
// threads: its open review threads (the side panel's), unknown in the info panel: Send review comments shows then
export function PRSection({ w, threads, onOpen, onToggle, onFix, onLog, onAct, onAttach, onDetach, onLabel }: { w: WsInfo; threads?: number; onOpen: (url: string) => void; onToggle: (k: AutoKey, v: boolean) => void; onFix: (what: FixAsk) => void; onLog?: (c: Check) => void; onAct: (act: PRAct, method?: MergeMethod, check?: string) => void; onAttach?: () => void; onDetach?: () => void; onLabel?: LabelApi }) {
  const pr = w.pr
  const open = pr?.state === 'OPEN'
  const can = (k: PRPerm) => w.allow?.[k] ?? k !== 'land'
  const [menu, openMenu] = useMenu()
  const method = w.method ?? 'squash'
  const merge = open && can('merge') && !pr?.draft
  const approve = open && can('approve') && !pr?.mine // GitHub takes no approval of your own
  // why Merge isn't green (it still merges, after the confirm: GitHub may refuse)
  const blocked = !pr
    ? ''
    : pr.conflict
      ? 'merge conflicts'
      : pr.checks === 'fail'
        ? ciShort(tallyOf(pr.list)) || 'checks failing'
        : pr.checks === 'pending'
          ? ciShort(tallyOf(pr.list)) || 'checks running'
          : pr.checks === 'cancelled'
            ? 'checks cancelled'
            : pr.review === 'CHANGES_REQUESTED'
              ? 'changes requested'
              : pr.ready === false
                ? 'GitHub would not merge it yet'
              : ''
  const more: MenuItem[] = !pr
    ? []
    : [
        { label: 'Open its checks', icon: 'link', run: () => onOpen(`${pr.url}/checks`) },
        { label: 'Open its files', icon: 'diff', run: () => onOpen(`${pr.url}/files`) },
        ...(open ? [{ label: pr.draft ? 'Ready for review' : 'Convert to draft', icon: pr.draft ? 'eye' : 'pencil', sub: pr.draft ? 'Out of draft: reviewers are asked' : 'Back to a draft: it went ready too early', run: () => onAct('draft') } as MenuItem] : []),
        ...(onDetach ? [{ label: 'Not this workspace’s PR', icon: 'link', sub: w.prLinked ? 'Only related: its own PR, once opened, shows here' : 'Only related, kept off: its branch’s PR until you attach it again', run: onDetach } as MenuItem] : []),
        ...(open && can('approve') && pr.checks === 'fail' && pr.list?.some(c => c.state === 'fail' && rerunOk(c.url)) ? [{ label: 'Re-run failed checks', icon: 'refresh', sub: 'Their failed jobs, each run once', run: () => onAct('rerun') } as MenuItem] : []),
        ...(open && can('close') ? [null, { label: 'Close pull request…', icon: 'x', danger: true, run: () => onAct('close') } as MenuItem] : []),
        ...(pr.state === 'MERGED' && can('revert') ? [null, { label: 'Revert…', icon: 'undo', sub: 'A new pull request that undoes this one', run: () => onAct('revert') } as MenuItem] : []),
      ]
  // Labels: the repo's, the PR's ticked; a click puts one on or takes it off (the menu opens once they're in)
  const labelMenu = async (e: MouseEvent<HTMLButtonElement>) => {
    const at = e.currentTarget.getBoundingClientRect()
    const all = await onLabel!.list().catch(() => null) // App's call says why
    if (!all || !pr) return
    const has = new Set(pr.labels?.map(l => l.name))
    const repo = pr.url.replace(/\/pull\/\d+.*$/, '/labels')
    openMenu(at, [
      ...(all.length > 8 ? [{ filter: 'Find a label' }] : []),
      ...all.map(l => ({ label: l.name, sub: l.description, icon: 'tag', hint: has.has(l.name) ? 'ON' : undefined, run: () => onLabel!.set(l.name, !has.has(l.name)) }) as MenuItem),
      { label: all.length ? 'Edit labels on GitHub' : 'No labels yet: make some on GitHub', icon: 'github', foot: true, run: () => onOpen(repo) },
    ])
  }
  // Send now: what there is to send, by hand (a linked PR, with no switches: each named)
  const send = (what: FixWhat, named = false) => {
    if (!pr || !(what === 'ci' ? pr.checks === 'fail' : what === 'review' ? (threads ?? 1) > 0 : pr.conflict)) return null
    const [label, tip] = SEND[what]
    return (
      <button key={what} className="pr-send" aria-label={label} data-tip={`${label}: ${tip}`} onClick={() => onFix(what)}>
        <Icon name="agent" /> {named ? label : 'Send now'}
      </button>
    )
  }
  return (
    <section className="pr-sec">
      <h3>
        <Icon name="pr" /> {pr?.forge === 'gitlab' ? 'Merge request' : 'Pull request'}
      </h3>
      {!pr ? (
        <>
          <p className="muted small">{w.prNever ? 'Never one here (⋯ › Pull request › Attach PRs again).' : w.prNone ? `${w.prNone}.` : w.kind === 'worktree' ? `None for ${w.branch} yet. Ship opens one.` : 'None.'}</p>
          {onAttach && (
            <button className="small" onClick={onAttach} data-tip="One opened another way, or on another branch: by its URL or number">
              <Icon name="link" /> Attach a PR…
            </button>
          )}
        </>
      ) : (
        <>
          <a className="pr-title" href={pr.url} onClick={e => (e.preventDefault(), onOpen(pr.url))}>
            {pr.title} <span className="pr-num">{prNo(pr)}</span>
          </a>
          <div className="pr-meta">
            <span className={`tag tag-${prState(pr)}`}>{prState(pr)}</span>
            {pr.review && <span className={`tag tag-${pr.review.toLowerCase()}`}>{REVIEW[pr.review] ?? pr.review.toLowerCase()}</span>}
            {pr.queued && open && <span className="tag">in GitHub's queue{pr.queued.position ? `, #${pr.queued.position}` : ''}</span>}
            {pr.queueOut && open && <span className="tag tag-conflict" data-tip={pr.queueOut}>left GitHub's queue</span>}
            {pr.conflict && open && <span className="tag tag-conflict">merge conflicts</span>}
            {pr.author && (
              <span className="pr-by">
                by <Avatar login={pr.author} /> {pr.mine ? 'you' : pr.author}
              </span>
            )}
            {!!(pr.additions || pr.deletions) && (
              <span className="mono">
                <span className="add">+{pr.additions ?? 0}</span> <span className="del">−{pr.deletions ?? 0}</span>
              </span>
            )}
            {pr.updated && <span>updated {ago(pr.updated)}</span>}
          </div>
          <Reviewers pr={pr} onAgain={() => onAct('again')} />
          {(!!pr.labels?.length || (onLabel && pr.forge !== 'gitlab')) && (
            <div className="pr-labels">
              {pr.labels?.map(l => (
                <span key={l.name} className="pr-label" style={l.color ? ({ '--lc': `#${l.color}` } as CSSProperties) : undefined}>
                  {l.name}
                </span>
              ))}
              {onLabel && pr.forge !== 'gitlab' && (
                <button className="pr-label-add" aria-label="Labels" data-tip="Put a label on it or take one off (gh pr edit)" onClick={labelMenu}>
                  <Icon name="tag" />
                  {!pr.labels?.length && 'Label'}
                </button>
              )}
            </div>
          )}
          {open && !!pr.held && (
            <div className="pr-held" role="status">
              <Icon name="clock" />
              <span>
                CI waits for approval: GitHub holds {pr.held === 1 ? 'its run' : `its ${pr.held} runs`} of this fork&apos;s code
              </span>
              {can('approve') && (
                <button className="small" onClick={() => onAct('ci')} data-tip="Approves the held runs of its head on GitHub as you, after a confirm: the fork's code runs in your CI">
                  Approve and run
                </button>
              )}
            </div>
          )}
          {/* GitHub's order: Merge first (green once it could go in), Approve beside it, the PR on GitHub at the end and
              closing, rare and lasting, in ⋯; each asks first (App's prAct) */}
          <div className="pr-acts">
            {merge && (
              <span className={`split ${blocked ? '' : 'green'}`}>
                <button className="merge" disabled={w.checking} onClick={() => onAct('merge', method)} data-tip={`${MERGE_WORDS[method]}, after a confirm${blocked ? ` · ${blocked}` : ''}`}>
                  {w.checking ? <span className="btn-spin" /> : <Icon name="pr" />} {w.checking && !gateAt('merge', w.gating) ? 'Checking…' : 'Merge'}
                </button>
                <button
                  className="merge caret"
                  aria-label="Another way to merge"
                  data-tip="Another way to merge"
                  onClick={e => openMenu(e, MERGE_METHODS.map(m => ({ label: `${MERGE_WORDS[m]}…`, icon: m === method ? 'check' : undefined, run: () => onAct('merge', m) })))}
                >
                  <Icon name="chevron" />
                </button>
              </span>
            )}
            {approve && (
              <button className="approve" onClick={() => onAct('approve')} data-tip="An approving review, as you (gh pr review --approve), after a confirm">
                <Icon name="check" /> Approve
              </button>
            )}
            {w.checking && gateAt('merge', w.gating) && <span className="small muted"><GateTime ws={w.id} step="merge" gating={w.gating} /></span>}
            {(merge || approve) && <span className="spacer" />}
            <button className={merge || approve ? 'square' : ''} aria-label="Open on GitHub" data-tip={`Open on GitHub · ${pr.url}`} onClick={() => onOpen(pr.url)}>
              <Icon name="github" />
              {!(merge || approve) && 'Open on GitHub'}
            </button>
            <button className="square" aria-label="More" data-tip="More" onClick={e => openMenu(e, more, 'right')}>
              <Icon name="more" />
            </button>
          </div>
          {pr.body?.trim() && <Folded key={pr.url} text={pr.body.trim()} lines={6} html />}
          {open && <Checks pr={pr} onOpen={onOpen} onLog={onLog} onRerun={can('approve') ? c => onAct('rerun', undefined, c.name) : undefined} />}
          {open && (
            <div className="pr-block">
              <h4>Let the agent fix</h4>
              <AutoToggles w={w} onToggle={onToggle} names={['failing CI', 'review comments', 'conflicts']} row={k => send(FIX[k]!)} keys={pr.forge === 'gitlab' ? LAB_FIXES : FIXES} />
              {w.prLinked && <div className="pr-sends">{(pr.forge === 'gitlab' ? (['ci'] as const) : (['ci', 'review', 'conflict'] as const)).map(what => send(what, true))}</div>}
              {w.ciRerun && <span className="muted small">CI re-run: {w.ciRerun}</span>}
              {w.autoFix && (w.fixTries ?? 0) > w.prTries && <span className="warn small">Gave up after {w.prTries} fixes; turn failing CI off and on to try again.{w.fixSaved?.length ? ` Each try's diff is in its Artifacts: ${w.fixSaved.join(', ')}` : ''}{pr.checks === 'fail' && <> <button type="button" className="link" data-tip="One turn on the next model up (or more effort) with the failing checks; none: another agent, the text a draft" onClick={() => onFix('stronger')}>Try a stronger model</button></>}</span>}
              {w.autoMerge && (w.mergeTries ?? 0) > w.prTries && <span className="warn small">Gave up on the conflicts after {w.prTries} tries; turn conflicts off and on to try again.</span>}
            </div>
          )}
          {open && can('land') && !w.prLinked && pr.forge !== 'gitlab' && (
            <div className="pr-block">
              <h4>When it's green</h4>
              <AutoToggles w={w} onToggle={onToggle} names={['', '', '', MERGE_WORDS[method]]} keys={['autoLand']} />
            </div>
          )}
          {menu}
        </>
      )}
    </section>
  )
}

// the right panel's Info tab (⌘I): the workspace's facts and its PR
export function InfoTab(p: {
  w: WsInfo
  onOpen: (url: string) => void
  onToggle: (k: AutoKey, v: boolean) => void
  onFix: (what: FixAsk) => void
  onLog?: (c: Check) => void // a failing check's log
  onAct: (act: PRAct, method?: MergeMethod, check?: string) => void
  onRename: () => void
  onAttach?: () => void // a git workspace on a branch, with no PR: Attach a PR…
  onCopy: (text: string) => void
  onStorage?: () => void // its storage folder in Finder (the app's only)
  onPin?: (url: string, pin: boolean) => void // a link pinned first in its Links, or unpinned (linkPin)
  onWs?: (id: string) => void // another workspace (from, started)
  onTab?: (ws: string, tab: string) => void // the tab that started it (from's)
  onPrimary?: (url: string) => void // a related PR as its PR
  onUnrelate?: (url: string) => void // off the related list
  onDetach?: () => void // its PR, only linked, to related
  onLabel?: LabelApi // its PR's labels
  sees?: ('claude' | 'codex' | 'pi')[] // F6: its agents' What it sees (their rules and MCP servers)
  onSees?: (agent: 'claude' | 'codex' | 'pi') => void
  agentLog?: () => Promise<AgentDid[]> // What its agents did (agentLog), newest first
  spend?: () => Promise<SpendView> // Where it went (wsSpend): its tokens by source
  trim?: TrimApi // its Claude tabs' heavy tool outputs, cut from a fork (contextExcise)
  tabName?: (id: string) => string
  copied?: CopiedApi // copied files the checkout changed: Update, an .env's keys (none: an older daemon)
  helpers?: HelpersApi // A18: its agents and the helper tabs each opened
  consults?: () => Promise<ConsultRecord[]> // A17: laki consult's answers here, newest first
  shared?: () => Promise<SharedBoard> // A66: its agents' shared facts (laki_shared)
  mail?: () => Promise<{ messages: TeamMsg[] }> // A78: its agents' mail (mailList)
  consultStop?: (id: string) => void // X38: one at work, stopped
  consultGo?: (c: ConsultRecord) => void // X38: Continue in new tab: an agent tab here with its question and answer as a draft
}) {
  const { w } = p
  return (
      <div className="sp-body info-body">
        <div className="info-name">
          <b>{w.name || w.id}</b>
          <IconButton icon="pencil" title="Rename" onClick={p.onRename} />
        </div>
        <section className="info-facts">
          {w.name && (
            <Row k="id" copy={() => p.onCopy(w.id)}>
              <span className="mono">{w.id}</span>
            </Row>
          )}
          {w.kind === 'worktree' ? (
            <Row k="branch" tip={`${w.branch}, from ${w.base}`} copy={() => p.onCopy(w.branch!)}>
              <span className="mono">{w.branch}</span> <span className="muted">← {w.base}</span>
            </Row>
          ) : (
            <Row k="where">{w.branch ? <>the repo itself, on <span className="mono">{w.branch}</span></> : 'the folder itself'}</Row>
          )}
          <Row k="path" tip={w.path} copy={() => p.onCopy(w.path)}>
            <span className="mono">{shortPath(w.path)}</span>
          </Row>
          {w.copied && <CopiedRow c={w.copied} api={p.copied} />}
          {!!p.sees?.length && p.onSees && (
            <Row k="sees" tip="The rule files and MCP servers each of its agents loads here">
              {p.sees.map((a, i) => (
                <span key={a}>
                  {i ? ' · ' : ''}
                  <a href="#" onClick={e => (e.preventDefault(), p.onSees!(a))}>
                    What {a} sees
                  </a>
                </span>
              ))}
            </Row>
          )}
          {w.storage && (
            <Row k="storage" tip={`${w.storage}: what its agents keep for you ($LAKI_STORAGE_FOLDER)`} copy={() => p.onCopy(w.storage!)}>
              {p.onStorage ? (
                <a href="#" className="mono" onClick={e => (e.preventDefault(), p.onStorage!())}>
                  {w.storage.split('/').pop()}
                </a>
              ) : (
                <span className="mono">{shortPath(w.storage)}</span>
              )}
            </Row>
          )}
          {w.links?.map((l, i) => ( // what its agents published (the storage folder's .url files), newest first
            <Row key={l.path} k={i ? '' : 'links'} tip={l.url} copy={() => p.onCopy(l.url)} acts={p.onPin && <IconButton icon="pin" className={l.pin ? 'on' : undefined} title={l.pin ? 'Unpin' : 'Pin: first under links'} aria-pressed={!!l.pin} onClick={() => p.onPin!(l.url, !l.pin)} />}>
              <a href={l.url} onClick={e => (e.preventDefault(), p.onOpen(l.url))}>
                {l.title}
              </a>
            </Row>
          ))}
          <Row k="$PORT" tip={`http://localhost:${w.port}`} copy={() => p.onCopy(String(w.port))}>
            <a href="#" className="mono" onClick={e => (e.preventDefault(), p.onOpen(`http://localhost:${w.port}`))}>
              localhost:{w.port}
            </a>
          </Row>
          {w.tunnels?.map(t => (
            <Row key={t.port} k={t.mails?.length ? 'shared' : 'public'} tip={`:${t.port} · ${t.mails?.length ? `only ${t.mails.join(', ')}` : 'anyone with the link'}`} copy={t.url ? () => p.onCopy(t.url!) : undefined}>
              {t.url ? (
                <a href={t.url} onClick={e => (e.preventDefault(), p.onOpen(t.url!))}>
                  {t.url.replace(/^https:\/\//, '')}
                </a>
              ) : (
                <span className="muted">:{t.port} · starting…</span>
              )}
            </Row>
          ))}
          {w.created ? <Row k="created" tip={new Date(w.created).toLocaleString()}>{ago(w.created)}</Row> : null}
          {w.tabBy && (
            <Row k="tab by" tip={`${w.tabBy.bot ? 'A bot' : 'An agent'} opened the tab you're in`}>
              <a href="#" onClick={e => (e.preventDefault(), w.tabBy!.bot ? p.onOpen(`laki://bots/${encodeURIComponent(w.tabBy!.bot)}`) : p.onTab?.(w.tabBy!.ws!, w.tabBy!.tab!))}>
                {w.tabBy.name}
              </a>
            </Row>
          )}
          {!w.from && w.fromBot && (
            <Row k="created by" tip="A bot started this one (Bots): a click opens its chat">
              <a href="#" onClick={e => (e.preventDefault(), p.onOpen(`laki://bots/${encodeURIComponent(w.fromBot!.id)}`))}>
                {w.fromBot.name}
              </a>
            </Row>
          )}
          {w.keptBy && (
            <Row k="followed by" tip="You gave it to this bot: it hears its turns, Done check and PR. Take back: its menu">
              <a href="#" onClick={e => (e.preventDefault(), p.onOpen(`laki://bots/${encodeURIComponent(w.keptBy!.id)}`))}>
                {w.keptBy.name}
              </a>
            </Row>
          )}
          {!w.from && !w.fromBot && w.client && <Row k="created by" tip="A trusted client (an app outside Laki: laki client) started this one">{w.client}</Row>}
          {w.from && (
            <Row k="created by" tip={`Its agent started this one: ${w.from.tab ? `${w.from.tab.label} in ` : ''}${w.from.name}`}>
              <a href="#" onClick={e => (e.preventDefault(), w.from!.tab && p.onTab ? p.onTab(w.from!.id, w.from!.tab.id) : p.onWs?.(w.from!.id))}>
                {w.from.tab ? `${w.from.tab.label} · ${w.from.name}` : w.from.name}
              </a>
            </Row>
          )}
          {w.started?.map((s, i) => (
            <Row key={s.id} k={i ? '' : 'started'} tip={`Its agent started ${s.name}`}>
              <a href="#" onClick={e => (e.preventDefault(), p.onWs?.(s.id))}>
                {s.name}
              </a>
            </Row>
          ))}
          {w.related?.filter(u => u.toLowerCase() !== w.pr?.url.toLowerCase()).map((u, i) => ( // other PRs and issues it's about; its PR is the section below
            <Row
              key={u}
              k={i ? '' : 'related'}
              tip={u}
              copy={() => p.onCopy(u)}
              acts={
                <>
                  {p.onPrimary && u.includes('/pull/') && <IconButton icon="pr" title="Make it this workspace's PR" onClick={() => p.onPrimary!(u)} />}
                  {p.onUnrelate && <IconButton icon="x" title="Not related" onClick={() => p.onUnrelate!(u)} />}
                </>
              }
            >
              <a href={u} onClick={e => (e.preventDefault(), p.onOpen(u))}>
                {refLabel(u)}
              </a>
            </Row>
          ))}
        </section>

        <PRSection w={w} onOpen={p.onOpen} onToggle={p.onToggle} onFix={p.onFix} onLog={p.onLog} onAct={p.onAct} onAttach={p.onAttach} onDetach={p.onDetach} onLabel={p.onLabel} />
        {p.spend && <SpendSection key={`spend:${w.id}`} at={`ws:${w.id}`} load={p.spend} trim={p.trim} />}
        {p.agentLog && <AgentLog key={w.id} load={p.agentLog} tabName={p.tabName} />}
        {p.helpers && <Helpers h={p.helpers} />}
        {p.shared && <SharedFacts key={`shared:${w.id}`} ws={w.id} load={p.shared} />}
        {p.mail && <TeamMail key={`mail:${w.id}`} ws={w.id} load={p.mail} />}
        {p.consults && <Consults key={`consults:${w.id}`} ws={w.id} load={p.consults} tabName={p.tabName} onCopy={p.onCopy} onStop={p.consultStop} onGo={p.consultGo} />}
      </div>
  )
}

// A66: Shared facts (n): the board its agents keep with laki_shared, each key with who set it and when; an edit by
// any of them loads it again. Hidden while empty
export type SharedBoard = { version: number; keys: { key: string; value: string; by: string; at: number }[] }
function SharedFacts({ ws, load }: { ws: string; load: () => Promise<SharedBoard> }) {
  const [b, setB] = useState<SharedBoard>()
  const loadRef = useRef(load)
  loadRef.current = load
  useEffect(() => {
    const get = () => void loadRef.current().then(setB, (e: Error) => console.warn(`shared facts: ${e.message}`))
    get()
    return api.on(m => void (m.ev === 'shared' && m.ws === ws && get()))
  }, [ws])
  if (!b?.keys.length) return null
  return (
    <section className="info-agentlog" aria-label="Shared facts">
      <h4 className="small muted" title="What its agents share with laki_shared: each key, who set it and when">Shared facts ({b.keys.length})</h4>
      {b.keys.map(k => (
        <div key={k.key} className="agentlog-row small" title={k.value.slice(0, 2000)}>
          <span className="mono">{k.key}</span>
          <span className="agentlog-what">{k.value.length > 200 ? `${k.value.slice(0, 200)}…` : k.value}</span>
          <span className="muted">{k.by} · {ago(k.at)}</span>
        </div>
      ))}
    </section>
  )
}

// A78: Team mail (n), folded: what its agents sent each other (laki send between tabs, laki_inbox's), newest first, who
// to whom and when; open: the words. A new one loads it again. Hidden while none
export type TeamMsg = { id: string; to: string; toName: string; from?: string; fromName?: string; re?: string; text: string; at: number; gone?: true }
function TeamMail({ ws, load }: { ws: string; load: () => Promise<{ messages: TeamMsg[] }> }) {
  const [list, setList] = useState<TeamMsg[]>([])
  const loadRef = useRef(load)
  loadRef.current = load
  useEffect(() => {
    const get = () => void loadRef.current().then(r => setList(r.messages), (e: Error) => console.warn(`team mail: ${e.message}`))
    get()
    return api.on(m => void (m.ev === 'mail' && m.ws === ws && get()))
  }, [ws])
  if (!list.length) return null
  return (
    <details className="info-agentlog" aria-label="Team mail">
      <summary className="small muted" title="What its agents sent each other: who to whom, and when">Team mail ({list.length})</summary>
      {list.map(m => (
        <details key={m.id} className="info-mail" title={m.gone ? 'Taken out of the queue before it was sent' : undefined}>
          <summary className="agentlog-row small">
            <span>{m.fromName ?? 'an agent'} → {m.toName}</span>
            <span className="agentlog-what">{m.text.length > 120 ? `${m.text.slice(0, 120)}…` : m.text}</span>
            <span className="muted">{m.gone ? 'Cancelled' : ago(m.at)}</span>
          </summary>
          <pre className="info-mail-text">{m.text}</pre>
        </details>
      ))}
    </details>
  )
}

// A17: Consultations (n): each laki consult here, folded: the agent, its model, how long, what it cost, who asked; open:
// its question and answer, Copy. A consult event for this workspace loads them again
// X38: one at work first, live (consult.progress): how long, files read, its last step, Stop; a done one's Continue in new tab
function Consults({ ws, load, tabName, onCopy, onStop, onGo }: { ws: string; load: () => Promise<ConsultRecord[]>; tabName?: (id: string) => string; onCopy: (text: string) => void; onStop?: (id: string) => void; onGo?: (c: ConsultRecord) => void }) {
  const [list, setList] = useState<ConsultRecord[]>([])
  const loadRef = useRef(load)
  loadRef.current = load
  const listRef = useRef(list)
  listRef.current = list
  useEffect(() => {
    const get = () => void loadRef.current().then(setList, (e: Error) => console.warn(`consults: ${e.message}`))
    get()
    return api.on(m => {
      if (m.ev === 'consult' && m.ws === ws) get()
      if (m.ev === 'consult.progress' && m.ws === ws) {
        if (!listRef.current.some(c => c.id === m.id)) return get() // a new one: the list again
        setList(l => l.map(c => (c.id === m.id ? { ...c, ms: Number(m.ms) || c.ms, files: Number(m.files) || 0, step: [m.step, m.file].filter(Boolean).join(' ') } : c)))
      }
    })
  }, [ws])
  if (!list.length) return null
  return (
    <details className="info-consults">
      <summary>Consultations ({list.length})</summary>
      {list.map(c => (
        <details key={c.id} className="info-consult">
          <summary>
            <b>{c.live ? 'Consulting' : 'Consulted'} {c.preset}</b>{' '}
            <span className="muted small">{c.live ? [`${Math.round(c.ms / 1000)} s`, c.files ? `${c.files} file${c.files === 1 ? '' : 's'} read` : '', c.step && c.step !== 'starting' && c.step].filter(Boolean).join(' · ') : [c.model, c.web && 'no web search', `${Math.round(c.ms / 100) / 10} s`, c.cost !== undefined && `$${c.cost.toFixed(3)}`, c.parentTab && `by ${tabName?.(c.parentTab) ?? c.parentTab}`, !c.ok && (c.error === 'stopped' ? 'stopped' : 'failed')].filter(Boolean).join(' · ')}</span>
            {!!c.schema?.failed && <span className="tag tag-warn" data-tip={`Its answer isn't the JSON it was asked for, after ${c.schema.tries} tries`}>schema failed</span>}
            {c.live && onStop && <button type="button" className="link small" onClick={e => (e.preventDefault(), onStop(c.id))}>Stop</button>}
          </summary>
          <p className="muted small">{c.prompt}</p>
          {c.ok ? <pre className="info-consult-answer">{c.answer}</pre> : !c.live && <p className="small">{c.error}</p>}
          {c.ok && (
            <span className="row">
              <button type="button" className="btn ghost" onClick={() => onCopy(c.answer)}>
                Copy
              </button>
              {onGo && (
                <button type="button" className="btn ghost" data-tip="An agent tab here, its question and answer in its box as a draft: nothing is sent" onClick={() => onGo(c)}>
                  Continue in new tab
                </button>
              )}
            </span>
          )}
        </details>
      ))}
    </details>
  )
}

// A18: Agents & helpers: each agent tab and the helpers it opened (parentTab) under it, asleep or what it's doing; Sleep
// idle helpers (none you typed in: they're yours) and Close finished ones (exited)
export type HelperRow = { id: string; name: string; parentTab?: string; status: string; asleep?: boolean; userTouched?: boolean }
export type HelpersApi = { tabs: HelperRow[]; open: (id: string) => void; sleep: (ids: string[]) => void; close: (ids: string[]) => void }
function Helpers({ h }: { h: HelpersApi }) {
  const kids = h.tabs.filter(t => t.parentTab && h.tabs.some(x => x.id === t.parentTab))
  if (!kids.length) return null
  const leads = h.tabs.filter(t => !kids.includes(t) && kids.some(k => k.parentTab === t.id))
  const idle = kids.filter(t => t.status === 'idle' && !t.asleep && !t.userTouched).map(t => t.id)
  const ended = kids.filter(t => t.status === 'exited' && !t.userTouched).map(t => t.id)
  const row = (t: HelperRow, sub?: boolean) => (
    <button key={t.id} type="button" className={`info-helper${sub ? ' sub' : ''}`} onClick={() => h.open(t.id)}>
      <span className="info-helper-name">{t.name}</span>
      <span className="muted small">{t.asleep ? 'asleep' : t.status}</span>
    </button>
  )
  return (
    <section className="info-helpers" aria-label="Agents and helpers">
      <h3>Agents &amp; helpers</h3>
      {leads.map(l => [row(l), ...kids.filter(k => k.parentTab === l.id).map(k => row(k, true))])}
      <div className="info-helpers-acts">
        <button className="btn" disabled={!idle.length} onClick={() => h.sleep(idle)}>Sleep idle helpers{idle.length ? ` (${idle.length})` : ''}</button>
        <button className="btn ghost" disabled={!ended.length} onClick={() => h.close(ended)}>Close finished helpers{ended.length ? ` (${ended.length})` : ''}</button>
      </div>
    </section>
  )
}

// What its agents did through Laki (agentLog.ts), newest first: the first 20, then all of them; a refused one marked
function AgentLog({ load, tabName }: { load: () => Promise<AgentDid[]>; tabName?: (id: string) => string }) {
  const [l, setL] = useState<AgentDid[] | null>(null)
  const [all, setAll] = useState(false)
  useEffect(() => {
    // read again every 5 s while it shows: what its agents do meanwhile (a list in the daemon's memory)
    const go = () => void load().then(setL, () => setL(x => x ?? []))
    go()
    const t = setInterval(() => document.visibilityState === 'visible' && go(), 5000)
    return () => clearInterval(t)
  }, [])
  if (!l?.length) return null
  return (
    <section className="info-agentlog">
      <h4 className="small muted">What its agents did</h4>
      {(all ? l : l.slice(0, 20)).map((e, i) => (
        <div key={i} className={`agentlog-row small${e.refused ? ' refused' : ''}`} title={`${new Date(e.at).toLocaleString()}${e.refused ? ` · refused: ${e.refused}` : ''}`}>
          <span className="muted">{ago(e.at)}</span>
          <span className="mono">{e.method}</span>
          <span className="agentlog-what">{[tabName?.(e.tab) ?? e.tab, e.what].filter(Boolean).join(' · ')}</span>
          {e.refused && <span className="warn">refused</span>}
        </div>
      ))}
      {!all && l.length > 20 && (
        <button type="button" className="link small" onClick={() => setAll(true)}>
          Show all {l.length}
        </button>
      )}
    </section>
  )
}

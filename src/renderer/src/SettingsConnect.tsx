// Settings' connect sections: phone pushes, Telegram, tunnels, remote access and the simulators. Settings.tsx re-exports it.
import type { Call, ParamsOf } from '../../shared/api'
import { ANSWER_WHY, answerOk, type InHook, type KeyLeft, type NamedTunnel, PUSH_TO, type PushFail, type SimCheck, type SimDev, type SlackView, type TelegramView, type TgLevel, type Webhook, webhookUrl } from '../../shared/types'
import { pinPrint } from '../../shared/pins'
import { secretLabel } from '../../shared/env'
import { hookCurl } from '../../shared/clientRecipes'
import { bridge, openExternal } from './api'
import { Fragment, useEffect, useRef, useState } from 'react'
import { Group, Says } from './SettingsKit'
import { ask, Ghosts, Icon, IconButton, Switch } from './ui'
import { headlessToggle } from '../../shared/confirm'
import { QR } from './Tunnel'
import { ago } from './Info'
import { hc, clock } from './text'
export { ServersSection } from './SettingsServers' // X10: Settings › Remote access › Servers

// the webhook's formats (Settings › Phone pushes): id, name, an example URL
const FORMATS: [NonNullable<Webhook['format']>, string, string][] = [
  ['ntfy', 'ntfy', 'https://ntfy.sh/a-topic-only-you-know'],
  ['slack', 'Slack', 'https://hooks.slack.com/services/…'],
  ['json', 'Generic JSON', 'https://example.com/hook'],
  ['webpush', 'This phone (Web Push)', ''],
]

const DETAILS: [Webhook['detail'], string][] = [[undefined, 'Everything'], ['titles', 'Only which workspace'], ['none', 'Nothing but “An agent needs you”']]
// what each says (Settings › Phone pushes and Telegram's)
const DETAIL_SAYS = (d: Webhook['detail']) =>
  d === 'none'
    ? 'Only “An agent needs you” or “An agent is done”: no repo, branch, path, command, answer or even workspace name. For a public ntfy server, a shared Slack or a lock screen others see; open Laki to see which.'
    : d === 'titles'
      ? 'Only which agent, in which workspace, waits or is done. Nothing it shows: no question, no choices, no buttons.'
      : "The agent's name and workspace, the question it asks or its last question, and its numbered choices, as they are on its screen: a command or a file path may be among them."
type AtMac = { pushAtMac?: 'hold' | 'push'; pushAfter?: number; pushIdle?: number }
// M38: the ways that fail, why and since when: all of them on Phone pushes, Telegram's and Slack's on their own too
const PushFails = ({ l, to }: { l?: PushFail[]; to?: PushFail['to'] }) =>
  l?.filter(f => !to || f.to === to).map(f => (
    <p key={f.to} className="error small" role="status">
      {PUSH_TO[f.to]} don't get to your phone: {f.why} ({f.n} in a row{f.ok ? `, the last that did ${new Date(f.ok).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : ''}).
    </p>
  ))
export function WebhookSection({ w, onChange: put, test, mac, onMac, fails }: { w: Webhook; onChange: (w: Webhook) => void; test?: (w: Webhook) => Promise<unknown>; mac?: AtMac; onMac?: (o: AtMac) => void; fails?: PushFail[] }) {
  // a URL or format answers can't use (a public ntfy.sh topic) turns them off: the daemon refuses them on
  const onChange = (n: Webhook) => put(n.answer && !answerOk(n) ? { ...n, answer: false } : n)
  const tapOk = answerOk(w)
  const [said, setSaid] = useState('') // the last Send test's outcome
  const format = w.format ?? 'ntfy'
  let bad = '' // the daemon's own check, as you type
  try {
    if (w.url?.trim()) webhookUrl(w.url)
  } catch (e) {
    bad = (e as Error).message
  }
  return (
    <>
      <h2>Phone pushes</h2>
      <p className="muted small">
        Pushes to your phone when an agent waits for you or finishes, posted to this URL and nowhere else. ntfy: a topic's URL, which the ntfy app
        subscribes to; Slack: an incoming webhook; generic JSON gets{' '}
        <code>{'{event, workspace, tab, agent, message, ts}'}</code>. Muted workspaces and tabs don't push. Telegram has its own section (Settings › Telegram).
      </p>
      <PushFails l={fails} />
      <Group title="Where to">
      <div className="grid2">
        <label>
          Format
          <select value={format} onChange={e => onChange({ ...w, format: e.target.value as Webhook['format'] })}>
            {FORMATS.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {format === 'webpush' ? (
        <p className="muted small">
          To the phones paired with remote access (Settings › Remote access, at Tailscale's or My domain's address) that added Laki to their Home Screen and turned
          its notifications on: encrypted on this Mac for each phone, through its browser's own push service, no URL and no other service. A notification's
          buttons answer, as ntfy's do (the first and last choice; Safari on an iPhone shows none: a tap opens Laki).
        </p>
      ) : (
        <label>
          URL
          <input className="mono" value={w.url ?? ''} placeholder={FORMATS.find(f => f[0] === format)?.[2]} spellCheck={false} onChange={e => onChange({ ...w, url: e.target.value })} />
        </label>
      )}
      {bad && <p className="muted small">{bad}</p>}
      </Group>
      <Group title="When">
      <div className="setting-box">
        <Switch className="switch-row" on={w.waiting !== false} onChange={v => onChange({ ...w, waiting: v })}>
          <Says title="Waiting for you" hint="A permission prompt or a question, with what it asks; once per wait" />
        </Switch>
        <Switch className="switch-row" on={w.done === true} onChange={v => onChange({ ...w, done: v })}>
          <Says title="Finished" hint="The end of a turn, with its last question if it asks one" />
        </Switch>
      </div>
      </Group>
      {mac && onMac && (
        <Group title="When I'm at the Mac" hint="At the Mac: unlocked, and you typed or moved the mouse lately. Telegram's pushes follow it too; Send test always goes">
          <div className="seg" role="radiogroup" aria-label="When I'm at the Mac">
            {(['hold', 'push'] as const).map(v => (
              <button key={v} type="button" role="radio" aria-checked={(mac.pushAtMac ?? 'hold') === v} className={(mac.pushAtMac ?? 'hold') === v ? 'on' : ''} onClick={() => onMac({ pushAtMac: v })}>
                {v === 'hold' ? 'Hold pushes' : 'Push anyway'}
              </button>
            ))}
          </div>
          {(mac.pushAtMac ?? 'hold') === 'hold' && (
            <div className="grid2">
              <label>
                Push an unanswered ask after
                {/* a value set elsewhere (laki settings) is among them, as it is */}
                <select value={mac.pushAfter ?? 90} onChange={e => onMac({ pushAfter: Number(e.target.value) })}>
                  {[...new Set([30, 60, 90, 180, 300, mac.pushAfter ?? 90])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{n < 120 || n % 60 ? `${n} s` : `${n / 60} min`}</option>)}
                </select>
              </label>
              <label>
                At the Mac: input in the last
                <select value={mac.pushIdle ?? 120} onChange={e => onMac({ pushIdle: Number(e.target.value) })}>
                  {[...new Set([60, 120, 300, 600, mac.pushIdle ?? 120])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{n % 60 ? `${n} s` : `${n / 60} min`}</option>)}
                </select>
              </label>
            </div>
          )}
          <p className="muted small">
            {(mac.pushAtMac ?? 'hold') === 'hold'
              ? "While you're here a finished turn shows on the Mac only, and an ask goes to the phone only if it still waits after that long. Lock the Mac or walk away and pushes come to the phone again."
              : 'Every push goes to the phone, wherever you are.'}
          </p>
        </Group>
      )}
      <Group title="What a push says" hint="It goes through the service you picked (ntfy, Slack) and stays there">
      <div className="seg" role="radiogroup" aria-label="What a push says">
        {DETAILS.map(([v, label]) => (
          <button key={label} type="button" role="radio" aria-checked={w.detail === v} className={w.detail === v ? 'on' : ''} onClick={() => onChange({ ...w, detail: v, ...(v && { answer: false }) })}>
            {label}
          </button>
        ))}
      </div>
      <p className="muted small">{DETAIL_SAYS(w.detail)}</p>
      </Group>
      <Group title="Answers" hint="A waiting agent's choices go as text, unless a push says less than everything. With this on, ntfy gets a button per choice (the first 3), Web Push the first and last">
      <div className="setting-box">
        <Switch
          className="switch-row"
          on={!!w.answer}
          disabled={!w.answer && (!tapOk || !!w.detail)}
          onChange={v => onChange({ ...w, answer: v, answerOff: undefined, replyTopic: w.replyTopic || (v ? [...crypto.getRandomValues(new Uint8Array(9))].map(b => b.toString(36).padStart(2, '0')).join('').slice(0, 14) : undefined) })}
        >
          <Says
            title="Answer from the phone"
            hint={`A tap picks that choice in an agent's question and a workflow's (its Ask you, a confirm, a stuck block), as a click here would: it can allow a command or an edit; typed answers only in Laki. Laki listens only while a pushed question waits (every 5 s, a day at most) and only while the same menu is on screen. ${format === 'ntfy' ? `ntfy: taps come back on a reply topic, signed by this Mac. ${tapOk ? 'Keep your topic hard to guess, with an access token.' : `${ANSWER_WHY}.`}` : format === 'webpush' ? 'Web Push: the notification\'s buttons, signed by this Mac, from a paired phone only.' : 'Slack and JSON: the choices as text only.'}`}
          />
        </Switch>
        {w.answerOff && !w.answer && <p className="warn small">Laki turned this off as it updated: {ANSWER_WHY}, then turn it on again.</p>}
        {w.answer && format === 'ntfy' && w.replyTopic && URL.canParse(w.url?.trim() ?? '') && (
          <p className="muted small">
            Reply topic: <code>{(u => `${u.origin}${u.pathname.replace(/\/+$/, '')}-${w.replyTopic}`)(new URL(w.url!.trim()))}</code>
          </p>
        )}
      </div>
      </Group>
      {test && (
        <div className="row-buttons">
          <button type="button" disabled={format !== 'webpush' && !w.url?.trim()} onClick={() => (setSaid('Sending…'), test(w).then(() => setSaid('Sent: check your phone'), e => setSaid(`Didn't go: ${e.message}`)))}>
            Send test
          </button>
          {said && <span className="muted small">{said}</span>}
        </div>
      )}
    </>
  )
}
// Settings › Telegram (daemon/telegram.ts): your own bot, set up in three steps (make it, paste its token, pair your
// chat by a one-time code), what the chat may do, what it sends, how it works and what keeps it safe
const LEVELS: [TgLevel, string, string][] = [
  ['notify', 'Notify', 'Pushes only: who waits for you, who is done. Nothing comes back: words you send there are answered with a line saying so, and go nowhere.'],
  ['answer', 'Answer', "Pushes; a tap on a push's button picks that choice, as a click here would; a reply to a push goes to its agent, a photo or a file too (a choice's number answers its question); /menu's buttons open any workspace, and its Talk here sends what you type or say to its agent; /ai talks to Laki AI, whose tools do only what this level allows; /status, /screen, /diff and /quiet."],
  ['control', 'Control', 'Everything Answer does, and /new <project> <task> or a project\'s New task (its next message, typed or said, a screenshot or a file too) starts a workspace (10 an hour at most); /stop or a workspace\'s ⏹ Stop ends its turn; a green PR\'s 🔀 Merge, asked twice. Ship, archive and settings stay on the Mac at every level.'],
]
// X9: Slack (daemon/slack.ts), under Telegram: your own Slack app in Socket Mode (no public port, no tunnel), its two
// tokens, who's paired (a code a person DMs it), Progress (off: asks only) and off
export function SlackSection({ sl, call, fails, test }: { sl: SlackView; call: Call; fails?: PushFail[]; test?: boolean }) {
  const [app, setApp] = useState('')
  const [bot, setBot] = useState('')
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState<{ code: string; until: number }>()
  const run = (f: () => Promise<unknown>, ok = '') => (setBusy(true), setSaid(''), f().then(() => setSaid(ok), (e: Error) => setSaid(e.message)).finally(() => setBusy(false)))
  const set = (p: Record<string, unknown>, ok = '') => run(() => call('slackSet', p), ok)
  useEffect(() => void (!sl.pairing && setCode(undefined)), [sl.pairing])
  return (
    <>
      <h2>Slack</h2>
      <p className="muted small">
        Your own Slack app in Socket Mode: Laki opens the connection, so there's no public port or tunnel. Agents' asks come as cards with Allow and Deny; “Reviewer: look at the
        open PRs” in a DM or a mention goes to that bot, its answer in the same thread; /bots lists them. Docs › Slack has the app manifest to paste.
      </p>
      <PushFails l={fails} to="slack" />
      {sl.notice && <p className="warn small">{sl.notice}</p>}
      <Group title="1 · Your Slack app" hint="Its app-level token (connections:write) and its bot token">
        {sl.token ? (
          <div className="tg-row">
            <span className="tg-ok">✓ {sl.team ?? 'Connected'}</span>
            <span className="muted small">{sl.connected ? 'listening' : sl.users?.length ? 'connecting…' : 'pair someone to listen'}</span>
            <button type="button" disabled={busy} onClick={() => set({ forget: true }, 'Removed: its tokens are gone from this Mac')}>
              Remove app
            </button>
          </div>
        ) : (
          <div className="tg-row">
            <input className="mono" type="password" value={app} placeholder="xapp-…" aria-label="App-level token" spellCheck={false} autoComplete="off" onChange={e => setApp(e.target.value)} />
            <input className="mono" type="password" value={bot} placeholder="xoxb-…" aria-label="Bot token" spellCheck={false} autoComplete="off" onChange={e => setBot(e.target.value)} />
            <button type="button" className="primary" disabled={busy || !app.trim() || !bot.trim()} onClick={() => run(() => call('slackSet', { appToken: app.trim(), botToken: bot.trim() }).then(() => (setApp(''), setBot(''))), 'Connected')}>
              Connect
            </button>
          </div>
        )}
      </Group>
      {sl.token && (
        <Group title="2 · Who may use it" hint="Only people paired here; anyone else is told no once">
          {(sl.users ?? []).map(u => (
            <div key={u.id} className="tg-row">
              <span className="tg-ok">✓ {u.name}</span>
              <span className="muted small mono">{u.id}</span>
              <button type="button" disabled={busy} onClick={() => set({ unpair: u.id }, 'Unpaired')}>
                Unpair
              </button>
            </div>
          ))}
          {code ? (
            <p className="small">
              DM your app <code>pair {code.code}</code> from the Slack account to pair. It works once, until {clock(code.until)}.
            </p>
          ) : (
            <button type="button" disabled={busy} onClick={() => run(() => call('slackPair').then(setCode))}>
              Pair someone
            </button>
          )}
          {test && !!sl.users?.length && (
            <button type="button" disabled={busy || !!sl.off} onClick={() => run(() => call('slackTest'), 'Sent: check Slack')}>
              Send test
            </button>
          )}
          <Switch className="switch-row" on={!!sl.progress} onChange={v => set({ progress: v })}>
            Progress messages: “on it” and turns' ends, not only asks
          </Switch>
          <Switch className="switch-row" on={!sl.off} onChange={v => set({ off: !v })}>
            On
          </Switch>
        </Group>
      )}
      {said && <p className="muted small">{said}</p>}
    </>
  )
}
export function TelegramSection({ tg, call, fails }: { tg?: TelegramView; call: Call; fails?: PushFail[] }) {
  const [token, setToken] = useState('')
  const [said, setSaid] = useState('') // the last call's outcome
  const [code, setCode] = useState<{ link: string; until: number }>() // the pairing link while it waits (only this window has it)
  const [busy, setBusy] = useState(false)
  const [did, setDid] = useState<{ at: number; line: string }[]>() // What Telegram did (telegramLog), on a click
  const paired = !!tg?.user
  useEffect(() => void ((paired || !tg?.pairing) && setCode(undefined)), [paired, tg?.pairing]) // used, or run out
  const run = (f: () => Promise<unknown>, ok = '') => (setBusy(true), setSaid(''), f().then(() => setSaid(ok), (e: Error) => setSaid(e.message)).finally(() => setBusy(false)))
  const set = (p: Record<string, unknown>, ok = '') => run(() => call('telegramSet', p), ok)
  const t = (iso: number) => clock(iso)
  const link = (url: string, text: string) => (
    <a href={url} onClick={e => (e.preventDefault(), openExternal(url))}>
      {text}
    </a>
  )
  return (
    <>
      <h2>Telegram</h2>
      <p className="muted small">
        Your own Telegram bot brings Laki's pushes to your phone: an agent waits for you, an agent is done. At the Answer level, a tap on a push's button
        answers the agent, and a reply to a push goes to it. Set it up once in three steps; it takes about two minutes.
      </p>
      <PushFails l={fails} to="telegram" />
      {tg?.notice && (
        <p className="warn small">
          {tg.notice}{' '}
          {tg.user && (tg.off || !tg.polling) && ( // stopped (a 409, a refused token): listen again; a topic's notice isn't
            <button type="button" className="link" disabled={busy} onClick={() => set({ off: false }, 'Listening again')}>
              Try again
            </button>
          )}
        </p>
      )}
      <Group title="1 · Make a bot" hint="A bot of your own, only for Laki: one Mac, one bot">
        {tg?.bot ? (
          <div className="tg-row">
            <span className="tg-ok">✓ @{tg.bot.username}</span>
            <span className="muted small">{tg.bot.name}</span>
            <button type="button" disabled={busy} onClick={() => set({ token: '' }, 'Removed: its token is gone from this Mac')}>
              Remove bot
            </button>
          </div>
        ) : (
          <>
            <ol className="tg-steps">
              <li>In Telegram, open {link('https://t.me/BotFather', '@BotFather')} and send <code>/newbot</code>.</li>
              <li>Give it a name (Laki on my Mac) and a username that ends in <code>bot</code> (laki_yourname_bot).</li>
              <li>BotFather answers with a token like <code>123456789:AA…</code>: copy it and paste it here.</li>
            </ol>
            <div className="tg-row">
              <input className="mono" type="password" value={token} placeholder="123456789:AA…" aria-label="Bot token" spellCheck={false} autoComplete="off" onChange={e => setToken(e.target.value)} />
              <button type="button" className="primary" disabled={busy || !token.trim()} onClick={() => run(() => call('telegramSet', { token: token.trim() }).then(() => setToken('')), 'Connected')}>
                Connect
              </button>
            </div>
          </>
        )}
      </Group>
      {tg?.bot && (
        <Group title="2 · Pair your phone" hint="Only the Telegram account that sends the code is let in">
          {paired ? (
            <div className="tg-row">
              <span className="tg-ok">✓ Paired{tg.user!.name ? ` with ${tg.user!.name}` : ''}</span>
              <span className="muted small">{new Date(tg.user!.at).toLocaleDateString()}</span>
              <button type="button" disabled={busy} onClick={() => run(() => call('telegramTest'), 'Sent: check Telegram')}>
                Send test
              </button>
              <button type="button" disabled={busy} onClick={() => set({ unpair: true }, 'Unpaired: Telegram stops at once')}>
                Unpair
              </button>
            </div>
          ) : code ? (
            <div className="tg-pair">
              <QR text={code.link} label="the pairing link" />
              <div className="tg-pair-says">
                <span>Scan it with your phone's camera (or open the link there), then tap Start in Telegram.</span>
                <code className="tg-link">{code.link}</code>
                <span className="muted small">Waiting for you to tap Start. The code works once, until {t(code.until)}.</span>
              </div>
            </div>
          ) : (
            <div className="tg-row">
              <span className="muted small">A one-time code for your chat with @{tg.bot.username}, for 10 minutes.</span>
              <button type="button" className="primary" disabled={busy} onClick={() => run(() => call('telegramPair').then(setCode))}>
                Show pairing code
              </button>
            </div>
          )}
        </Group>
      )}
      {paired && (
        <>
          <Group title="3 · What Telegram may do" hint="Answer is where it starts. Lower it any time; Unpair stops everything">
            <div className="seg" role="radiogroup" aria-label="What Telegram may do">
              {LEVELS.map(([v, label]) => (
                <button key={v} type="button" role="radio" aria-checked={(tg?.level ?? 'answer') === v} className={(tg?.level ?? 'answer') === v ? 'on' : ''} disabled={busy} onClick={() => set({ level: v })}>
                  {label}
                </button>
              ))}
            </div>
            <p className="muted small">{LEVELS.find(l => l[0] === (tg?.level ?? 'answer'))![2]}</p>
            <div className="setting-box">
              <Switch className="switch-row" on={!tg?.off} onChange={v => set({ off: !v })}>
                <Says title="On" hint="Off: paired, but nothing goes and nothing is read" />
              </Switch>
              <Switch className="switch-row" on={!!tg?.topics} disabled={busy} onChange={v => set({ topics: v }, v ? 'A topic per workspace from its next push' : '')}>
                <Says
                  title="A topic per workspace"
                  hint={`Each workspace's pushes in a topic of its own in your chat with the bot; what you write in a topic goes to that workspace's agent, no reply needed; the topic goes with the workspace. ${tg?.bot?.topics ? '' : `First turn topics on for @${tg?.bot?.username} in @BotFather (its Bot Settings).`}`}
                />
              </Switch>
            </div>
          </Group>
          <Group title="What it sends" hint="Do not disturb, a muted tab or workspace and Recording mode hold here too">
            <div className="setting-box">
              <Switch className="switch-row" on={tg?.pushOff === true} onChange={v => set({ pushOff: v })}>
                <Says title="Only when I ask" hint="Nothing on its own: /status, /screen and the menu show what's going on. The workspace you talk to here still sends its asks and when its turn ends, and a tab's bell still rings" />
              </Switch>
              <Switch className="switch-row" on={tg?.waiting !== false} disabled={tg?.pushOff === true} onChange={v => set({ waiting: v })}>
                <Says title="An agent waits for you" hint="A permission prompt or a question, with what it asks" />
              </Switch>
              <Switch className="switch-row" on={tg?.done !== false} disabled={tg?.pushOff === true} onChange={v => set({ done: v })}>
                <Says title="An agent is done" hint="Silently: no sound, no buzz" />
              </Switch>
              <div className="switch-row">
                <div className="seg" role="radiogroup" aria-label="What a push says">
                  {DETAILS.map(([v, label]) => (
                    <button key={label} type="button" role="radio" aria-checked={tg?.detail === v} className={tg?.detail === v ? 'on' : ''} onClick={() => set({ detail: v ?? '' })}>
                      {label}
                    </button>
                  ))}
                </div>
                <Says title="What a push says" hint={DETAIL_SAYS(tg?.detail)} />
              </div>
            </div>
          </Group>
        </>
      )}
      {said && <p className="muted small">{said}</p>}
      {paired && (
        <Group title="What Telegram did" hint="Each thing done or refused from the chat, newest first" act={<button type="button" onClick={() => call('telegramLog', { n: 50 }).then(setDid, (e: Error) => setSaid(e.message))}>{did ? 'Again' : 'Show'}</button>}>
          {did && (did.length ? (
            <ul className="tg-log">
              {did.map((d, i) => (
                <li key={i}>
                  <span className="muted">{new Date(d.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', ...hc() })}</span> {d.line}
                </li>
              ))}
            </ul>
          ) : <p className="muted small">Nothing yet.</p>)}
        </Group>
      )}
      <Group title="How it works" hint="Nothing on your Mac listens: it asks Telegram, never the other way">
        <ul className="tg-steps">
          <li>Laki on this Mac keeps one request open to Telegram's servers and gets your taps and messages as its answer. No port is opened, no tunnel runs.</li>
          <li>While Laki runs (its window may be closed), pushes go as agents wait or finish. While the Mac sleeps, nothing goes; a tap older than two minutes is dropped, not acted on in the morning.</li>
          <li>To talk to an agent, reply to its push (swipe it left, or long-press it › Reply): your words go to that agent, queued while it works; a 👍 on your message says it went. A photo or a file (20 MB at most) goes as its path on this Mac.</li>
          <li><code>/menu</code>: your projects as buttons, then a project&apos;s workspaces, then a workspace&apos;s card (its agents, what its agent said last, Screen, Diff, ⬆ ⬇ to the next one, ⬅ back). Its <b>Talk here</b> sends whatever you type next to that agent, no reply needed, until <code>/talk off</code>. A voice note works as typing: Settings › Voice&apos;s cloud writes it down and Laki shows you its words first.</li>
          <li>Commands (Telegram's menu shows them): <code>/status</code> who needs you, who works, who is done; <code>/screen</code> and <code>/diff</code> as a reply to a push (or with a workspace's name); <code>/quiet 2h</code> Do not disturb; <code>/talk &lt;workspace&gt;</code>; at Control, <code>/new &lt;project&gt; &lt;task&gt;</code> and <code>/stop</code> (a reply to a push, or with a workspace's name). Laki AI's questions come with a button per answer. 50 messages a minute and 10 new workspaces an hour at most.</li>
          <li>At Notify, Laki doesn't read the chat at all.</li>
        </ul>
      </Group>
      <Group title="Security" hint="Your bot, your chat, and nothing more">
        <ul className="tg-steps">
          <li><b>The token stays on this Mac</b>, in the Keychain (else a file only you can read): never in Laki's state, logs, backups or what agents see.</li>
          <li><b>Only you</b>: Laki answers one Telegram account, the one that sent the code, in its private chat with the bot. Anyone else who finds the bot gets no answer at all.</li>
          <li><b>The code</b> is 128 random bits, shown only in this window, good once for 10 minutes.</li>
          <li><b>Never from Telegram</b>, at any level: Ship, archive or delete, settings, secrets, terminals and commands, remote access, anything behind Touch ID. At Control only: one turn's Stop, and a merge of a PR whose checks passed, asked twice. Agents, remote access and trusted clients can't change this section.</li>
          <li><b>Telegram sees what is sent</b> (bots aren't end-to-end encrypted): secrets' shapes are masked, What a push says, past Everything, sends who needs you (or not even that) and nothing more, Recording mode keeps private workspaces out.</li>
          <li><b>Lost your phone?</b> Unpair here: Telegram stops at once. Remove bot also deletes its token from this Mac (revoke it in @BotFather with <code>/revoke</code> too).</li>
        </ul>
      </Group>
    </>
  )
}
// Simulators: the side panel's Simulator tab (settings.simulator), and what an iOS Simulator or an Android emulator needs
// on this Mac (the daemon's sim check), each one missing with its fix to copy
export type SimApi = <T = unknown>(p: ParamsOf<'sim'>) => Promise<T>
const GOING_MAX = 180_000 // a start or stop not seen done by then: its button back

// Devices: every iOS Simulator and Android virtual device this Mac has, Start or Stop each (the daemon's sim devices,
// start, stop); the side panel's Simulator tab shows the running ones. While one starts or stops, the list again every
// 2 s until it says so
function SimDevices({ sim }: { sim: SimApi }) {
  const [devs, setDevs] = useState<SimDev[] | null>(null)
  const [why, setWhy] = useState<string[]>([])
  const [err, setErr] = useState('')
  const [going, setGoing] = useState<Record<string, { op: 'start' | 'stop'; at: number }>>({})
  // a failure says why as the next list would (err is Start's and Stop's own)
  const load = () => sim<{ devices: SimDev[]; why: string[] }>({ op: 'devices' }).then(r => (setDevs(r.devices), setWhy(r.why)), e => (setDevs(d => d ?? []), setWhy([String(e?.message ?? e)])))
  useEffect(() => void load(), [])
  const waiting = Object.keys(going).length > 0
  useEffect(() => {
    if (!waiting) return
    let on = true
    let t: ReturnType<typeof setTimeout>
    const again = () => (t = setTimeout(() => void load().finally(() => on && again()), 2000)) // 2 s after the last came: none piled up
    again()
    return () => ((on = false), clearTimeout(t))
  }, [waiting])
  useEffect(() => {
    if (!devs) return
    setGoing(g => {
      const left = Object.fromEntries(Object.entries(g).filter(([id, w]) => Date.now() - w.at < GOING_MAX && devs.find(d => d.id === id)?.on !== (w.op === 'start')))
      return Object.keys(left).length === Object.keys(g).length ? g : left
    })
  }, [devs])
  const power = (d: SimDev) => {
    const op = d.on ? 'stop' : 'start'
    setErr('')
    setGoing(g => ({ ...g, [d.id]: { op, at: Date.now() } }))
    sim({ op, device: d.id }).then(load, e => (setErr(String(e?.message ?? e)), setGoing(({ [d.id]: _, ...g }) => g)))
  }
  const heads = (d: SimDev) => (d.on ? 'Running' : d.os === 'ios' ? (d.runtime ?? 'iOS') : 'Android')
  return (
    <Group
      title="Devices"
      hint="Start one and the side panel's Simulator tab shows it. More of them: Xcode › Window › Devices and Simulators (+), or Android Studio's Device Manager"
      act={
        <button type="button" onClick={() => void load()}>
          Refresh
        </button>
      }
    >
      {err && <p className="warn small">{err}</p>}
      {why.map(w => (
        <p key={w} className="muted small">
          {w}
        </p>
      ))}
      {!devs ? (
        <p className="muted small">Looking…</p>
      ) : !devs.length ? (
        <p className="muted small">None on this Mac: install Xcode (its iOS Simulator) or Android Studio and make a virtual device there.</p>
      ) : (
        devs.map((d, i) => {
          const g = going[d.id]
          return (
            <Fragment key={d.id}>
              {heads(d) !== (i ? heads(devs[i - 1]) : '') && <div className="sim-dev-head">{heads(d)}</div>}
              <div className="sim-dev" data-on={d.on || undefined}>
                <Icon name={/ipad/i.test(d.name) ? 'tablet' : 'smartphone'} />
                <span className="sim-dev-name">
                  {d.name}
                  {d.on && <span className="muted"> · {d.runtime ?? 'Android'}</span>}
                </span>
                <button type="button" className={d.on ? '' : 'primary'} disabled={!!g} onClick={() => power(d)}>
                  {g ? (g.op === 'start' ? 'Starting…' : 'Stopping…') : d.on ? 'Stop' : 'Start'}
                </button>
              </div>
            </Fragment>
          )
        })
      )}
    </Group>
  )
}

// #6: sleep: minutes before a device nobody uses through Laki sleeps (0: never); budget: the memory share devices keep within (0: none)
export function SimSection({ sim, on, onOn, emuWindow, onEmuWindow, sleep, budget, onSleep }: { sim: SimApi; on: boolean; onOn: (v: boolean) => void; emuWindow: boolean; onEmuWindow: (v: boolean) => void; sleep: number; budget: number; onSleep: (o: { simSleep?: number; simBudget?: number }) => void }) {
  const [checks, setChecks] = useState<SimCheck[] | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(true)
  const [copied, setCopied] = useState('') // the check whose fix was just copied
  const run = () => (setBusy(true), sim<{ checks: SimCheck[] }>({ op: 'check' }).then(r => (setChecks(r.checks), setErr('')), e => setErr(String(e?.message ?? e))).finally(() => setBusy(false)))
  useEffect(() => void run(), [])
  const again = (
    <button type="button" disabled={busy} onClick={run}>
      {busy ? 'Checking…' : 'Check again'}
    </button>
  )
  const list = (os: SimCheck['os']) =>
    checks?.filter(c => c.os === os).map(c => (
      <div key={c.id} className="sim-check" data-state={c.ok ? 'ok' : c.warn ? 'warn' : 'bad'}>
        <Icon name={c.ok ? 'checkCircle' : c.warn ? 'alertCircle' : 'xCircle'} />
        <div>
          <div>
            {c.label} <span className="muted">· {c.says}</span>
          </div>
          {c.fix && (
            <div className="tunnel-code sim-fix">
              <code>{c.fix}</code>
              {!c.fix.includes('›') && <IconButton icon={copied === c.id ? 'check' : 'copy'} title={copied === c.id ? 'Copied' : 'Copy'} onClick={() => navigator.clipboard.writeText(c.fix!).then(() => (setCopied(c.id), setTimeout(() => setCopied(''), 2000)), e => setErr(String(e?.message ?? e)))} />}
            </div>
          )}
        </div>
      </div>
    ))
  return (
    <>
      <h2>Simulators</h2>
      <p className="muted small">An iPhone in the iOS Simulator or an Android emulator (or a phone on USB) in the side panel: its screen live, your clicks as taps, a screenshot into the prompt for the agent.</p>
      <Group title="Side panel">
        <div className="setting-box">
          <Switch className="switch-row" on={on} onChange={onOn}>
            <Says title="Simulator tab" hint="The side panel's Simulator: the running simulators and adb's devices, one picked. Start one under Devices below (or in Simulator or Android Studio). A project's settings can turn it on or off just there" />
          </Switch>
        </div>
      </Group>
      <SimDevices sim={sim} />
      <Group title="Sleep" hint="A simulator takes about 2 GB, an emulator 4: ten workspaces' devices add up. A device you watched or drove through Laki (the side panel, laki screen) that nobody used since goes to sleep (shut down), sooner when the Mac is short on memory; a look, a tap or laki screen wakes it. One a build or test is using (its command names the device) stays awake, and one you started in Xcode or Android Studio is left alone">
        <div className="grid2">
          <label>
            Put a device to sleep after
            <select value={sleep} onChange={e => onSleep({ simSleep: Number(e.target.value) })}>
              {[...new Set([0, 5, 15, 30, 60, sleep])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{n ? `${n} min unused` : 'Never'}</option>)}
            </select>
          </label>
          <label>
            Keep running devices within
            <select value={budget} onChange={e => onSleep({ simBudget: Number(e.target.value) })}>
              {[...new Set([0, 25, 50, 75, budget])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{n ? `${n}% of memory` : 'No limit'}</option>)}
            </select>
          </label>
        </div>
        <p className="muted small">Starting a device here when they'd go past it puts the idlest of Laki's to sleep first, or says which devices hold the room.</p>
      </Group>
      {err && <p className="warn small">{err}</p>}
      <Group title="iOS" hint="Xcode's Simulator, on a Mac. idb adds taps, swipes and typing; without it the screen still shows" act={again}>
        {list('ios') ?? (busy && <p className="muted small">Checking…</p>)}
      </Group>
      <Group title="Android" hint="adb from Android Studio's SDK (Laki finds it there, no PATH needed), and an emulator or a phone with USB debugging on">
        {list('android') ?? (busy && <p className="muted small">Checking…</p>)}
        <div className="setting-box">
          <Switch className="switch-row" on={emuWindow} onChange={onEmuWindow}>
            <Says title="Emulator window" hint="An emulator started here gets the emulator's own window too. Off: no window, the side panel's Simulator is its only screen (one started from Android Studio keeps its window). Takes effect at its next start" />
          </Switch>
        </div>
      </Group>
    </>
  )
}

// Settings › Tunnels: Expose to the world's two kinds. A random address (cloudflared's quick tunnels, nothing to set up),
// and permanent ones: your named tunnel and the domain its hostnames go under (settings.tunnel), each step checked by
// the daemon (tunnelCheck) with the command that does it
export type TunnelCheck = { version?: string; cert: boolean; tunnel?: { id: string; name: string }; creds: boolean; why?: string; ok: boolean }
const DOMAIN_OK = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/ // the daemon's
// Tunnels and Remote access, each at the top of the other's section: which one does what, and a way over
// this page's card says so; the other's is a button to its section (none where that isn't shown)
const WAYS = {
  tunnels: ['Tunnels', 'A workspace’s dev server (a port) on the internet, for whoever you send the link: a client, a teammate, your phone trying the app.'],
  remote: ['Remote access', 'Laki itself, its terminals and agents, for you alone from a phone or another computer.'],
} as const
function TwoWays({ here, other }: { here: 'tunnels' | 'remote'; other?: () => void }) {
  return (
    <div className="two-ways">
      {(['tunnels', 'remote'] as const).map(k =>
        k === here ? (
          <div key={k} className="here">
            <b>
              {WAYS[k][0]} <span className="tag-soft">this page</span>
            </b>
            <span className="muted small">{WAYS[k][1]}</span>
          </div>
        ) : other ? (
          <button key={k} type="button" className="go" data-tip={`Settings › ${WAYS[k][0]}`} onClick={other}>
            <b>
              {WAYS[k][0]} <Icon name="chevronRight" size={12} />
            </b>
            <span className="muted small">{WAYS[k][1]}</span>
          </button>
        ) : (
          <div key={k}>
            <b>{WAYS[k][0]}</b>
            <span className="muted small">{WAYS[k][1]}</span>
          </div>
        ),
      )}
      <p className="muted small">Both run cloudflared on this Mac (Remote access can use Tailscale instead); each has its own link and its own lock.</p>
    </div>
  )
}

// other: Settings › Remote access (none where that isn't shown)
export function TunnelsSection({ named, onNamed, check, other }: { named: NamedTunnel; onNamed: (n: NamedTunnel) => void; check: (n: NamedTunnel) => Promise<TunnelCheck>; other?: () => void }) {
  const [c, setC] = useState<TunnelCheck | null>(null)
  const [busy, setBusy] = useState(true)
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState('')
  const seq = useRef(0) // the newest check's: an older one answering later is dropped
  const run = () => {
    const n = ++seq.current
    setBusy(true)
    // the name and domain as typed: Settings saves them a moment later
    void check({ name: named.name ?? '', domain: named.domain ?? '' })
      .then(r => n === seq.current && (setC(r), setErr('')), e => n === seq.current && setErr(String(e?.message ?? e)))
      .finally(() => n === seq.current && setBusy(false))
  }
  useEffect(() => void run(), [])
  const name = named.name?.trim() ?? ''
  const domain = named.domain?.trim().toLowerCase().replace(/^\.+|\.+$/g, '') ?? ''
  const steps: { id: string; ok: boolean; label: string; says: string; fix?: string }[] = c
    ? [
        { id: 'cf', ok: !!c.version, label: 'cloudflared', says: c.version ? `version ${c.version}` : 'not installed', fix: 'brew install cloudflared' },
        { id: 'cert', ok: c.cert, label: 'Signed in to Cloudflare', says: c.cert ? 'its certificate is in ~/.cloudflared' : 'it opens your browser: pick the domain the tunnels go under', fix: 'cloudflared tunnel login' },
        { id: 'tunnel', ok: !!c.tunnel, label: name ? `The tunnel ${name}` : 'A named tunnel', says: c.tunnel ? `in your account, ${c.tunnel.id}` : !name ? 'its name below' : c.why ?? 'not in your account yet', fix: `cloudflared tunnel create ${name || 'laki'}` },
        // two Macs on one tunnel are both its connectors: Cloudflare sends each visitor to either, whatever its ingress
        { id: 'creds', ok: c.creds, label: 'Its credentials on this Mac', says: c.creds ? `~/.cloudflared/${c.tunnel!.id}.json` : c.tunnel ? 'made on the Mac that created the tunnel: here, make one of its own and put its name above (two Macs on one tunnel share its visitors)' : 'made with the tunnel', fix: c.tunnel ? `cloudflared tunnel create ${name}-2` : undefined },
        { id: 'domain', ok: DOMAIN_OK.test(domain), label: 'Its domain', says: DOMAIN_OK.test(domain) ? `addresses like name.${domain}` : 'below: the one you picked at login, like example.com' },
      ]
    : []
  const first = steps.findIndex(x => !x.ok) // the next step: the one that shows its command
  const copy = (id: string, text: string) => navigator.clipboard.writeText(text).then(() => (setCopied(id), setTimeout(() => setCopied(''), 2000)), e => setErr(String(e?.message ?? e)))
  const code = (id: string, text: string) => (
    <div className="tunnel-code sim-fix">
      <code>{text}</code>
      <IconButton icon={copied === id ? 'check' : 'copy'} title={copied === id ? 'Copied' : 'Copy'} onClick={() => copy(id, text)} />
    </div>
  )
  const eg = DOMAIN_OK.test(domain) ? domain : 'example.com'
  // how to set one up, once: what the checks above look for, then using it
  const howto: [string, string, string?][] = [
    ['A domain on Cloudflare', "Add your domain to Cloudflare (the free plan does) and move its nameservers there, as Cloudflare's dashboard says: the records Laki adds live in its DNS."],
    ['Install cloudflared', "Homebrew, or Cloudflare's download.", 'brew install cloudflared'],
    ['Sign in', 'Your browser opens: pick that domain. Its certificate goes to ~/.cloudflared/cert.pem.', 'cloudflared tunnel login'],
    ['Make the tunnel', "Once: its credentials go to ~/.cloudflared/<id>.json. A second Mac makes its own under another name: two Macs on one tunnel share its visitors.", `cloudflared tunnel create ${name || 'laki'}`],
    ['Tell Laki', 'Its name and the domain above, until every check is green.'],
    ['Expose a port', `The globe beside a port in the status bar › Address › Permanent, a name (shop is shop.${eg}) › Expose permanently. It stays until you stop it, and comes back each time Laki starts.`],
    ['Keep it to you (optional)', "Cloudflare's dashboard › Zero Trust › Access › Applications › Add an application › Self-hosted: the address, and a policy that allows your email. Visitors sign in first."],
    ["When you're done with a name", `Stop leaves its DNS record, so the name stays yours: delete it in the dashboard's DNS records. A name is one word under the domain (shop.${eg}, not a.shop.${eg}): Cloudflare's free certificate covers only that.`],
  ]
  return (
    <>
      <h2>Tunnels</h2>
      <TwoWays here="tunnels" other={other} />
      <p className="muted small">The globe beside a port in the status bar puts your dev server on the internet through Cloudflare&rsquo;s cloudflared.</p>
      <Group title="A random address" hint="Nothing to set up: a new trycloudflare.com address each time, for 1, 8 or 24 hours or until you stop it, for anyone or only some emails">
        <p className="muted small">
          When cloudflared drops (the network, the Mac asleep), Laki starts it again, and brings it back after its daemon restarts; a random address is new each time, and
          a toast gives you the new one. Cloudflare offers these without an account and without any promise to keep them up.
        </p>
      </Group>
      <Group title="Permanent addresses" hint="Your own Cloudflare domain: a name per port that stays, comes back after restarts and runs until you stop it" act={<button type="button" disabled={busy} onClick={run}>{busy ? 'Checking…' : 'Check again'}</button>}>
        <label>
          <span>Named tunnel</span>
          <input className="mono" value={named.name ?? ''} placeholder="laki" spellCheck={false} onChange={e => onNamed({ ...named, name: e.target.value })} onBlur={run} />
        </label>
        <label>
          <span>Domain</span>
          <input className="mono" value={named.domain ?? ''} placeholder="example.com" spellCheck={false} onChange={e => onNamed({ ...named, domain: e.target.value })} onBlur={run} />
        </label>
        {err && <p className="warn small">{err}</p>}
        {steps.map((x, i) => (
          <div key={x.id} className="sim-check" data-state={x.ok ? 'ok' : i === first ? 'bad' : 'warn'}>
            <Icon name={x.ok ? 'checkCircle' : i === first ? 'xCircle' : 'alertCircle'} />
            <div>
              <div>
                {x.label} <span className="muted">· {x.says}</span>
              </div>
              {!x.ok && i === first && x.fix && code(x.id, x.fix)}
            </div>
          </div>
        ))}
        <p className="muted small">
          Laki adds a DNS record for each name (never over one that&rsquo;s there) and runs one cloudflared for all of them. A permanent address is public, and certificate logs
          make such names easy to find: protect it with Cloudflare Access in your dashboard (Zero Trust › Access) when it shouldn&rsquo;t be open.
        </p>
      </Group>
      <Group title="How to set one up" hint={c?.ok ? 'Done: every check above is green' : 'Once, about ten minutes, with a domain of yours'}>
        <ol className="tunnel-steps">
          {howto.map(([t, says, cmd], i) => (
            <li key={t}>
              <span className="ext-step-n">{i + 1}</span>
              <div>
                <b>{t}</b>
                <p className="muted small">{says}</p>
                {cmd && code(`how${i}`, cmd)}
              </div>
            </li>
          ))}
        </ol>
      </Group>
    </>
  )
}

// remote access: this app in a browser elsewhere, through cloudflared, for one email (open: none, anyone with the
// link, after a typed confirm; pin: Laki's PIN instead, shown here, typed on the page), or through tailscale serve for
// the tailnet's devices (via); no link yet: starting
export type Remote = { page?: string /* the served page's fingerprint */; check?: import('../../shared/types').RemoteCheck; mail: string; open?: boolean; pin?: string; tries?: number; used?: boolean; until?: number; url?: string; link?: string; via?: 'tailscale' | 'lan'; lan?: { print: string; cert: string }; funnel?: boolean; peers?: number; host?: string; down?: string; was?: string; locked?: number; wrong?: number; pairUntil?: number; idleOffAt?: number }
export type RemoteDevice = { id: string; name: string; addedAt: number; seenAt: number; until: number; level?: 'answer' | 'full' }
// devices, pair, revoke (D3): the paired ones, Add a device, Revoke (one; none: all)
export type RemoteApi = { keep?: () => Promise<unknown>; log?: () => Promise<{ at: number; device?: string; line: string }[]>; check?: () => Promise<unknown>; state?: Remote; devices?: RemoteDevice[]; pair: () => Promise<unknown>; revoke: (id?: string) => Promise<unknown>; level: (id: string, level: 'answer' | 'full') => Promise<unknown>; start: (hours: number, mail: string, open: boolean, pin: boolean, via?: 'tailscale' | 'lan', funnel?: boolean, host?: string) => Promise<unknown>; stop: () => Promise<unknown>; copy: (text: string) => void; open: (url: string) => void }
const REMOTE_HOURS = [1, 2, 4, 8, 12, 24, 48, 72, 0] // the daemon's too; 0: forever
const ONE_MAIL = /^[^\s@*,]+@[^\s@*,]+\.[^\s@*,]+$/

const TRIES = [1, 2, 3, 5, 10] // wrong PINs before it stops (the daemon takes 1-10)
type RemoteAuth = 'email' | 'pin' | 'tailscale' | 'domain' | 'lan'
// domain: settings.tunnel's, once a named tunnel is set (My domain); host: the word under it
type RemoteOpts = { when: 'manual' | 'locked'; awake: 'ac' | 'always' | 'off'; level: 'answer' | 'full'; mail: string; auth: RemoteAuth; tries: number; tsPin: boolean; funnel: boolean; host: string; domain?: string; wrong: 'wait' | 'stop'; days: number; push: boolean; hook?: string; passkey: boolean; pinBack: boolean; idle: number; idleOff: number | 'never' } // passkey, pinBack, idle: D6's switches and minutes; wrong: after the wrong PINs (D5); days: a paired device's (D3); push, hook: D4, the link to the phone webhook, and whose server that is (hookOf)
// D4: who gets a push: the webhook's host, Web Push's (your paired phones), none (no webhook set)
export function hookOf(w?: Webhook) {
  if (w?.format === 'webpush') return 'your paired phones'
  try {
    return w?.url?.trim() ? new URL(webhookUrl(w.url)).hostname : undefined
  } catch {
    return undefined
  }
}
const DAYS = [1, 7, 14, 30, 60, 90] // how long a paired device stays in (the daemon takes 1-90)
const AUTHS: [RemoteAuth, string][] = [['email', 'Email (Cloudflare)'], ['pin', 'PIN (Laki)']] // a quick tunnel's
// the page's fingerprint (shared/pins.ts pinPrint): the Mac's, of the page it serves; on the remote page, this page's own
// index.html as it came (fetched again here), to compare by eye. A manual check, not proof: a changed page could lie
const remotePage = typeof window !== 'undefined' && location.protocol === 'https:' && !(window as { bridge?: unknown }).bridge
function PagePrint({ served }: { served?: string }) {
  const [mine, setMine] = useState<string>()
  useEffect(() => {
    if (!remotePage || !crypto.subtle) return
    void fetch('/', { cache: 'no-store' })
      .then(r => r.arrayBuffer())
      .then(b => crypto.subtle.digest('SHA-256', b))
      .then(d => setMine(pinPrint(btoa(String.fromCharCode(...new Uint8Array(d))))), () => {})
  }, [])
  const print = remotePage ? mine : served
  if (!print) return null
  return (
    <p className="muted small" data-tip="A manual check, not proof: a page someone changed on the way could show any fingerprint">
      {remotePage ? 'This page' : 'The page it serves'}: <code>{print}</code> · {remotePage ? 'the same on your Mac' : 'the same on your phone'} (Settings › Remote access)
    </p>
  )
}

// M54: the local network's certificate is Laki's own: what each browser does about it, and how to tell it's this Mac's
function LanNote({ lan }: { lan: NonNullable<Remote['lan']> }) {
  return (
    <div className="warn-soft small" role="note">
      <p>
        Its certificate is Laki's own, so the browser warns first. On Android or a computer go on only if the certificate it shows has this SHA-256; another one means someone is in between:{' '}
        <code style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{lan.print}</code>
      </p>
      <p>
        On an iPhone or iPad the page can't stay connected till the certificate is trusted: AirDrop it there, install it (Settings › General › VPN & Device Management), then turn it on in General › About › Certificate Trust Settings. It's good for
        this Mac's address alone.{' '}
        {bridge?.reveal && (
          <button type="button" className="link" onClick={() => void bridge!.reveal!(lan.cert)}>
            Show the certificate in Finder
          </button>
        )}
      </p>
    </div>
  )
}

// D1: where it's published; a quick tunnel's address is new each start, the other two stay (a bookmark keeps working)
type Address = 'tailscale' | 'domain' | 'quick' | 'lan'
const ADDRESSES: [Address, string][] = [['tailscale', 'Tailscale'], ['domain', 'My domain'], ['lan', 'Local network'], ['quick', 'Quick tunnel']]
// other: Settings › Tunnels (none where that isn't shown)
export function RemoteSection({ api, opts, set, other }: { api: RemoteApi; opts: RemoteOpts; set: (o: Partial<RemoteOpts>) => void; other?: () => void }) {
  const [checking, setChecking] = useState(false) // D8: the Check button's
  const { mail, auth, tries, funnel, host, domain } = opts
  const ts = auth === 'tailscale'
  const dom = auth === 'domain'
  const lan = auth === 'lan'
  const address: Address = ts ? 'tailscale' : dom ? 'domain' : lan ? 'lan' : 'quick'
  const pin = auth === 'pin' || dom || lan || (ts && (opts.tsPin || funnel)) // Funnel: on the internet, so a PIN always; My domain: no Cloudflare sign-in Laki can set
  const [hours, setHours] = useState(1)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState('') // no email: confirm, typed
  const r = api.state
  const open = !pin && !ts && !mail.trim()
  const shown = open ? REMOTE_HOURS.filter(h => h && h <= 24) : REMOTE_HOURS // without an email, 24 hours at most (the daemon's rule)
  const forHours = shown.includes(hours) ? hours : 24
  const ok = pin || ts || (open ? sure.trim().toLowerCase() === 'confirm' : ONE_MAIL.test(mail.trim()))
  const fail = (e: unknown) => setErr(String((e as Error).message ?? e))
  const start = async () => {
    if (busy || !ok) return
    setBusy(true)
    setErr('')
    await api.start(forHours, mail.trim(), open, pin, ts ? 'tailscale' : lan ? 'lan' : undefined, ts && funnel, dom ? host.trim() : undefined).then(() => setSure(''), fail) // the next start without an email asks again
    setBusy(false)
  }
  const stop = () => (setErr(''), api.stop().catch(fail))
  const ends = (t: number) => new Date(t).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit', ...hc() })
  // Copy all: the link and its PIN as one message to send (Copy the link and Copy the PIN stay, for two channels)
  const remoteText = (x: Remote) => [`Laki remote access: ${x.link}`, `PIN: ${x.pin}`, `The link opens once, in one tab. ${x.until ? `Ends ${ends(x.until)}.` : 'Runs until it is stopped.'}`].join('\n')
  return (
    <>
      <h2>Remote access</h2>
      <TwoWays here="remote" other={other} />
      <p className="muted small">
        This app in a browser on another computer or a phone: its terminals and agents, as if you sat here. With a quick tunnel, cloudflared publishes Laki's
        daemon at a random trycloudflare.com address, new each start; Cloudflare lets in only the email below, with a one-time code it sends there, and the link carries a key of
        its own (without an email, that key is the only lock). With a PIN instead, there's no Cloudflare sign-in: the page asks for a PIN Laki shows
        here, and a wrong one (twice, unless you pick otherwise) stops remote access. The link opens once, in one tab. It stops after the time you pick (or never: Forever; without an email, 24 hours at most), when you
        stop it, and a stopped link never works again; if its tunnel drops or Laki restarts, it starts again by itself. With Tailscale, tailscale serve
        publishes it on this Mac's name in your tailnet instead: only your tailnet's devices reach it, with the link's key. With My domain, it's at a name of
        yours on your named tunnel (Settings › Tunnels), with a PIN. Tailscale and My domain keep their address, so a bookmark keeps working; a quick
        tunnel's changes every time. With Local network, there's no tunnel and no internet: another device on this Mac's Wi-Fi opens it at this Mac's own
        address, over HTTPS, with a PIN.
      </p>
      <p className="warn-soft small">Whoever gets in has a shell on this Mac as you: use an address only you read.</p>
      {r?.via !== 'lan' && <p className="muted small">The tunnel serves the page itself too, its code included (a phone paired at a stable address keeps the code it first loaded).</p>}
      {r?.link && !r.host && !r.via && (
        // a quick tunnel: no stable address, so no service worker pins the page's code (shared/pins.ts, SECURITY.md)
        <div className="pin-warn warn-soft small" role="note">
          <span className="tag pin-tag">Page not pinned</span> A quick tunnel's provider serves this page's code each time, so it could change it to read
          what you type on it. So the page waits until you allow it here, its code the same on both.{' '}
          <button type="button" className="link" onClick={() => set({ auth: 'tailscale' })}>
            Use Tailscale
          </button>
          {other && (
            <>
              {' · '}
              <button type="button" className="link" onClick={other}>
                Set up a permanent address
              </button>
            </>
          )}
        </div>
      )}
      {r?.link && <PagePrint served={r.page} />}
      {r?.link ? (
        <div className="remote-on">
          <div data-private>
            <QR text={r.link} label="the remote access link" />
          </div>
          <div className="remote-side">
            {r.idleOffAt && (
              <p className="muted small">
                Turns itself off {ends(r.idleOffAt)} unless a device uses it first. <button type="button" className="ghost sm" onClick={() => void api.keep?.()}>Keep</button>
              </p>
            )}
            <div className="tunnel-code">
              <code data-private>{r.link}</code>
              <IconButton icon="copy" title="Copy the link" onClick={() => api.copy(r.link!)} />
              {r.pin && <IconButton icon="clipboard" label="Copy all" title="Copy the link and the PIN, to send in one message" onClick={() => api.copy(remoteText(r))} />}
              {!r.via && !r.used && <IconButton icon="link" title="Open (here: the link opens once)" onClick={() => api.open(r.link!)} />}
            </div>
            {r.lan && <LanNote lan={r.lan} />}
            {r.host || r.via === 'tailscale' ? (
              <p className="muted small">
                {r.used ? 'Opened: that device is paired (Devices, below). For another one, Add a device.' : r.pairUntil ? `This link pairs one device, until ${ends(r.pairUntil)}: it gets in by itself after that, for ${opts.days} days.` : `The link pairs one device: it gets in by itself after that, for ${opts.days} days (a closed tab or a restart doesn't matter).`}
              </p>
            ) : (
              <p className={r.used ? 'warn-soft small' : 'muted small'}>
                {r.used ? 'Opened: the link works once, in one tab, and that tab stays in. For another device, stop remote access and start it again.' : 'The link opens once, in one tab: the page keeps its own key after that.'}
              </p>
            )}
            {r.down ? (
              <p className="warn-soft small">Reconnecting ({r.down}): it starts again by itself{r.host || r.via ? ', at the same address' : ', at a new address'}.</p>
            ) : r.was ? (
              <p className="warn-soft small">Back at a new address: the old link has ended. Open this one on your phone.</p>
            ) : (
              (r.host || r.via === 'tailscale') && <p className="muted small">A stable address: a bookmark of it keeps working, and the page reconnects by itself if it drops.</p>
            )}
            {r.host && (
              <p className="muted small">
                For Cloudflare's email sign-in as well, add an Access policy in Cloudflare's dashboard: Zero Trust › Access controls › Applications › Create new
                application › Self-hosted, public hostname <code>{r.host}</code>, an Allow rule for your email.
              </p>
            )}
            {r.via === 'tailscale' && (
              <p className={r.peers === 0 && !r.funnel ? 'warn-soft small' : 'muted small'}>
                {r.peers === 0 && !r.funnel ? 'No other device is on your tailnet right now, and this Mac can’t open its own Tailscale link (macOS keeps its tailnet address to itself). Put Tailscale on your phone or another computer, sign in with the same account, then open the link there.' : `Open it on ${r.funnel ? 'any device' : 'another device in your tailnet'}: this Mac can’t open its own Tailscale link. The first visit can take a few seconds (its HTTPS certificate).`}
              </p>
            )}
            {r.pin ? (
              <div className="remote-pin-box">
                <span className="small muted">PIN</span>
                <div className="remote-pin-row">
                  <code className="remote-pin">{`${r.pin.slice(0, 3)} ${r.pin.slice(3)}`}</code>
                  <IconButton icon="copy" title="Copy the PIN" onClick={() => api.copy(r.pin!)} />
                </div>
                <span className="muted small">
                  The page asks for it. {r.tries === 1 ? 'One more wrong PIN' : `${r.tries} wrong PINs`} {opts.wrong === 'stop' ? 'stop remote access' : 'and it takes none for a while (1, 5, then 30 minutes; 20 in a day stop it)'}. {r.until ? `Ends ${ends(r.until)}.` : 'Runs until you stop it.'}
                </span>
                {r.locked && <span className="warn-soft small">Wrong PINs: no PIN is taken until {clock(r.locked)}. Paired devices stay in.</span>}
                {!r.locked && !!r.wrong && <span className="warn-soft small">{r.wrong} wrong {r.wrong === 1 ? 'PIN' : 'PINs'} today (20 stop it).</span>}
              </div>
            ) : r.via === 'tailscale' ? (
              <p className="muted small">
                Only devices in your tailnet reach it, with this link{r.peers ? ` (${r.peers} online now)` : ''}. {r.until ? `Ends ${ends(r.until)}.` : 'Runs until you stop it.'}
              </p>
            ) : r.open ? (
              <div className="remote-risk" role="alert">
                <b>Anyone with this link gets in.</b>
                <span className="small">
                  No email check: a shell on this Mac as you. Don't paste it where others read; stop it as soon as you're done.{' '}
                  {r.until ? `Ends ${ends(r.until)}.` : 'Runs until you stop it.'}
                </span>
              </div>
            ) : (
              <p className="muted small">
                Only <b>{r.mail}</b> gets in. Scan it with a phone, or send the link to yourself. {r.until ? `Ends ${ends(r.until)}.` : 'Runs until you stop it.'}
              </p>
            )}
            {/* D8 (not the local network's: nothing between): reached from outside: the daemon's self-check (its address, or tailscale status), at start, after sleep, every 5 minutes */}
            {r.via !== 'lan' && <p className={r.check && !r.check.ok ? 'warn-soft small' : 'muted small'}>
              {r.check ? (r.check.ok ? `Reachable: ${r.check.what}, ${r.check.ms} ms, checked ${clock(r.check.at)}.` : `Not reachable (${r.check.what}): ${r.check.why}. Two in a row start its tunnel again.`) : 'Not checked from outside yet.'}{' '}
              {api.check && (
                <button type="button" className="link small" disabled={checking} onClick={() => (setChecking(true), api.check!().catch(fail).finally(() => setChecking(false)))}>
                  {checking ? 'Checking…' : 'Check'}
                </button>
              )}
            </p>}
            <div className="row">
              {(r.host || r.via === 'tailscale') && (
                <button onClick={() => (setErr(''), api.pair().catch(fail))} title="A new link (and PIN) that pairs one more device, good for 10 minutes">
                  Add a device
                </button>
              )}
              <button className="danger" onClick={stop}>
                Stop remote access
              </button>
            </div>
          </div>
        </div>
      ) : r ? (
        <>
          <p className="muted">Starting {r.via === 'lan' ? 'on this network' : r.via ? 'tailscale serve' : 'cloudflared'}… it takes a few seconds.</p>
          {r.open && <p className="field-err">Without an email: anyone with the link will get in.</p>}
          <div className="row">
            <button onClick={stop}>Cancel</button>
          </div>
        </>
      ) : (
        <form className="remote-form" onSubmit={e => (e.preventDefault(), start())}>
          <div className="field">
            <span>Address</span>
            <div className="seg" role="radiogroup" aria-label="Address">
              {ADDRESSES.map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={address === v}
                  className={address === v ? 'on' : ''}
                  disabled={v === 'domain' && !domain && !dom}
                  title={v === 'lan' ? 'No tunnel, no internet: devices on the same Wi-Fi, with a PIN' : v === 'tailscale' ? 'Recommended when Tailscale is on this Mac: stable and private' : v === 'domain' ? (domain ? `A name under ${domain}, on your named tunnel: stable` : 'Set up your named tunnel in Settings › Tunnels first') : 'A random trycloudflare.com address, new each start'}
                  onClick={() => set({ auth: v === 'quick' ? (auth === 'pin' ? 'pin' : 'email') : v })}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="muted small">{lan ? 'This Mac’s address on its network: devices on the same Wi-Fi only. A new link and PIN each start; it stops when Laki restarts or this Mac leaves the network.' : address === 'quick' ? 'Its address changes every time it starts: a bookmark stops working.' : 'Its address stays the same: a bookmark keeps working.'}</span>
          </div>
          {address === 'quick' && (
            <div className="field">
              <span>Sign in with</span>
              <div className="seg" role="radiogroup" aria-label="Sign in with">
                {AUTHS.map(([v, label]) => (
                  <button key={v} type="button" role="radio" aria-checked={auth === v} className={auth === v ? 'on' : ''} onClick={() => set({ auth: v })}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {dom && (
            <>
              <label>
                <span>
                  Name <span className="muted">· under {domain ?? 'your domain'} (Settings › Tunnels), with a PIN</span>
                </span>
                <input value={host} spellCheck={false} placeholder="laki" onChange={e => set({ host: e.target.value })} />
              </label>
              <p className="muted small">
                At https://{host.trim() || 'laki'}.{domain ?? 'your-domain'}, through your named tunnel's cloudflared. Laki can't set a Cloudflare sign-in for it, so the
                page asks for a PIN; for Cloudflare's email code too, add an Access policy in Cloudflare's dashboard (Zero Trust › Access controls › Applications ›
                Self-hosted).
              </p>
            </>
          )}
          {ts && (
            <p className="muted small">
              tailscale serve publishes it at https://&lt;this Mac&gt;.&lt;your tailnet&gt;.ts.net, for your tailnet's devices only; open it on your
              phone or another computer with Tailscale on (this Mac can't open its own). It needs Tailscale here, connected, and HTTPS certificates on
              for the tailnet (its admin console › DNS). On Linux, once: <code>sudo tailscale set --operator=$USER</code>.
            </p>
          )}
          {ts && (
            <>
              <Switch on={funnel} onChange={v => set({ funnel: v })} tip="tailscale funnel: anyone on the internet with the link reaches it, then the PIN">
                Funnel: on the internet, not just your tailnet (needs Funnel on for your tailnet; a PIN always)
              </Switch>
              <Switch on={pin} onChange={v => set({ tsPin: v })} disabled={funnel} tip={funnel ? 'Funnel always asks for a PIN' : 'The page asks for a PIN Laki shows here'}>
                Ask for a PIN as well
              </Switch>
            </>
          )}
          {pin ? (
            <>
            <div className="field">
              <span>
                Turn off without a device for <span className="muted">· anyone with the link: 2 hours at most; Never: one email or Tailscale only</span>
              </span>
              <div className="seg" role="radiogroup" aria-label="Turn off without a device for">
                {([1, 2, 4, 12, 24, 'never'] as const).map(n => (
                  <button key={n} type="button" role="radio" aria-checked={n === opts.idleOff} className={n === opts.idleOff ? 'on' : ''} onClick={() => set({ idleOff: n })}>
                    {n === 'never' ? 'Never' : `${n} h`}
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <span>
                Wrong PINs in a row <span className="muted">· a new PIN each start, shown here</span>
              </span>
              <div className="seg" role="radiogroup" aria-label="Wrong PINs in a row">
                {TRIES.map(n => (
                  <button key={n} type="button" role="radio" aria-checked={n === tries} className={n === tries ? 'on' : ''} onClick={() => set({ tries: n })}>
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <span>After wrong PINs</span>
              <div className="seg" role="radiogroup" aria-label="After wrong PINs">
                {([['wait', 'Wait'], ['stop', 'Stop remote access']] as const).map(([v, label]) => (
                  <button key={v} type="button" role="radio" aria-checked={opts.wrong === v} className={opts.wrong === v ? 'on' : ''} onClick={() => set({ wrong: v })}>
                    {label}
                  </button>
                ))}
              </div>
              <span className="muted small">
                {opts.wrong === 'stop' ? 'Remote access stops: anyone with the link can end it for you with wrong PINs.' : 'No PIN is taken for 1 minute, then 5, then 30; 20 wrong in a day stop it. Paired devices stay in.'}
              </span>
            </div>
            </>
          ) : ts ? null : (
          <>
          <label>
            <span>
              Email <span className="muted">· the only one let in (optional, but leave it out only if you must)</span>
            </span>
            <input value={mail} inputMode="email" autoComplete="email" spellCheck={false} placeholder="you@example.com" onChange={e => set({ mail: e.target.value })} />
          </label>
          {!open && !ok && <span className="field-err">One email address, like you@example.com</span>}
          {open && (
            <div className="remote-risk" role="alert">
              <b>No email: anyone who gets the link gets in.</b>
              <span className="small">
                There's no Cloudflare sign-in then: the link alone opens a shell on this Mac as you, with your files, keys, and agents. A link in a chat,
                a screenshot or a browser's history is enough. Prefer an email; if you go on, pick a short time and stop it when you're done.
              </span>
              <label>
                <span className="small">
                  Type <b>confirm</b> to start without an email
                </span>
                <input value={sure} spellCheck={false} autoComplete="off" autoCapitalize="off" placeholder="confirm" onChange={e => setSure(e.target.value)} />
              </label>
            </div>
          )}
          </>
          )}
          <div className="field">
            <span>For</span>
            <div className="seg" role="radiogroup" aria-label="For how long">
              {shown.map(h => (
                <button key={h} type="button" role="radio" aria-checked={h === forHours} className={h === forHours ? 'on' : ''} onClick={() => setHours(h)}>
                  {h ? `${h}h` : 'Forever'}
                </button>
              ))}
            </div>
          </div>
          <div className="row">
            <button type="submit" className={open ? 'danger' : 'primary'} disabled={!ok || busy}>
              {busy ? 'Starting…' : open ? 'Start without an email' : ts ? (funnel ? 'Start on the internet, with a PIN' : `Start on your tailnet${pin ? ', with a PIN' : ''}`) : pin ? 'Start with a PIN' : 'Start remote access'}
            </button>
          </div>
        </form>
      )}
      {err && <p className="field-err">{err}</p>}
      <Switch on={opts.level === 'answer'} onChange={v => set({ level: v ? 'answer' : 'full' })} className="switch-row" tip="A page with the link, and each device as it pairs (Devices below sets each one's own): it reads everything, answers asks, messages agents, starts new ones and sets reminders; no typing in a terminal, merge, ship, archive, delete or settings">
        <span className="switch-text">
          <span>Answer only</span>
          <span className="muted">The phone reads, answers and messages agents; the rest stays on this Mac</span>
        </span>
      </Switch>
      {/* D9: on its own while the Mac is locked: only at a stable address with a paired device (the daemon's lockWhy, the same rule) */}
      {(lockWhy => (
        <label className="switch-row">
          <select value={lockWhy ? 'manual' : opts.when} disabled={!!lockWhy && opts.when !== 'locked'} onChange={e => set({ when: e.target.value as RemoteOpts['when'] })}>
            <option value="manual">When I start it</option>
            <option value="locked" disabled={!!lockWhy}>While the Mac is locked</option>
          </select>
          <span className="switch-text">
            <span>Start it</span>
            <span className="muted">{lockWhy ? `While the Mac is locked: ${lockWhy}.` : 'While the Mac is locked: it starts as you lock it and stops a minute after you unlock (paired devices stay paired). Laki must be open; laki serve ignores it.'}</span>
          </span>
        </label>
      ))(opts.auth !== 'tailscale' && opts.auth !== 'domain' ? 'it needs a stable address: Tailscale or My domain' : !api.devices?.length ? 'no device is paired yet: open its link on your phone once' : '')}
      <label className="switch-row">
        <select value={opts.awake} onChange={e => set({ awake: e.target.value as RemoteOpts['awake'] })}>
          <option value="ac">On power</option>
          <option value="always">Always</option>
          <option value="off">Never</option>
        </select>
        <span className="switch-text">
          <span>Keep the Mac awake</span>
          <span className="muted">While remote access runs, so it stays reachable: plugged in (the usual), on battery too, or not at all. A closed lid still sleeps a MacBook without an external display.</span>
        </span>
      </label>
      {opts.hook && !(r ? r.open : open) && (
        // D4: never with anyone-with-the-link: whoever reads the push could open it
        <Switch on={opts.push} onChange={v => set({ push: v })} className="switch-row" tip="Phone pushes (Settings › Phone pushes) get the link as it starts or moves, and a word when it stops on its own or a new device joins. Never the PIN">
          <span className="switch-text">
            <span>Send the link to my phone</span>
            <span className="muted">
              {opts.hook === 'your paired phones'
                ? 'Through Web Push, to your paired phones.'
                : `Its address goes to ${opts.hook}${/(^|\.)ntfy\.sh$/.test(opts.hook) ? ', a third party: anyone who reads your topic sees the link (they still need the PIN or your email). A self-hosted ntfy keeps it yours (Telegram never gets it).' : ': whoever runs it sees the link.'}`}
            </span>
          </span>
        </Switch>
      )}
      {(!!api.devices?.length || (r ? !!(r.host || r.via) : ts || dom)) && (
        <div className="remote-devices">
          <h3>Devices</h3>
          <p className="muted small">
            At a stable address (Tailscale or My domain), a device that opened a link is paired: it gets in by itself, as long as remote access runs, until its
            time is up. Laki tells you here when a new one joins. A quick tunnel's link opens one tab instead.
          </p>
          <Switch on={opts.passkey} onChange={v => set({ passkey: v })} className="switch-row" tip="Just after pairing, the device is offered a passkey; then each time Laki opens there, and after the minutes below without use, it asks for Face ID, Touch ID or the device's code">
            <span className="switch-text">
              <span>Unlock with a passkey</span>
              <span className="muted">Face ID or Touch ID on the paired device, each time it opens Laki</span>
            </span>
          </Switch>
          {opts.passkey && (
            <>
              <Switch on={opts.pinBack} onChange={v => set({ pinBack: v })} className="switch-row" tip="A locked device can type remote access's PIN instead (wrong ones count as on the link's page)">
                <span className="switch-text">
                  <span>Allow the PIN instead</span>
                  <span className="muted">Use PIN instead, when remote access has a PIN</span>
                </span>
              </Switch>
              <div className="field">
                <span>Lock again after</span>
                <div className="seg" role="radiogroup" aria-label="Lock again after">
                  {[5, 15, 60, 0].map(m => (
                    <button key={m} type="button" role="radio" aria-checked={opts.idle === m} className={opts.idle === m ? 'on' : ''} onClick={() => set({ idle: m })}>
                      {m ? `${m} min` : 'Only on open'}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
          {api.devices?.map(d => (
            <div className="row" key={d.id}>
              <span>
                <b>{d.name}</b> <span className="muted small">· last seen {ends(d.seenAt)} · until {ends(d.until)}{d.level === 'answer' ? ' · answer only' : ''}</span>
              </span>
              <button onClick={() => api.level(d.id, d.level === 'answer' ? 'full' : 'answer').catch(fail)} title={d.level === 'answer' ? 'It may do anything from there again, as on the Mac (but what never goes over remote access)' : 'It reads, answers asks, messages agents and starts new ones; nothing else (no typing in a terminal, no merge, ship, archive or delete)'}>
                {d.level === 'answer' ? 'Give full access' : 'Answer only'}
              </button>
              <button onClick={() => api.revoke(d.id).catch(fail)} title="It's out at once, its connections closed">
                Revoke
              </button>
            </div>
          ))}
          <label>
            <span>A device stays in for</span>
            <select value={opts.days} onChange={e => set({ days: Number(e.target.value) })}>
              {DAYS.map(n => (
                <option key={n} value={n}>
                  {n === 1 ? '1 day' : `${n} days`}
                </option>
              ))}
            </select>
          </label>
          {!!api.devices?.length && (
            <div className="row">
              <button className="danger" onClick={() => api.revoke().catch(fail)}>
                {r ? 'Revoke all' : 'Forget devices'}
              </button>
            </div>
          )}
        </div>
      )}
      {(r ? !r.via : !ts) && (
      <div className="remote-tip">
        <p className="muted small">
          Won't start, or Cloudflare's sign-in won't let you in? Run this once in a terminal: it signs cloudflared in to your Cloudflare account (a browser
          page opens to pick one), which can fix it.
        </p>
        <div className="tunnel-code">
          <code>cloudflared tunnel login</code>
          <IconButton icon="copy" title="Copy the command" onClick={() => api.copy('cloudflared tunnel login')} />
        </div>
      </div>
      )}
      {api.log && <RemoteActivity load={api.log} key={r?.url ?? ''} />}
    </>
  )
}

// D9: Activity: what was done over remote access and its session's events, newest first (the daemon's remote-log.jsonl:
// the last 200; laki remote log prints them too)
function RemoteActivity({ load }: { load: NonNullable<RemoteApi['log']> }) {
  const [list, setList] = useState<Awaited<ReturnType<typeof load>> | null>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => void (open && load().then(setList, () => setList([]))), [open, load])
  return (
    <Group title="Activity" hint="What was done over remote access, from which device, and when it started, paired, unlocked, took a wrong PIN or stopped. Only on this Mac" act={<button type="button" onClick={() => (open ? load().then(setList, () => {}) : setOpen(true))}>{open ? 'Refresh' : 'Show'}</button>}>
      {open && (
        <div className="setting-box remote-log">
          {!list ? <Ghosts loading={3} /> : !list.length ? <p className="muted small">Nothing yet.</p> : list.map((e, i) => (
            <div key={i} className="remote-log-row small">
              <span className="muted mono">{new Date(e.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', ...hc() })}</span>
              {e.device && <b>{e.device}</b>}
              <span>{e.line}</span>
            </div>
          ))}
        </div>
      )}
    </Group>
  )
}

// Settings › Tunnels › Webhooks (inbound.ts): hooks a POST from outside (GitHub, Linear, a CI job) starts workflows and
// extensions by (on: webhook), each with its secret; Expose puts the server, and only it, on the internet
type HookRow = InHook & { local?: string; url?: string; last?: { at: number; code: number }; refused?: { at: number; code: number; why: string }; hour?: Record<string, number> /* R362: the last hour's, by reason */ } // last, refused: since the daemon started
type HookState = { port: number; via?: string; url?: string; down?: string; hooks: HookRow[] }
const HOOK_KINDS: [InHook['kind'], string][] = [['github', 'GitHub (X-Hub-Signature-256)'], ['linear', 'Linear (Linear-Signature)'], ['key', 'Anything else (X-Laki-Key or X-Laki-Signature)']]
export function WebhooksSection({ call, projects }: { call: Call; projects: { id: string; name: string }[] }) {
  const [st, setSt] = useState<HookState | null>(null)
  const [add, setAdd] = useState<{ name: string; kind: InHook['kind']; project: string; signed: boolean }>({ name: '', kind: 'github', project: '', signed: true })
  const [secret, setSecret] = useState<{ name: string; secret: string; signed?: boolean } | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const load = () => call<HookState>('hookList').then(setSt, e => setErr(String(e?.message ?? e)))
  useEffect(() => {
    void load()
    const t = setInterval(() => void load(), 4000) // its port comes after an add; a tunnel comes up or goes down on its own
    return () => clearInterval(t)
  }, [])
  const act = (f: () => Promise<unknown>) => (setBusy(true), setErr(''), f().then(load, e => setErr(String(e?.message ?? e))).finally(() => setBusy(false)))
  // a key hook not signed sends its secret in every request: on the internet only once you say so
  const expose = (on: boolean, via: string) =>
    act(() => call('hookExpose', { on, via }).catch(async (e: Error) => (/expose anyway/.test(e.message) && (await ask(e.message.replace(/: turn on.*/, '.'), { text: 'Anyone who sees one request can send their own. Signed only on each of them keeps the secret off the wire.', ok: 'Expose anyway', danger: true })) ? call('hookExpose', { on, via, unsigned: true }) : /expose anyway/.test(e.message) ? undefined : Promise.reject(e)))) // Cancel: left as it was
  const copy = (text: string) => void navigator.clipboard.writeText(text).catch(e => setErr(`Not copied: ${e?.message ?? e}`))
  // an X-Laki-Key hook's Signed only (inbound.ts): its X-Laki-Key alone refused. The list read again first (the poll's
  // may be 4 s old: a hook added or removed since stays so), written as settings keep it (no local, url)
  const signOnly = (name: string, on: boolean) =>
    act(async () => {
      const now = await call<HookState>('hookList')
      await call('settingsSet', { inHooks: now.hooks.map(({ local: _l, url: _u, ...h }) => (h.name === name ? { ...h, signed: on || undefined } : h)) })
    })
  return (
    <Group title="Webhooks" hint="A POST from GitHub, Linear, a CI job or anything else starts the workflows and extensions on: webhook, its request as event.body. Each request is checked against its hook's secret">
      <div className="setting-box">
        {st?.hooks.map(h => (
          <div key={h.name} className="switch-row in-order">
            <Says title={`${h.name} · ${HOOK_KINDS.find(k => k[0] === h.kind)?.[1] ?? h.kind}`} hint={h.url ?? h.local ?? 'starting…'} />
            <span className="grow" />
            {h.last && (r => <span className={`small${r ? ' warn-soft' : ''}`} title={r ? 'Its last request was refused' : 'Its last request'}>{`${h.last!.code}${r ? ` ${r.why}` : ''} · ${ago(h.last!.at)}`}</span>)(h.refused?.at === h.last.at ? h.refused : undefined)}
            {h.hour && <span className="small warn-soft">{`${Object.values(h.hour).reduce((a, n) => a + n, 0)} refused in the last hour: ${Object.entries(h.hour).map(([why, n]) => `${n} ${why === 'too many' ? 'over 60 a minute' : why}`).join(', ')}`}</span>}
            {h.kind === 'key' && (
              <>
                {!h.signed && <span className="muted small">Its key goes in every request</span>}
                <label className="small" title="Refuse X-Laki-Key alone: each request needs X-Laki-Timestamp and X-Laki-Signature (sha256= HMAC-SHA256 of the timestamp, a dot and the body)">
                  <input type="checkbox" checked={!!h.signed} disabled={busy} onChange={e => signOnly(h.name, e.target.checked)} /> Signed only
                </label>
              </>
            )}
            {(h.url ?? h.local) && <IconButton icon="copy" title="Copy its URL" onClick={() => copy(h.url ?? h.local!)} />}
            <button type="button" className="link small" onClick={() => void call<{ secret: string }>('hookSecret', { name: h.name }).then(r => copy(r.secret), e => setErr(String(e?.message ?? e)))}>
              Copy secret
            </button>
            <IconButton icon="trash" title="Remove it" onClick={() => act(() => call('hookRm', { name: h.name }))} />
          </div>
        ))}
        <div className="switch-row in-order">
          <input value={add.name} placeholder="a name: deploys" aria-label="Webhook name" spellCheck={false} onChange={e => setAdd({ ...add, name: e.target.value })} />
          <select value={add.kind} aria-label="Who sends it" onChange={e => setAdd({ ...add, kind: e.target.value as InHook['kind'] })}>
            {HOOK_KINDS.map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <select value={add.project} aria-label="Its project" onChange={e => setAdd({ ...add, project: e.target.value })}>
            <option value="">No project</option>
            {projects.map(p => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {add.kind === 'key' && (
            <label className="small" title="Refuse X-Laki-Key alone: each request is signed with the secret, which never travels">
              <input type="checkbox" checked={add.signed} onChange={e => setAdd({ ...add, signed: e.target.checked })} /> Signed only
            </label>
          )}
          {/* a new 'Anything else' hook is signed unless unticked (hookAdd's own default too) */}
          <button type="button" disabled={busy || !add.name.trim()} onClick={() => (signed => act(() => call<{ name: string; secret: string }>('hookAdd', { name: add.name, kind: add.kind, ...(add.project && { project: add.project }), ...(add.kind === 'key' && { signed }) }).then(r => (setSecret({ ...r, signed }), setAdd({ ...add, name: '' })))))(add.kind === 'key' && add.signed)}>
            Add
          </button>
        </div>
        {secret && (
          <p className="muted small">
            {secret.name}'s secret (GitHub: the webhook's Secret; Linear: its signing secret; else send it as X-Laki-Key, or sign with it: X-Laki-Signature): <code>{secret.secret}</code>{' '}
            <button type="button" className="link small" onClick={() => copy(secret.secret)}>
              Copy
            </button>
          </p>
        )}
        {secret?.signed &&
          (ex => (
            <>
              <p className="muted small">
                A signed request to {secret.name}, with curl and openssl:{' '}
                <button type="button" className="link small" onClick={() => copy(ex)}>
                  Copy
                </button>
              </p>
              <pre className="mono small">{ex}</pre>
            </>
          ))(hookCurl((h => h?.url ?? h?.local)(st?.hooks.find(h => h.name === secret.name)) ?? `<its URL>`, secret.secret))}
        {!!st?.hooks.length && (
          <Switch className="switch-row" on={!!st.via} onChange={on => expose(on, st.via ?? 'cloudflared')}>
            <Says title="Expose to the internet" hint={st.url ? `${st.url} · a quick tunnel's address changes when it starts again (a restart): paste the new one where the hooks are sent` : st.down ? `down: ${st.down}` : 'A Cloudflare quick tunnel to the webhook server only (never Laki itself), so GitHub or Linear can reach it'} />
          </Switch>
        )}
        {!!st?.hooks.length && !st.via && (
          <button type="button" className="link small" disabled={busy} onClick={() => expose(true, 'tailscale')}>
            Expose with Tailscale Funnel instead
          </button>
        )}
        {err && <p className="warn small">{err}</p>}
      </div>
    </Group>
  )
}

// Settings › Security: key files keychain.ts keySweep couldn't move into the Keychain (view.secretsLeft): each one's file
// and why, never its value; Try again sweeps once more (keySweep)
export function KeysLeft({ left, call }: { left: KeyLeft[]; call?: Call }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const again = () => call && (setBusy(true), setErr(''), call('keySweep', {}).then(r => r.left.length && setErr(`Still in plain text: ${r.left.map(k => `${k.file} (${k.why})`).join(', ')}`), (e: Error) => setErr(e.message)).finally(() => setBusy(false)))
  return (
    <Group title="Keys in plain text" hint="Laki keeps its keys in the Keychain; these are still files in its data folder, readable by any program of yours.">
      <div className="setting-box">
        {left.map(k => (
          <p key={k.name} className="warn small">
            <span className="mono">{k.file}</span>: {k.why}
          </p>
        ))}
        {call && (
          <button type="button" disabled={busy} onClick={again}>
            {busy ? 'Trying…' : 'Try again'}
          </button>
        )}
        {err && <p className="warn small">{err}</p>}
      </div>
    </Group>
  )
}

// Settings › Security › With Laki closed (keychain.ts setHeadless, settings.allowHeadless): the Keychain's secrets a
// daemon with no window may read (an overnight schedule's, Telegram's), kept unlocked in the Keychain then. Names only
// (the view's secretsHeld, secretsLocked); none while Laki keeps them in files (those never lock)
export function HeadlessSecrets({ held, locked, allow, project, onAllow, confirm }: { held: string[]; locked: string[]; allow: string[]; project: (id: string) => string; onAllow: (names: string[]) => void; confirm?: (names: string[]) => Promise<unknown> /* Touch ID on: the call, its prompt */ }) {
  const names = [...new Set([...held, ...locked, ...allow])].sort()
  if (!names.length) return null
  return (
    <Group title="With Laki closed" hint="Laki's window locks the secrets it keeps in the Keychain, so a scheduled task waits for them until you open it, and Telegram goes without them (Laki says so when you open it). Turn one on to keep it readable then.">
      <div className="setting-box">
        {names.map(n => (
          <Switch key={n} className="switch-row" on={allow.includes(n)} onChange={v => void headlessToggle(n, v, allow, { confirm, set: onAllow, ask: () => ask(`Keep ${secretLabel(n, project)} readable with Laki closed?`, { text: "It stays unlocked in the Keychain while Laki's window is closed, where any program you run, an agent's command too, can read it.", ok: 'Keep it readable', danger: true }) })}>
            <Says title={secretLabel(n, project)} hint={locked.includes(n) ? "Locked now: Laki's window unlocks it" : undefined} />
          </Switch>
        ))}
      </div>
      <p className="muted small">On: kept unlocked in the Keychain, where any program you run, an agent's command too, can read it.</p>
    </Group>
  )
}

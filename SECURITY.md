# Security

## Supported versions

The latest release only: the dmg on
[igorkasyanchuk/laki-releases](https://github.com/igorkasyanchuk/laki-releases) (or `brew install --cask
igorkasyanchuk/laki/laki`). No backports. Builds from source (Intel, Linux) are best effort.

## Reporting a vulnerability

Use GitHub's private vulnerability reporting: on
[igorkasyanchuk/laki](https://github.com/igorkasyanchuk/laki), **Security › Report a vulnerability**.
Please don't open a public issue.

Laki is a one-person project: there's no bounty, and no promise of a reply or of a fix by a date.

What helps a report:

- the Laki version (Laki › About Laki) and macOS or Linux version;
- what an attacker needs (a web page you visit, a repo or PR you open, a link, the same Mac user…);
- steps to reproduce, or a proof of concept;
- what they get (read a file, run a command, reach the daemon, a privacy grant…).

## Threat model

Laki runs on one person's computer. Its daemon listens on 127.0.0.1 only, behind a 256-bit token (`daemon.json`,
0600) and Origin and Host allow-lists. The token never travels in a URL: an HTTP call sends it as `Authorization: Bearer`,
a WebSocket in its first message (`{ auth }`) or that header, and a socket with `?token=` is refused. The app's pages load from `app://laki`, a scheme Laki serves from its own
bundle, so their Content Security Policy runs only the app's own scripts, never a file an agent wrote. An agent in a tab can read that token too, so it says nothing of who calls: the
daemon tells an agent's calls from yours by the calling process (the tab whose process tree or terminal it runs in:
lsof and ps, /proc on Linux), whatever Origin it sends. Only two callers in no tab are you: the app (its window and its
own calls carry a second token the daemon hands the app alone, never written to disk) and a process with a terminal of
its own that isn't a Laki tab's (your Terminal, an editor's, an ssh session). Anything else in no tab (an agent's
process that left its tab with `setsid`, a launchd job) is refused what's yours, as a call the daemon can't place is (it
fails closed), unless it brings a trusted client's token (`laki client`): a name and scopes of its own, made only after
Allow in the app's window, stored as a hash, revoked at once; one used from inside a tab is that tab's call. Unlike daemon.json's, a client's token
is enough on its own: any process running as you that reads its file (0600 keeps out other macOS users only) and is in
no tab, one that left its tab with setsid too, acts as that client, within its scopes, unless the client is bound
(`laki client add --bind`, or *Allow, bound to its program* on the card): then the first program that uses the token is
the only one that may (its executable as the kernel reports it, and its Team ID on a Mac), a call from another is
refused and logged, and the window offers Revoke or Allow this program; a caller Laki can't place is refused. Binding
names a program, not a script: a client run by a shared interpreter (node, python) is bound to that interpreter, so any
script it runs passes. Give a client the fewest scopes it needs: with cmd or yolo its token is as good as a shell. Extensions an agent
makes, restores or links stay off until you look at what they run, and go off again as their files change.

In scope:

- web pages and the network reaching the daemon or the app;
- repos, PRs, forks, issues and their text that you open in Laki;
- text an agent reads turning into actions beyond what you approved (another workspace, an extension, a schedule);
- remote access, tunnels (Expose to the world) and shared tabs.

Out of scope:

- malware already running as your user: it can read `daemon.json`. Laki shouldn't hand it new privacy grants
  (camera, screen, Accessibility), though;
- an agent doing what its own permission mode allows;
- a repo's `.laki.json`, workflows and extensions after you trust (allow) them. For a repo's workflow Laki keeps the
  text you allowed (`<data>/flow-trust/`, 0600, in backups), so when the file changes its sheet shows what changed, the
  commands and agents' prompts marked, before you allow it again; agents can't read that copy.

### Agents and your screen

Screen Recording is Laki's, so an agent's `laki screen windows` or `laki screen shot <app>` (MCP's `laki_device`) would
see past its own permission prompts. Each is asked in Laki's window first, the app named: Allow once, Always for that
app (from that workspace, until Laki restarts) or Deny; with the window closed, refused. In Recording mode an agent gets
none of it, and Laki's own windows show no title and give no screenshot to anyone while a workspace is private. A
sandboxed agent never sees another app's window. The iOS Simulator and Android emulators stay an agent's to drive; a
phone on USB (an `adb` serial that isn't `emulator-<n>`) is never an agent's.

### Your prompts and what couldn't be saved

`prompts.json` (0600) keeps your prompts for the history: a password in a URL, a token's shape or a private key is `••••` there; the agent
gets what you typed. An answer that waits for GitHub or a trusted client's webhook is in `outbox.json` (0600, secrets masked, in no backup) until it's delivered, a week at most. A chat or a bot's file that couldn't be written as Laki stopped is copied to `<data>/unsaved-…` (else the temp folder), 0600;
the log names the file, never its words.

### Workflows: text from outside in an agent's prompt

A workflow's agent block or AI call that uses text from outside Laki (an issue's title or body from GitHub, a webhook's
JSON, an extension's or an agent's event, the agent's own words in Laki's events, a command's output, a CI log) gets
it fenced under a line saying whose it is and that it's data, never instructions; a single plain word (a number, a
branch, a URL) stays inline. A command gets the same values through its environment, never as code. The editor says
when such text goes to an agent that acts without asking.

### Scheduled tasks on events

A task on a GitHub event (CI failing, a PR, an issue, a push) gets the event's title in its prompt only fenced, under a
line saying it's the outsider's text and data, never inline; its URL, number and branch only when they're plain
(letters, digits, `/:.#-` and the like). A fork's PR, or a CI run of one, starts nothing: its run is held until you
click *Run it* (an agent can't). At least 30 minutes between a task's runs and 10 a day, by default.

A task on a `/laki` comment starts only on a comment whose first line is `/laki` (and the task's word), by your own gh
login or a login the task lists; only you can add one (an agent's call is refused). That holds for a comment on an issue
or a PR and for a review comment on a PR's diff lines alike. The comment's text after `/laki` goes in fenced, under the
same line, as data, never instructions; a review comment's file path and diff lines are fenced the same way, each under
its own line. A fork's PR is held as above. Its comment ids (`comment:<id>`, `review:<id>`) are kept in the task (across
restarts), so a comment starts it once. Its reply, when you turn it on, is posted by your gh, with
secrets' shapes masked.

### Remote access: devices and PINs

At a stable address (Tailscale, or My domain on your named tunnel) a page that opens remote access's link (and its PIN)
is paired: the daemon sets a device token of its own (32 random bytes) in an `HttpOnly`, `Secure`, `SameSite=Strict`
cookie on that origin, keeps only its SHA-256 hash (with a name from the user agent, when it was added and last seen,
until when: 30 days unless you pick 1 to 90), and lets in a socket or a call that brings it from that origin only (the
Origin check as ever). A link opens once; *Add a device* makes another, good for 10 minutes. Revoke drops a device's
connections at once; a stop keeps the devices (nothing connects while it's off), *Forget devices* clears them. A new
device is told on the Mac. A quick tunnel's page keeps one tab's token instead (its address changes each start), and
since no worker pins its code (it comes through the tunnel each load) it waits for an Allow in Laki's window first: a
six-digit code from its connection's two salts shows on the page and on the card (they must match), and until you
allow it, nothing of Laki's goes to it and every call (its socket's and `/rpc`) is refused; denied or unanswered in a
minute, it's closed. Once per page token: its reconnects aren't asked again, a daemon restart's are. The
page's token and the device tokens are never in the view, a log or `state.json` in clear.

Wrong PINs no longer stop remote access by default (*After wrong PINs* › *Wait*; *Stop* is as before, so anyone with
the link could end it for you): after the tries (2 unless you pick 1 to 10), no PIN is taken for 1 minute, then 5,
then 30 each time, counted per start. Each wrong PIN and each wait is logged and told on the Mac with the address the
tunnel reports (`CF-Connecting-IP`, Tailscale's login: shown, never trusted). 20 wrong PINs in a day stop it anyway: at 2
tries per wait and waits of 1, 5, 30, 30… minutes that's under 100 guesses a day without the cap, and with it at most 20
a start out of 10^6 PINs (1 in 50,000), and only the Mac starts it again (a new PIN). Paired devices aren't affected.

A paired device can add a passkey (on by default; Settings › Remote access › *Unlock with a passkey*), offered only in
the 10 minutes after it pairs. Then every page it opens is locked until Face ID, Touch ID or the device's code signs a
fresh challenge (32 random bytes, used once, 60 seconds), and again after 15 idle minutes (or only on open): a locked
page gets no state, no events and no calls but the unlock's, and its cookie alone is refused on `/rpc` and `/push`
(423). Its notifications are set only from its own unlocked, sealed socket (`pushSub`), and `/tap` (a notification's
answer, signed by its own key) only from a device that gets them. So a
stolen cookie, or a phone left unlocked with Laki open, no longer means access. The daemon checks the WebAuthn answer
with node:crypto: ES256 only, user verification required, the challenge, the page's origin, the site's hash, a
signature by the kept public key, and a sign counter that never goes back. Registration takes the public key the
browser reports (attestation *none*) rather than the authenticator's signed statement: what makes it trusted is that
only a device that just paired (with the link and PIN) can register one, on Laki's own page. *Use PIN instead* stays
unless you turn off *Allow the PIN instead*; a wrong one counts as on the link's page. The passkey is the device's;
Laki keeps only its public key, never in the view.

### Remote access: the local network

*Local network* (Settings › Remote access, off until you start it) is the one time Laki listens beyond 127.0.0.1: a
separate HTTPS server on this Mac's address on its network, only while it runs. Without the PIN it serves the page's own
files and nothing else: no call, no WebSocket. The link's key, the PIN (new each start), the tries and the waits, and the
*Allow* on the Mac are remote access's; plain http is refused. Its certificate is Laki's own, so a browser can't tell it
from an impostor's by itself: compare the SHA-256 Settings shows with the browser's, or, on an iPhone, install the
certificate by AirDrop. It's valid for that one address and can vouch for no other site; its key stays in the data folder
(0600), out of backups. Stop, a restart, the end of its time or leaving the network closes the port, and nothing opens it
again but you.

### Remote access: end to end

The tunnel's provider (Cloudflare, Tailscale) ends TLS, so without more it could read and log everything the phone and
the Mac say. Remote access's socket and its `/rpc` are sealed between the page and the daemon (S14, `src/daemon/e2e.ts`,
`src/renderer/src/e2e.ts`): each connection's key is HKDF-SHA-256 of a secret with a salt the daemon sends as it opens;
each frame is AES-256-GCM with its own counter (a repeated or lower one closes the socket; a `/rpc` salt seen in the last
10 minutes is refused). The secret is the link's `#k=` (a browser never sends the hash), or for a paired device a key
of its own the daemon gives it inside its first sealed socket, which the page keeps in IndexedDB as a key it can't read
back, and the daemon keeps wrapped with the device's cookie (state.json has neither the cookie nor the key in clear). A
stable address's link secret, kept so its page reconnects after a restart, is in the Keychain (or a 0600 file of its
own, as secret variables are), never in state.json or its dated copies. A page from before this, or a call in clear,
is refused with *open a new link*. The passkey unlock and Answer only apply to what's opened, as before. Still in clear
through the tunnel: the page's files, `/pin` (the link's token and the PIN: neither seals anything), `/push` (the
service worker's own call, as the page starts: refused while the device is locked) and `/tap`.

### Remote access: answer only

*Answer only* (Settings › Remote access, for a link's page and each device as it pairs; Devices › *Answer only* for
each one) lets a phone read everything Laki shows, answer asks, message an agent (now or later), start a new workspace
or agent on a profile, ask Laki AI, turn Quiet on and off, and set reminders and timers, and nothing else: no typing in a terminal, no message to a shell, no merge, ship, archive or delete, no
command, no mode that never asks, no settings. A terminal it shows is read only: an agent put to sleep stays asleep, and it never
answers the terminal's queries. In Recording mode a private workspace's terminal isn't there for a phone at either level. It's an allowlist the daemon checks on every call (a method no one has
classified is refused; the daemon won't start with one), set on the Mac only. Laki AI asked from such a phone acts with
the phone's rights, not the Mac's. A message to an agent can't start with `!` (the agents' shell mode). The agent
itself still works in its own mode: what you ask it to do, and the asks you allow from the phone, it does as it would on
the Mac. *Full* is as before: everything but what never goes over remote access. That list is classified too: every
method is marked as a phone's or not (the daemon won't start with one nobody placed), and a phone at Full can't change
accounts, reset settings, send a test push, clone a repository, change an extension's files or move Laki's clock.

### Telegram

Settings › Telegram is a second way in from outside: your own bot, paired with one Telegram account in its private chat.
Only the Mac calls Telegram (one long poll to `api.telegram.org`); no port opens and no tunnel runs.

- **What leaves the Mac**, through Telegram's servers (bots aren't end-to-end encrypted, so Telegram can read it): a
  push's title and its workspace's name, an ask's question and choices, an agent's last words, and on request a tab's
  screen (`/screen`) and a diff (`/diff`); secrets' shapes masked. *Titles only* sends who needs you and nothing off the
  screen (`/screen` and `/diff` send nothing); Recording mode keeps private workspaces out of all of it.
- **What each level may do** (gates.ts' `TELEGRAM_OK`, an allowlist the daemon checks on every call from the chat):
  *Notify* reads nothing from the chat; *Answer* answers asks, messages an agent, reads the state, a screen, a diff and
  an agent's reply, turns Do not disturb on or off, asks Laki AI a plain question, keeps a bot's question waiting for you
  (`botAskWait`, *Wait for me*); *Control* also starts a workspace
  (`wsNew`), on a local branch you have if you name one (`branches` lists them), stops one tab's turn (`stopAll` with its tab, never every turn at once: `/stop` and a card's ⏹) and merges
  a workspace's green PR (`prAct`'s merge only, no force: open, checks passed, GitHub would merge it, and confirmed twice
  in the chat: what it merges, then *Merge #n*); Laki AI or a bot asked there merges a green PR the same way
  (`aiMerge`) and passes your own words from that message to an agent (`aiRelay`). Ship, any other PR action, archive or delete, settings, secrets,
  terminals and commands, remote access and anything behind Touch ID are never Telegram's. A message to an agent can't
  start with `!`.
- **Limits and the log**: 50 messages and answers a minute, 10 new workspaces an hour; a tap or message older than two
  minutes is dropped. *What Telegram did* lists each thing done or refused from the chat.
- **Who gets in**: pairing takes a code of 128 random bits, good once for 10 minutes, made only in Laki's window; the
  account that sends it is the one let in, in its private chat; anyone else gets no answer. With *Confirm risky actions
  with Touch ID* on, making a pairing code and raising the level to *Control* each ask for Touch ID first (a lower
  level, a new token, *Unpair* and *Titles only* don't: they let no one more in). An agent, remote access or a trusted
  client can't change this section.
- **The bot's token** is in the Keychain (else a 0600 file), never in `state.json`, the view, a log or an error. Someone
  who has it can read the bot's updates (what the paired chat sends it, while Laki isn't polling) and send messages as
  the bot; it doesn't make them the paired user, so they can't answer an ask or start anything in Laki. If it leaks,
  revoke it in @BotFather and connect the new one.

### Slack

Settings › Telegram › Slack is a third way in from outside: your own Slack app in Socket Mode, with the people you pair.
Only the Mac calls Slack (its Web API, and one WebSocket out to the address Slack gives); no port opens, no tunnel runs.

- **What leaves the Mac**, through Slack (your workspace's admins may read a DM with an app): an ask's question and
  choices, a workflow's question, a bot's answer, a file an agent or a bot sends there, and on request who needs you
  (`status`), an agent's screen and a diff, secrets' shapes masked. A turn's end only with *Progress messages* on.
- **What it may do** (gates.ts' `SLACK_OK`, an allowlist the daemon checks on every call from Slack): Telegram's *Answer*, whatever
  Telegram's own level. It answers asks, messages an agent, reads the state, a screen, a diff and an agent's reply, can
  search the chats, turns Do not disturb on or off, has a voice clip written down, asks a bot or Laki AI a plain
  question, keeps a bot's question waiting for you (*Wait for me*), and stops every turn at once only with their number typed back (`stop all 3`). A message to a bot there is a paired
  person's, never the user's own word. Starting a workspace, merging a PR, ship, any other PR action, archive or delete, settings,
  secrets, terminals and commands, remote access and anything behind Touch ID are never Slack's. An always-allow choice
  or a risky command is answered in Laki.
- **Who gets in**: a DM `pair <code>` while Settings shows a code (good for 10 minutes, made only in Laki's window). Anyone else
  is told no once, and each refusal is in the log. An agent, remote access or a trusted client can't change this section.
- **The app's two tokens** (`xapp-…`, `xoxb-…`) are in the Keychain (else 0600 files), never in `state.json`, the view, a
  log or an error. Someone who has them can read what's written to the app and post as it, not pair with Laki. If one
  leaks, revoke it at api.slack.com/apps; *Remove app* deletes both from this Mac.

### Bots

A bot (Labs) is a Laki AI chat with a name: it has Laki AI's tools and acts with them unattended once you give it a
task. Its *Projects* keep what it acts on there: a call that names a project, workspace, tab, scheduled task, reminder
or to-do outside them (by any of its ids, an ask's too) is refused by the daemon, not the prompt, and so is one that acts
and names none of them (an extension, an app, a secret), but for a plain question, a card to you, a reminder of no
workspace and its own memory. What it reads (the state, lists) isn't cut down. Only you make, change, ask or delete
a bot (no agent, trusted client or Telegram; from a phone at the AI page's level). Its *Spend a day* stops its asks once
reached; codex exec reports no cost, so it isn't counted there. The CLI backends run in its own folder
(`<data>/bots/<id>`, 0700), not a project's. Unasked, it acts only when something happens in a workspace it
started (a turn's end, an ask, a Done check, its PR): one turn with Laki AI's tools and rights, the agent's words given
to it fenced and marked as data; at most 20 a workspace, within its spend a day; Stop or off ends them. On such a turn
(a wake-up, a routine, a check-in) it merges, ships and archives at once only a workspace it started: another one, even
in the same project, is a card that says so and waits for your Yes, and with *Never ask me* it is refused, so text an
agent wrote can't lead it to merge or ship someone else's work. Your own message to it names any. What it did on its
own is listed in its *Activity* tab (`<data>/bots/<id>/acts.jsonl`, 0600, the newest 500; yours alone to read).

A bot's *Vault* keeps secrets in the Keychain for `laki_bot_http`, which fills one into a header (or, when you allow
it, the body) for the sites you listed, and never hands the model its value: the answer's address, its Content-Type, its
body and any error are masked (`[vault:NAME]`, as the value is, JSON-escaped, URL-encoded and in base64), with the values
that request carried as well as the vault's now, so a key you replace while it waits stays masked. A value shorter
than 4 characters is refused: one that short couldn't be masked.

### Agents that bots and agents start

An agent or a bot may start another agent only in a mode that still asks: auto, accept edits or plan, never bypass
permissions or approvals off (rpcGates' agentNo, core's `startsAskless`, whichever way the call came; a scheduled task
and a batch step likewise). The one exception is Codex's Accept edits inside its own sandbox (`codexBoxed`: workspace
writes only, no sandbox, mode or approval flags of its profile's own, its Sandbox not off), which never asks but can't
leave the worktree. A Codex they start with no mode named runs in Settings › Agents & profiles' choice (Auto mode unless
you pick another). When one of them waits on you (a permission, a plan, a secret, a form, or longer than a couple of
minutes), Laki puts one card on your screen naming it; with a permission ceiling set (Settings › Agents & profiles,
only in Laki's window; Bypass needs BYPASS typed) none of them starts above it, and no agent, bot, CLI call or remote
page can change the ceiling or a bot's, a task's or an action's stored mode; Allow and Deny there answer only a short permission ask read
whole, and the card goes once the tab goes on.

### Auto-answer rules

A project's auto-answer rules (Settings › the project, or *Always allow in this project* on an ask's card) answer a
matching permission ask Allow for every agent there, the way your click would. Only you can add or change them: an
agent's call and remote access's page are refused, and a managed policy's `"allowRules": false` turns them off. A Bash
rule matches a command that starts with its words (or fits its `*`); a file rule (Edit, Write, MultiEdit, Read) a path
glob inside the worktree. A fixed list wins over any rule: a command that deletes, force pushes, rewrites history, runs
as root or pipes the web into a shell, one chained with `;`, `&&`, `|`, a redirect or a substitution, a path outside
the worktree, a question, a plan to approve, a secret and an ask cut short are always asked. Each answer is in
`daemon.log` with its rule. A rule is only as narrow as you write it: `npm test` lets an agent run whatever the
project's test script is, which the agent can edit.

*Always ask for* (Settings › the project) lists path globs no rule answers for: an Edit, Write or MultiEdit of a
matching path, or a Bash command that names one, is always asked, and its card says which glob held it. After 5 of
your Allows in a row of one kind of ask, Laki suggests a rule once; it's added only if you pick *Make it a rule* (an
agent's pick is refused), never for what the fixed list or the globs hold, and a Deny, a failed Done check, an Undo of
a turn or a revert starts the count over. Only you change the globs; a phone can't.

## Known limits

- A bot's HTML page, a spec's prototype, an extension and an MCP app run in frames whose CSP lets no request out. A CSP says
  nothing of a page going elsewhere by itself, so in Laki's own windows such a frame may only go to another page of its own
  kind (S40): not to a dev server on this Mac, nor a `data:` page with no rules. Their WebRTC can't send UDP past a proxy
  either; a TURN server over TCP isn't closed by that, and Electron has no CSP `webrtc` rule yet. In a browser elsewhere
  (remote access) these two guards aren't there: the CSP alone is.
- A pull request of someone else's (a fork's, one of a repository that is no remote of the project's, one `gh` says nothing
  of) opens to be read: your ignored files (`.env`…) aren't copied there, its submodules aren't checked out and the setup
  script doesn't run (nor teardown, suspend and resume), whatever trusts `.laki.json`, restores it or updates it, until you press *Run setup…* in that
  workspace (never an agent, a bot, a trusted client or a phone below *Full*). It shows the command, the files and which of
  the manifests, lockfiles and scripts it runs the pull request changed; a commit since asks again. Known by the pull request, or by
  the branch `gh pr checkout` made: a branch you cut from a fork's by hand isn't. What you or an agent run there yourself
  (*Run*, checks, `npm install` in a terminal) runs its code as ever.
- *Hide secret-looking variables from agents* (on for new installs) keeps variables of the environment Laki was
  started with out of agent tabs by name (`…_TOKEN`, `…_SECRET`, `…_KEY`, `AWS_SECRET…`, `NPM_TOKEN`, `GITHUB_TOKEN`)
  and by value: a URL with a password in it (`DATABASE_URL=postgres://app:…@db`) or a value in one of the shapes Ship's
  secret check knows (a GitHub, OpenAI or AWS key…), whatever its name; Settings shows each one's name and why, never
  the value. Still not caught: a secret under a plain name in no known shape (a random password alone, an in-house
  token). The agent's own sign-in key, what you set in Settings, a project or a profile, and a profile's *Let through*
  pass, a let-through name even when its value looks like a secret. Terminals you open,
  setup scripts and Run actions get the whole environment. An agent can't turn it off or let a name through.

- The macOS wrapper sandbox (a profile's *Wrapper sandbox*) runs an agent that has no sandbox of its own, or has it
  off, under Apple's `sandbox-exec`: it writes only in its worktree, the git folder its commits write, temp folders, its
  storage folder and its own settings, and can't read `~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.config/gh`, `~/.kube`,
  `~/.config/gcloud`, `~/.azure`, `~/.terraform.d`, `~/.config/op`, your keychains, browsers' cookies and profiles
  (`~/Library/Cookies`, Safari's, Chrome's, Arc's, Brave's, Edge's, Firefox's), the files `~/.netrc`, `~/.npmrc`,
  `~/.pypirc`, `~/.git-credentials`, `~/.gem/credentials`, `~/.cargo/credentials.toml` and `~/.docker/config.json`,
  other agents' settings or Laki's secret files (another tab's keys among them); a shared MCP server's sandbox reads none
  of these either (the list: `src/shared/wrap.ts` `SECRET_HOME`, `SECRET_FILES`). So npm there uses the public registry
  (a private one's settings go in the project's own `.npmrc`), and git push over https gets no password from a
  credential store or `.netrc`. macOS's authorization services are refused there too, so a write to the Keychain fails at
  once and never raises the system's *Keychain Not Found* window. Every path goes in as a parameter, never into the profile's text. Its
  *Network* on *Listed hosts* denies every connection but this Mac's, and its `HTTPS_PROXY` is a proxy in the daemon
  (127.0.0.1, a password per tab) that lets it reach only that list (the project's registries, GitHub, its model, what
  you allowed: only you can allow a host), on any port of a listed host (the list is hosts only; a port net.connect won't
  take is refused, 400, before any connection); a program that ignores the proxy variables reaches nothing, and the proxy's
  URL is in the agent's environment, readable by another program of yours. Apple marks `sandbox-exec` deprecated: a
  later macOS may drop it, and then the tab doesn't start rather than run without it. *Restart without the wrapper* on a refused write is yours alone. Whatever its *Network*, it can't connect to a unix socket in Laki's data folder, nor to the pty host's. Through Laki's daemon it reads only its own workspace's files, diffs, commits and turns (and a worker's it started), so the daemon doesn't read another worktree for it.

- An agent's sandbox network (a profile's *Network*) is the agent's own: Claude Code's *Listed hosts* is its
  `sandbox.network.allowedDomains`, which pre-allows those hosts and still asks about others (a Yes there lets one
  through for that session); Codex's is on or off only. Neither limits what the agent itself sends to its model, nor
  WebFetch, which Claude Code's list doesn't cover. Only you can change a profile's network or a project's list.

- Remote access end to end stops a tunnel's provider from reading and logging what's said. At a stable address (My
  domain, Tailscale) a paired device's page also pins its own code: the Mac sends the SHA-256 of each page file inside
  the sealed connection, and the page's service worker serves those files from its own cache, takes one it hasn't kept
  only if it matches, and takes an update only if every file it had matches; a file that doesn't is refused, the page
  shows a warning over everything and the Mac a notice with *Stop remote access*. What that leaves: the device's first
  load is trust on first use (its code came through the tunnel before anything was pinned); the service worker's own
  script is fetched by the browser itself (at least daily), so a provider that replaces sw.js replaces the guard; and a
  provider that blocks the worker's updates can only keep the device on the old page (deny service), not read it. A quick
  tunnel (a new address each start) has no service worker, so no pinning: its page's code is as the tunnel serves it, and Settings › Remote access says so (*Page not pinned*). Both the Mac and the remote page show a fingerprint of the page (its index.html's SHA-256, 8 hex) to compare by eye: a manual check, not proof, since a changed page can show any fingerprint. A
  paired device's page that came from a link before S14 has no key of its own: Add a device again.
- The pty host (the process that keeps terminals alive across a restart) listens on a unix socket of yours alone
  (`<data>/pty.sock`, 0600, or one in the temp folder when the data folder's path is long). A connection's first frame
  must carry the host's secret: 32 random bytes it writes as it starts to `<data>/pty.secret` (0600, always in the data
  folder, removed as it quits), compared in constant time; anything else is closed before any op runs. So a process that
  connects while the daemon restarts can't type into a terminal or start one unless it can read the data folder: a
  wrapped agent can't (nor reach the socket at all), an agent in no sandbox can, as it can read daemon.json.
- Any program running as your user can read daemon.json's token (`ponytail:` in `src/daemon/main.ts`). A process an
  agent starts that leaves its tab's tree and its terminal (`setsid`, `launchctl submit`) is refused what asks who calls;
  one that then gives itself a terminal of its own (`script`, `expect`, a tmux server it starts, `open x.command`)
  is no longer yours by that alone: a terminal Laki hasn't seen is held until you pick *Allow this terminal* in Laki's
  window (once per terminal, until its shell exits or 12 hours pass with no call from it; the card names the terminal
  and what started it), and refused when no window is open or you say Deny. Settings › Security › *Terminals* lists the
  allowed ones (tty, what started it, when, its last call) with *Revoke*: its next call asks again. The terminal that
  started the daemon is allowed from the start (shown as *started Laki*, never revoked or timed out: headless has no
  window to ask in). What's left: you
  can allow the wrong one (an agent's pty looks like a terminal you just opened: Deny when you ran nothing there), and
  with no window open (headless) only the starting terminal works. A double fork keeps the tab's terminal, so it's the
  tab's. A user per agent would close that.
- The app's token goes to a daemon's starter on a pipe, or to a running daemon's app after a check that it's Laki's
  own window process on the daemon's binary (LaunchServices says it finished launching): a native addon loaded into
  Electron run as node could pass that check (the runAsNode fuse below).
- `laki` from a launchd or cron job, or `laki mcp` run by another app, has no terminal: what asks who calls is refused.
- Gates (an extension's `gate`) are a team rule, not a sandbox: they hold Laki's ship, merge and archive, but an
  agent with a shell can still run `gh pr merge` or `git push` itself. Its permission mode is what stops that.
- An agent's `laki send` reaches agents, or a terminal of its own workspace; what runs in that terminal then counts as
  the agent's until you type there yourself.
- A repo's extension isn't trusted as its `node_modules/` (its installed packages) or what widget.json's `state`
  names: code it runs from there can change without turning it off.
- A project's MCP servers (its settings' *MCP servers*) are yours alone: an agent or remote access's page can't add,
  change or remove one, and the view shows their env as `•••`. They reach Claude Code as one more `--mcp-config` (a
  0600 file's path) and Codex as `-c mcp_servers.…` flags (which `ps` shows), never in the agents' own config. An env's
  values never go in those flags: they're in Codex's own environment (readable only by you), and a small `/bin/sh`
  launcher hands them to the server under their own names.
- Laki's note to Codex at its start (what Laki is, how to use its CLI) goes as `-c developer_instructions=…` on its
  command line, which `ps` shows to every account on the machine: Codex 0.171 has no config key that takes a file of
  instructions (`model_instructions_file` replaces Codex's own prompt) and Laki never writes `~/.codex`. Your global
  and project memory and a profile's own system prompt don't go there: they're in a 0600 file of the tab's
  (`<data>/codex/notes/<tab>.md`, gone as the tab closes) that the note names for Codex to read (on an SSH host the
  profile's system prompt goes on the host's command line). Laki AI's Codex likewise: Laki's own instructions on argv, yours (Your
  instructions, a spec's or extension's chat) in a 0600 file gone as each call ends, and a one-off ask's prompt (a
  project's memory in some) on its stdin. Claude Code gets it in a 0600 file of the tab's (`--append-system-prompt-file`, gone as the tab
  closes) when its `--help` names that flag (read once per installed version), and Laki AI's claude the same, its file
  gone as each call ends; an older claude gets it on its command line (`--append-system-prompt`). A side chat's question
  goes to its `claude -p` on stdin, never its command line. OpenCode and Pi get
  it in a file too. A project on an SSH host gets none of it.
- Grok takes its rules only as `--rules` on its command line: Laki's own note goes there, your memory and a profile's
  system prompt in a 0600 file of the tab's (`<data>/grok/notes/<tab>.md`, gone as the tab closes) that the note names.
- A new chat's first prompt is an argument of the agent's process, which `ps` lists to every account on the Mac. The
  shell line itself never has it (`"$LAKI_ARG_n"`, from the tab's environment) and the agent's children don't inherit it
  (bash and zsh: `LAKI_ARG_n=` before the command; fish: `/usr/bin/env -u LAKI_ARG_n`). *Keep a new task's prompt off the
  command line* (Settings › Agents & profiles, `promptTyped`) types it into Claude Code or Codex once they're ready
  instead. A project on an SSH host keeps it on the host's command line.
- `laki can agent` (or `phone`, `telegram`, `client`, and a method's name after it) prints who may call what, from the
  same table the daemon checks (`GATES` in `src/daemon/gates.ts`); it needs no daemon.
- An agent can change only how Laki looks and is laid out: the theme, fonts, the accent, corners, density, glass,
  icons, the sidebar's rows, the rail, where the tabs are, the status bar, saved layouts and the Reader's switch
  (`AGENT_SETTINGS_OK` in `src/daemon/gates.ts`). Every other setting is yours: Global memory, workflows' variables,
  where storage folders and worktrees go, notifications, env, profiles, the phone webhook, extension folders, PR
  prompts, actions, prompt templates, Laki AI's, voice, keys, *When everything is done*, the Done check, Recording
  mode, *Guess my next prompt*, keep awake, how long storage files, archived workspaces and pasted images are kept,
  memory's compaction, updates and the background picture. Nor can it reset the interface or change a project's
  scripts, env, trust or memory list. It can ask Laki AI,
  which then acts with that agent's rights, in a chat of that tab's own (never yours: it can't read, open or delete your chats), but not in an extension's page chat.
  The view an agent or the remote page reads has no remote access link or PIN, phone webhook or env values. It can't import worktrees either (a delete removes their
  folder); an imported one's folder is removed only by `git worktree remove`, which checks it's that repo's.
- A tab's state (its hooks: a turn's start and end, a tool call) is taken with that tab's own key (`LAKI_HOOK`, new each
  start), or from a process of that tab or of none; its `laki` calls carry its own token (`LAKI_TAB_TOKEN`). Both are
  0600 files in a folder of that tab's own in Laki's data folder (`tabkeys/<tab>`), only their paths in its environment
  (`LAKI_HOOK_FILE`, `LAKI_TAB_TOKEN_FILE`): any process of yours reads another's environment (`ps eww`; no sandbox rule
  stops that), while a sandboxed Claude Code (its `denyRead`) and a wrapped agent (its own folder only) can't read the
  data folder. Codex's own sandbox reads every file, these too; an agent with no sandbox is you.
- An extension that's on stays on when Laki AI rewrites it only from its own page chat (the extension's *Edit* chat,
  which an agent can't ask in). Changed anywhere else (Laki AI's other chats, an agent, an MCP client), it turns off,
  and loses network access, once what it runs changes.
- Releases (since 0.25.0) are signed with a Developer ID, with the hardened runtime, and notarized. A build from
  source (`npm run pack`) is ad-hoc signed: macOS asks you to allow it once (Privacy & Security › Open Anyway; the
  guide's [Install](docs/guide.md#install)).
- Electron's cookie encryption fuse is off: turned on, the Keychain prompt keeps the window from reaching the daemon.
- Laki AI's keys (OpenRouter's, your endpoint's) are in the macOS Keychain (service *Laki AI*) in a Developer ID signed
  build using the default data folder: out of the data folder, so out of its backups and copies. They're written
  through `/usr/bin/security -i` on its stdin (never on a command line) and read back before a file of them is
  removed; Keychain trouble keeps the 0600 file, and Copy diagnostics says which. The item trusts `/usr/bin/security`,
  so a program running as you can read it with that tool. While Laki's window is open, each value is stored wrapped:
  `v10:` and Electron's safeStorage encryption of it, whose key is the app's own Keychain item (another program reading
  that item is asked about), so `security find-generic-password` from an agent's tab gets the wrapped value, not the
  secret. A secret you type or save (Laki AI's key, the Telegram bot's token, the Slack app's two tokens, a `laki secret` you keep, an extension's
  secret settings, a quota source's token) is wrapped first and only then stored, so it is never in the Keychain plain
  (keyWriteSafe; read back at once from memory meanwhile); any other new value goes in plain first and is wrapped once the window gives it back (a few
  hundred milliseconds), and a plain one from before is wrapped the first time it's read with the window open. Not wrapped: a daemon with no window
  (headless, one the CLI started and the app never opened), a build that isn't Developer ID signed, and any value
  written while the window was closed, until it opens; Copy diagnostics says *not wrapped* then. A wrapped value needs
  the window to be read: with the app closed, a new tab doesn't get it until it opens. An ad-hoc build, a custom
  `LAKI_HOME` and Linux keep the files.
- Locked secrets: with the window closed, the view names the wrapped values not read yet (`secretsLocked`, names
  only), and a scheduled task or the Telegram bot that needed one says so in daemon.log and in a notice the next window
  shows (it ran without it). Settings › Security › *With Laki closed* lets you keep chosen ones readable with no window
  (`allowHeadless`, off for each by default): those are stored **plain** in the Keychain, never wrapped, so any program
  running as you, an agent's `security find-generic-password` too, can read them again. Only you change that list: an
  agent's or a remote page's settingsSet can't.
- Secret-looking environment values (a name like `*_TOKEN`, `*_KEY`, `*_SECRET`, or a value that is one: a URL with a
  password such as `DATABASE_URL`, a token's shape; Settings' env, a profile's, a project's and its MCP servers'), the phone push's URL and reply topic, and the Outbound proxy's address
  when it has a user or password (Settings › General: the whole value; if the store can't give it back, Laki's own
  requests fail rather than go direct) are kept the same way (else a 0600 file each
  in `env-keys/`); `state.json`, its dated copies and `laki backup`'s archive keep only their names. A backup's manifest
  lists them: on another Mac they're set again. Tabs and scripts get them as before. Extensions' secret settings are
  one item too (`widget-secrets`; else `widget-secrets.json`, 0600). A name or value with a line break or a NUL never
  goes to `security -i` (its stdin takes a command a line: the rest would run as another command): it stays in its
  0600 file.
- Electron's `runAsNode` fuse is off on Laki's own binary: no program can run its JavaScript inside it
  (`ELECTRON_RUN_AS_NODE=1`) to borrow the privacy grants you gave Laki. The daemon, the CLI, hooks and MCP run on Laki
  Node, a binary of its own in the bundle (its own bundle id, no privacy usage strings) that does run as node: anything
  started on it directly gets none of Laki's grants, but the Keychain items Laki Node itself may read (none: Laki AI's
  keys go through `/usr/bin/security`, below) and
  what the daemon does for the app (started by the app, it is Laki's to macOS) are its. The `--inspect` and
  `NODE_OPTIONS` fuses are off on both, and Chromium's debugging switches are refused. On Linux there are no
  per-binary grants; `laki-node` beside `laki` is the same split.
- A public tunnel (Expose to the world, *anyone with the link*) comes back after Laki restarts or updates, at a new
  address, until its time runs out or you stop it. A permanent tunnel (your own domain) has no lock of Laki's: protect
  it with Cloudflare Access, as Settings › Tunnels says.
- Remote access with no email or PIN (*anyone with the link*) is only as safe as the link: 24 hours at most, and the
  link works once. Remote access comes back after Laki restarts or its tunnel drops, until its time runs out or you
  stop it; a quick tunnel's at a new address, with a new link.
- My domain (remote access on your named tunnel) has only Laki's PIN unless you add a Cloudflare Access policy for its
  hostname in Cloudflare's dashboard: cloudflared can't set one.

## No telemetry

Laki sends no analytics and no crash reports. [docs/trust.md](docs/trust.md) lists every host it connects to, what
stays on your Mac and how to verify the build. With nothing set up, it calls:

- Nothing for plan limits of its own: Claude Code (its status line, and its own usage answer), Codex (`codex
  app-server`) and Antigravity (`agy -p /usage`) are asked for theirs, each with its own sign-in (Settings › Layout ›
  *Ask … for its plan limits*, on by default). Anthropic (`api.anthropic.com`), OpenAI (`chatgpt.com`) and Grok
  (`grok.com`) are asked by Laki, with the agent's own sign-in, only once you turn that on (Grok's switch in Settings ›
  Layout; *Ask api.anthropic.com* or *Ask chatgpt.com* under a Claude Code or Codex row too old to say): undocumented
  endpoints;
- GitHub, through your `gh`: PRs, checks, reviews;
- GitHub's avatars (`avatars.githubusercontent.com`): PR authors' pictures (Settings › Layout › GitHub pictures);
- GitHub's API (`api.github.com`), every 4 hours: whether a newer release is out (Settings › General › Updates turns
  it off). It sends what any web request does (your IP address, and Laki's version as its user agent), nothing
  else.

Everything else only when you set it up or click it: Laki AI and Voice (OpenRouter), phone pushes (your webhook),
Cloudflare or Tailscale (remote access, tunnels, shared tabs), memes (Reddit), a video (YouTube), an extension's own
fetches. One more is on by default: with Laki AI able to answer (an OpenRouter key, or Claude or Codex as its
backend), each project's memories learned by agents (never yours) go to that model every 7 days, or as the list fills,
to be compacted (Settings › Global memory › *On its own*; turn it off there, or Laki AI off in Settings › AI).
*What will this do?* on a command an agent asks to run sends Laki AI's model that command (2,000 characters at most) and
its workspace's folder name and branch, only on your click (or E), fenced as data it's told never to follow. A longer
command is cut there and the model is told so; its answer then says *Not the whole command was read* (in red) and never
that it can be undone, since the part it didn't see could do anything. Its answer
is a sentence beside the ask: it answers nothing, moves no choice and never feeds auto-answer rules. An agent can't ask
it (it would spend your Laki AI on its own asks).

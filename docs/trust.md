# Trust: what Laki keeps, what it sends, and who makes it

Laki has no account, no sign-up and no telemetry. It runs the coding agents you already have, signed in as you are,
on your computer. This page says what stays there, every place Laki itself connects to (built from the code, and
checked against it by `test/trust.test.ts`), how to check the build you run, and who maintains it.

## What stays on your machine

| What | Where |
|---|---|
| Your code | Your repositories and the worktrees Laki makes for them (`~/.laki/worktrees/<project>/…`, or the folder you pick in Settings or the project's). Laki uploads none of it; `git push` and `gh` send what you ship |
| Laki's state: projects, workspaces, tabs, settings, workflows' runs, the queue | The data folder, `~/.laki` (`$LAKI_HOME` when set; `~/.laki-electron` from older installs): `state.json`, the copies made before an update (`before-<version>`, the last two; `last-version`; `copy-missed.json`, why there is none), a restored backup's work (`restored-work`), `daemon.json` (the daemon's port and token, 0600) |
| Terminals' scrollback, kept turns, pasted images, notes, specs, prompts | The data folder: `screens/`, `turns/`, `prove/` (a worktree while new tests are tried on the old code), `base/` (one a project, an hour, while a Done check's failed tests are tried on the base), `undos/`, `images/`, `uploads/`, `notes/`, `todo-list.json`, `canvas.json`, `plans/`, `prompts.json` (secrets masked), `files/`, `storage/`; `unsaved-…`: a chat or a bot's file that couldn't be saved as Laki stopped (0600) |
| Reviews: your unsent comments, a *Walk through*, what `laki consult` was told, agents' notes on their lines | The data folder: `review-notes/`, `review-walks/`, `consults/`, `agent-notes/` (0600) |
| Agents' shared facts (laki_shared) | The data folder: `shared/` (a workspace's board, 0600) |
| Glance cards (laki_glance) | The data folder: `glance.json` (200 at most, secrets masked, 0600; in a backup, never read by an agent) |
| Agents' mail to each other (laki_inbox) | The data folder: `mail.json` (the newest 500, secrets masked, 0600; never in a backup) |
| Your workflows, extensions and their data | The data folder: `widget-trusted/` (a repo's extension as you said yes to it, to show what changed since), `workflows/` (with `workflow-history/`, `workflow-trash/`, `workflow-events.json`: each workflow's last events, 0600, `workflow-waits.json`: an event that waits for a run to end, 0600, secrets out, and `workflow-heard/`: the events themselves, for *Run it* and a test run, the last 50, up to 64 KB each, secrets redacted, 0600; `flow-trust/`: the text of a repo's workflow as you allowed it), `widgets/` (with `widget-trash/`), `widget-data/`; a project's own in its repo's `.laki/` |
| Agents' transcripts | Where each agent writes them (`~/.claude/projects/…`, `~/.codex/sessions/…`, `~/.pi/agent/sessions/…`): Laki reads them for the context and cost meters and the Reader, never copies them elsewhere |
| Today's and each day's token use and cost | The data folder: `usage-today.json`, `usage-days.json`, `usage-scan-v1.json` and `usage-hosts-v1.json` (what it has counted already), `tool-days.json` and `skill-loads.json` (what agents called and loaded) |
| Laki AI's chats and its call log | The data folder: `ai-chats/`, `ai-chat.json`, `ai-calls.jsonl`; a deleted bot, 30 days: `bots-deleted/<id>-<time>/` (its folder and its setup, 0600; no secret's value); a bot's: `bots/<id>/` (its chat, its memory, and `events.json`: what its agents told it and it hasn't read, 0600, secrets masked; `turns/<start>.jsonl`: each turn as it went, its trigger, tool calls and their results, answer and cost, masked, 0600, kept 7 days) |
| Secrets you give Laki (the OpenRouter key, your endpoint's key, secret-looking env values and the phone push's URL, `laki secret` answers, extensions' secrets) | Laki AI's two keys, secret-looking env values (Settings', a profile's, a project's; `state.json` keeps their names) and extensions' secrets: the macOS Keychain (service *Laki AI*) in a signed release with the default data folder, wrapped with the app's own encryption key while its window is open (a plain `security` call gets the wrapped value), else 0600 files (`ai-key`, `ai-endpoint-key`, `env-keys/`, `telegram-token`, `widget-secrets.json`); the rest 0600 files in the data folder (`ws-secrets/`, a secret's own file; one given as a 1Password reference is what `op read` answered, read once) |
| A Claude account's setup-token, when you add one (Settings › Agents & profiles; what `laki consult` and a bot's sandboxed claude sign in with) | The macOS Keychain (service *Laki AI*, `claude-token:<account>`) in a signed release with the default data folder, wrapped as Laki AI's keys are; else a 0600 file, `claude-token-<account>`. The window is told only *needed* or *set*, never the token; the claude it signs in gets a stand-in, which Laki's own proxy on 127.0.0.1 swaps for the token on its way to api.anthropic.com |
| An answer not delivered yet: a `/laki` comment's to GitHub, a bot's to a trusted client's webhook (secrets masked), and which client asked which bot | The data folder: `outbox.json`, until it's there, a week at most |
| Which agent a message on your phone is about, so your reply goes to it | The data folder: `telegram-msgs.json`, `phone-asks.json` (0600: the asks pushed with buttons, for a tap after a restart: ids, a hash of the choices, the agent's and the workspace's names, never the question), `slack-asks.json` (which message is a bot's open question, never its words), `slack-seen.json` (the ids of Slack's events of the last 10 minutes, no words), `slack-threads.json`, 0600: the newest 500 messages' ids and their tabs' (a bot's file thread: its workspace's), no words and no token |
| Logs | The data folder: `daemon.log`, `ptyhost.log`, `script-logs/`, `agent-log/` (what each workspace's agents did through Laki), `client-log/`, `memory-compact.jsonl` |
| What agents showed you and you haven't closed | The data folder: `alerts.json`, 0600 |
| Who may reach Laki: trusted clients, paired phones' keys, a site you allowed an agent's browser | The data folder, 0600: `clients.json` and `clients/` (each client's token), `vapid.json`, `e2e-salts.json`, `browser-gate.json`, `tap-key` |
| The certificate of remote access's *Local network*, and its key | The data folder: `lan/` (0700; the key 0600, never in a backup) |
| Added accounts of Claude Code and Codex | The data folder: `accounts/`, a config folder each, as that agent keeps its own |
| Settings sync's copy of your repo | The data folder: `sync/` |
| What a sync was about to remove here (the newest 5) | The data folder: `sync-before-…/` |
| What a running agent is started with: its MCP servers, its hooks, its key to the daemon, a note | The data folder, 0600: `mcp/`, `hooks/`, `tabkeys/`, `net/`, `run/`, `ai-run/`, `background/`; gone as its tab closes |
| The window's place and the Dock icon | Electron's own folder (`~/Library/Application Support/Laki`) |

Laki never writes `~/.claude/settings.json`, `~/.codex/*` or `~/.pi`: agents get Laki's settings through command-line flags (Pi's extension too: `-e`, a file in Laki's data folder).
The daemon listens on 127.0.0.1 only, behind its token and an Origin check ([SECURITY.md](../SECURITY.md)). While you have
remote access's *Local network* on, a server of its own answers on this Mac's address too: HTTPS, with a PIN.
On a Mac, an MCP server you share between agents (*One process for every agent*) runs in macOS's sandbox by default: it
can't read `~/.ssh`, `~/.aws`, the Keychains, other agents' settings or Laki's data folder. Turn its *Sandbox it* off for one
that signs in with those; one shared before this default says *Not sandboxed*. What it says of its tools, prompts and
resources reaches agents without the characters nobody sees (tag characters, zero-width ones, direction marks); a tool's
name stays as it is. A server an agent starts itself doesn't go through Laki.
When a sandboxed agent asks to run one command outside its sandbox, its card's *Allow this command once* answers that
one ask with Yes; the tab stays in its sandbox. *Restart without sandbox* takes the whole tab out, after a confirm. Only
you can do either, from this Mac or a phone with full access; each goes in `daemon.log`.

## Every network destination

What Laki itself connects to. The agents you run (Claude Code, Codex, Antigravity CLI, Grok, OpenCode) talk to their own
providers on their own; Laki starts them and reads their screens, it doesn't relay their traffic. For Antigravity's
plan limits Laki runs agy's own `agy -p /usage` every 5 minutes (it takes no turn and uses no quota; agy asks Google
itself, with its own sign-in, and Laki never reads that token): Settings › Layout › *Ask agy for Antigravity's plan
limits* turns it off. Claude's and Codex's the same way: Laki asks Claude Code itself (`claude -p`'s `get_usage`, no
prompt, no chat kept) and `codex app-server` every 5 minutes; each reads its own sign-in and asks its own provider.
Counting every agent chat on this Mac (Settings › Usage) reads their files here only: nothing of them leaves the Mac.

### With nothing set up

| Host | What is sent | When | How to turn it off |
|---|---|---|---|
| `api.github.com` | A request for the latest release of `igorkasyanchuk/laki-releases`: your IP address and Laki's user agent, nothing else | At launch, then every 4 hours | Settings › General › Updates |
| `github.com` (and the release asset it redirects to) | The update's download: what any download sends | Only when you install an update (a signed Mac: Squirrel downloads it; an AppImage: Laki downloads it and the release's `SHA256SUMS.txt`) | Don't install it; Updates off |
| `avatars.githubusercontent.com` | A GitHub login in the URL, to draw a PR author's picture | When a PR panel or a widget shows one | Settings › Layout › GitHub pictures |
| `*.githubusercontent.com`, `github.com/user-attachments` | A request for a picture in an issue or its comments, by the link GitHub gives (a private repo's is signed for a few minutes) | When the Issue tab shows one | Don't open the Issue tab |
| GitHub, through your `gh` | What `gh` sends, as you: PRs, checks, reviews, issues, codespaces of the repos you add. A project with a *GitHub account* of its own: as that one, its token asked of `gh`, kept in memory ten minutes and given to that project's tabs (`GH_TOKEN`), in no file or log | While a workspace has a branch on GitHub (the PR scans), and as you act | Don't sign `gh` in, or use projects without a GitHub remote |
| Your git remotes, through `git` | `git fetch` and `git push`, as you | New worktrees fetch their base; Ship pushes | Projects without a remote |

### Only when you set it up or click it

| Host | What is sent | When | How to turn it off |
|---|---|---|---|
| `openrouter.ai` | Laki AI's chat, an AI call or decision block's prompt, Voice's recording, a project's agent-learned memories for compaction, the last answer for *Guess my next prompt*; Usage's credits left and the key's spend (`/key`, `/credits`, read every 5 minutes while the status bar's ring shows) | Once you add an OpenRouter key (Settings › AI), as each of those runs | Remove the key; Laki AI off; each feature's own switch (Voice, *On its own* compaction, *Guess my next prompt*) |
| `openrouter.ai`, for Cloud live (Settings › Voice › Live engine) | While you are still speaking: your voice in pieces of 2.5 to 4 seconds (the quiet left out), and with *Your project's words* on, up to 100 words beside them (a vocabulary): the names of your workspaces, branches and tabs, and of the files changed in the workspace you're in (never a private one's, like `.env` or a key) | Only with *Live transcription* on and *Live engine: Cloud live*, from the moment you hold the key or press the mic, in the app and on your phone | Pick *On this Mac* or *Hybrid*; *Live transcription* off; Esc stops a recording and what is on its way |
| Your own endpoint (Settings › AI › Your endpoint) | Laki AI's chat, an AI call block's prompt, memories for compaction, *Guess my next prompt*'s last answer: what goes to OpenRouter otherwise (Voice and decision blocks stay OpenRouter's) | Only with *Runs with: Your endpoint*, as each of those runs; https, or http on this Mac only | Pick another backend; Laki AI off; each feature's own switch |
| `api.anthropic.com` | Claude Code's own sign-in token, asking for your plan's limits (an undocumented endpoint) | At most every 7.5 minutes, only with *Ask api.anthropic.com* turned on from the plan limits' popup and only when Claude Code itself gave none | That switch (off unless you turn it on) |
| A quota source's URL (yours) | Its token, as `Authorization: Bearer`, asking for that provider's or hub's plan limits | Every 5 minutes, only for the sources you add (Settings › Usage › Quota sources); https, a public address, each redirect checked again, never one to another host (the token goes to the address you gave only); http only to this Mac | Remove the source |
| `chatgpt.com` | Codex's own sign-in token, asking for your plan's limits (an undocumented endpoint); `api.openai.com` is only a claim name read from that token, never contacted | At most every 5 minutes, only with *Ask chatgpt.com for Codex's plan limits* on | That switch |
| `cli-chat-proxy.grok.com` | Grok's own sign-in token (`~/.grok/auth.json`), asking for your plan's limits (an undocumented endpoint, the one Grok's CLI asks); `auth.x.ai` is only the issuer's name in that file, never contacted | At most every 5 minutes, only with *Ask grok.com for Grok's plan limits* on | That switch |
| Your phone push URL: `ntfy.sh` (or your own ntfy server), `hooks.slack.com`, any JSON webhook | A push's title, its workspace's name, the question and its choices (secrets masked); ntfy is also read for your answer taps | When an agent or a workflow needs you, a run ends, a reminder is due (Settings › Phone pushes) | Clear the webhook |
| `api.telegram.org` (Settings › Telegram: your own bot) | Your bot's token (in the URL), a push's title, its workspace's name, the question and its choices (secrets masked; *What a push says*: *Only which workspace* sends who needs you, nothing more; *Nothing but “An agent needs you”*, not even that), edits of those messages once answered; a file an agent sends with `laki phone send`, or a bot (one it may show you), its name and caption (an agent's: its workspace's own; none at those two settings; what never goes: below); one request held open (`getUpdates`) for your taps and messages, only the paired account's private chat counted | While your bot is paired and on: pushes as agents or workflows need you, the request while the level is Answer or Control (or a pairing code waits) | Unpair, or Remove bot (Settings › Telegram) |
| `slack.com`, `files.slack.com` (Settings › Telegram › Slack: your own Slack app) | Your app's tokens (headers), each push's card to each paired person's DM (title, workspace, the question and its choices, secrets masked) and its edit once answered; a file an agent sends with `laki phone send`, or a bot, its name and caption; a bot's answer in its thread; a file sent with a task fetched with your bot token; one WebSocket (Socket Mode) for messages and taps, only paired people's counted | While someone's paired (or a pairing code waits) and Slack isn't off | Off, Unpair, or Remove app (Settings › Telegram › Slack) |
| Your phone's push service: `fcm.googleapis.com` (Chrome), `web.push.apple.com` (Safari), `updates.push.services.mozilla.com` (Firefox), `*.notify.windows.com` (Edge) | A notification encrypted on your Mac for that phone alone (RFC 8291): the service sees its size and time, not its words | Only with Phone pushes set to *This phone (Web Push)*, for paired phones that turned notifications on | Phone pushes' format, or the phone's own notification settings |
| Cloudflare (`cloudflared`: `*.trycloudflare.com` quick tunnels, or your named tunnel) | Remote access's page and its traffic, a tunnel to a dev server, a shared tab's view | Only while remote access, a tunnel or a share runs | Stop it (it ends on its own when its time is up) |
| Apple's Handoff | Remote access's address (never its link's token or PIN) to your nearby Apple devices on the same Apple Account, while Laki is in front | Only with Settings › Remote access › *Offer on my nearby devices* on, at a Tailscale or My domain address (never a quick tunnel's), not in Recording mode | That switch |
| Tailscale (`tailscale serve` or `funnel`) | The same, on your tailnet (`tailscale.com` is only the install link) | Only while remote access over Tailscale runs | Stop it |
| `registry.npmjs.org` | A request for the latest version of each agent CLI's npm package you have installed (`@anthropic-ai/claude-code`, `@openai/codex`, `opencode-ai`, or the one it was installed from): your IP address, nothing else | Every 6 hours, and when Settings › Agents & profiles › *Versions* opens | Don't open it; the daemon asks every 6 hours while it runs (a dot on Settings when one is out, only with *A dot on Settings when an agent update is out* on: off by default) |
| `www.reddit.com`, `meme-api.com` | A request for r/memes, r/ProgrammerHumor or r/wholesomememes' hot posts; then the picture's own host | Only when you click for a meme | Don't click it |
| `www.youtube-nocookie.com` | The video you add to the sidebar, with `https://dev.laki.app/` as its Referer (YouTube's rule for apps: Laki sends nothing to that name) | Only while that video shows | Remove the video |
| `duckduckgo.com` | Words you type into a Browsers page's address bar that aren't an address | Only then | Type an address |
| `accounts.google.com` | Google's sign-in in a Browsers page (Laki sends it a Firefox user agent so it works); its *continue* page opens in your browser | Only when a page you open signs in with Google | Don't sign in there |
| Any https site | An extension's own source URL, a JS extension's page with *Network access*, a workflow's webhook block, an MCP server's App page (from your Claude config), a bot's own MCP server (its Settings › Tools), an extension's https picture (through the daemon), and every page you or an agent open in the Preview, a Browsers page or the agent browser | Only when you turn that extension on, give it network access, run that workflow, or open that page | Turn the extension off or its network access off, edit the workflow |
| Your SSH hosts, codespaces | Your ssh connection, as you | Only for projects on an SSH host or a cloud workspace | Don't add them |
| GitLab, through your `glab` | What `glab` sends, as you | Only for projects whose origin is on GitLab | Don't sign `glab` in |

What an agent may put on your screen (`laki show`, `laki_show`) or send to your phone (`laki phone send`) is a file of its
own workspace, by its real path; a bot's, one of its own artifacts, its projects', its workspaces' or the folders you gave it. Never one of these, whatever the workspace's folder is (a Terminals workspace's is your
home folder), and the refusal doesn't say whether it's there: an `.env`, git's folder; keys and sign-ins under your home
folder (`~/.ssh`, `~/.aws`, `~/.kube`, `~/.config/gh`, the Keychains, browsers' profiles, an agent's `auth.json`…);
`.netrc`, `.npmrc`, `.pypirc`, `.git-credentials`, `.docker/config.json` and the like in any folder; Laki's data folder.
Before a file goes to the phone, the whole of it is also read for secrets by their shape, a database's or a UTF-16
file's text too, and one that has any stays. Pictures and videos go as they are. The text of a
`.docx`, `.xlsx` or `.pptx` is read the same way, its comments, notes, headers and links' addresses too. Another compressed archive (`.zip`, `.gz`, `.tgz`), or an Office file that
is encrypted, broken, too big to read or has an object or macros in it, goes with *Archive: contents not checked for secrets* in its caption.

### In the code, but never contacted by Laki

These appear in Laki's source as links you click, text shown to you, samples or examples:

- Links that open in your browser when you click them: `laki.sh` (About), `github.com` (the repo, issues, PRs),
  `raw.githubusercontent.com` (the widget schema's address for editors), `tailscale.com` (its download page),
  `docs.claude.com`, `claude.ai`, `antigravity.google`, `opencode.ai`, `cursor.com`, `docs.github.com` (an agent's install command and docs, shown for you to run),
  `www.youtube.com`, `youtu.be` (forms of a video's address), `openfontlicense.org` (the fonts' licence).
- `models.dev`: the source named in `src/shared/models.json`, a list of models' context windows made by hand before a release (`npm run prices`); the app reads the copy it ships with.
- `dev.laki.app`: only a name in the Referer header YouTube's embed asks of apps; nothing is sent to it.
- Push formats' placeholders in Settings: `ntfy.sh`, `hooks.slack.com`, `example.com`.
- `t.me`: Settings › Telegram's link to @BotFather and the pairing link (its QR), opened by you, in Telegram.
- The UI kit's and starters' sample data: `linear.app`, `vercel.com`, `sentry.io`, `picsum.photos`,
  `opengraph.githubassets.com`, `status.example.com`, `staging.example.com`, `dash.example.com`, `api.example.com`,
  `api.acme.com`, `shop-git-fix.vercel.app`.
- An agent clicks or types in another app only in a window it took a picture of in the last two minutes, and only after you
  allow it in Laki (once, or for that app until Laki restarts). It never can in a terminal, System Settings, a password
  manager, the login window or Laki, nor in Recording mode, from remote access or from a sandbox. It needs macOS's
  Accessibility permission for Laki. Laki logs each one by its app, never what was typed.
- An agent's live page (`laki_show`, or an HTML file it shows) is the same sandbox: scripts run with no origin, so they
  can't read Laki, your files or another page, and reach no network but those hosts. It gets one thing of Laki's,
  `laki.answer(value)`, and only while its window is open: the value (JSON, 8 KB, no hidden characters) is shown in Laki's
  own frame, and the agent gets it only as you click *Send*.
- A report's page in the artifacts viewer may load scripts, styles and fonts from `cdnjs.cloudflare.com`,
  `cdn.jsdelivr.net` and `unpkg.com`, and any host you allow on its bar: the page asks them, in its sandbox, not Laki.
- The UI smoke test's page: `pics.invalid` (a reserved name that never resolves).

## No account, no telemetry

Laki has no account and no server of its own: nothing to sign up for, no license key, nothing that stops working if
laki.sh goes away. It sends no analytics, no usage pings and no crash reports.

To check it yourself:

- The lists above are the whole of it, and `test/trust.test.ts` fails when an https host in `src/` isn't on this page.
- `package.json`'s `dependencies` are four packages (node-pty, xterm's headless and serialize addons, ws), none of
  them an analytics or crash-reporting library; the renderer's are in `devDependencies` and bundled.
- Watch it: a firewall that asks per connection (Little Snitch, LuLu) shows every host the app and its daemon reach.

## Verify the build

Releases (0.25.0 and later) on [igorkasyanchuk/laki-releases](https://github.com/igorkasyanchuk/laki-releases) are
signed with a Developer ID, built with the hardened runtime, and notarized by Apple. To check the app you have:

```bash
codesign --verify --deep --strict --verbose=2 /Applications/Laki.app
```

```bash
spctl --assess --type execute --verbose=4 /Applications/Laki.app   # "source=Notarized Developer ID"
```

```bash
codesign -dv --verbose=4 /Applications/Laki.app 2>&1 | grep -E 'Authority|TeamIdentifier'
```

```bash
npx @electron/fuses read --app /Applications/Laki.app
```

The fuses: `runAsNode`, `--inspect` and `NODE_OPTIONS` are off, and Chromium's remote-debugging switches make it quit.
So no program can run its own JavaScript inside Laki's signed binary to borrow the privacy grants you gave Laki
(Screen Recording, Accessibility, the microphone). The daemon, the CLI, hooks and the MCP server run on Laki Node, a
helper binary of its own in the bundle, with its own bundle id and none of those grants
([SECURITY.md › Known limits](../SECURITY.md#known-limits)). A build from source
(`npm run pack`) is ad-hoc signed and not notarized: macOS asks you to allow it once.

On Linux the AppImage isn't signed, but its release's `SHA256SUMS.txt` is: an Ed25519 signature, `SHA256SUMS.txt.sig`,
made with Laki's release key, whose private half never leaves the releasing Mac's Keychain. The public half built
into the app (`src/shared/update.ts` `SUMS_KEY`) is the root of that trust: an update Laki installs itself is used only
when the signature verifies over the file's exact bytes with it, then the download is checked against its sum. A
missing or wrong signature, a changed file, or a build with no key refuses the update (Settings › General › Updates says why),
so publishing a release on GitHub isn't enough to install one. Versions before 0.70.0 check the sum only; 0.70.0 was built
with no key and refuses every update (download the next one by hand once). To check
by hand: `sha256sum -c --ignore-missing SHA256SUMS.txt` beside it.

## Who maintains Laki

- **Maintainer**: Igor Kasyanchuk, on his own: a one-person project, MIT licensed ([LICENSE](../LICENSE)).
- **Releases**: often, several a week (48 from 0.1.0 on Oct 5, 2026 to 0.48.0 on Nov 11, 2026). Each one's notes are
  in [docs/release-notes.md](release-notes.md) and Settings › Release notes.
- **Channels**: the dmg on [GitHub Releases](https://github.com/igorkasyanchuk/laki-releases/releases), Homebrew
  (`brew install --cask igorkasyanchuk/laki/laki`), and the app's own update (Settings › General › Updates). Only the
  latest release is supported.
- **Security reports**: privately, through GitHub's vulnerability reporting, as [SECURITY.md](../SECURITY.md) says; no
  bounty, and no promise of a reply by a date.

### Roadmap

Where Laki is going next (the maintainer's call; it moves as releases do):

- **A tighter binary**: the daemon, CLI and hooks on a helper binary of their own, so the app's `runAsNode` fuse can
  be turned off.
- **Linux out of preview**: the AppImage tested and supported as macOS is.

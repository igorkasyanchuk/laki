<p align="center"><img src="src/renderer/src/icon.svg" width="64" alt=""></p>

<h1 align="center">Laki</h1>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/igorkasyanchuk/laki" alt="License: MIT"></a>
  <a href="https://github.com/igorkasyanchuk/laki-releases/releases/latest"><img src="https://img.shields.io/github/v/release/igorkasyanchuk/laki-releases?label=release" alt="Latest release"></a>
  <a href="https://github.com/igorkasyanchuk/homebrew-laki"><img src="https://img.shields.io/badge/brew_install_----cask-igorkasyanchuk%2Flaki%2Flaki-orange?logo=homebrew" alt="brew install --cask igorkasyanchuk/laki/laki"></a>
</p>

<p align="center"><b>Run a dozen coding agents at once without losing track: Laki shows which one needs you, checks
what each did, and gets it merged.</b><br>
Claude Code · Codex · Antigravity · Grok · OpenCode · Pi · Cursor · any command · macOS (Apple silicon) · Linux · MIT · <a href="https://laki.sh">laki.sh</a></p>

### One inbox for every agent

*Needs you* lists each agent that asks, with its choices as buttons; *Allow all* answers the same ask from several at
once, and ⌘J jumps to the next.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/needs-you-dark.png">
  <img src="docs/img/needs-you-light.png" alt="Needs you: one agent waiting, two asking to run a command with Yes, Yes and don't ask again, and No as buttons, two finished with a line on what they did; Allow all (2) above them" width="900">
</picture>

### Done means checked

As an agent finishes, your lint and test scripts (and, if you like, a second agent's review) run; a failure goes back
to the agent with its output. Collision radar flags two worktrees changing the same lines while both can still adjust.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/check-radar-dark.png">
  <img src="docs/img/check-radar-light.png" alt="A workspace whose test failed after the agent's turn: its edits and test run in the terminal, lint passed, test failed, sent back to claude (try 2 of 3); its sidebar row shows the radar's conflict mark" width="900">
</picture>

### Close the window, answer from your phone

A daemon holds the terminals: agents keep working with the window closed and come back after a restart or a plan
limit. Remote access opens the same inbox on your phone, over Cloudflare or Tailscale.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/phone-dark.png">
  <img src="docs/img/phone-light.png" alt="Laki on a phone-sized screen: Needs you with two agents' questions and their answer buttons, two finished ones as rows, and the bottom bar" width="300">
</picture>

## What is different

- **One next step per workspace**: its ⋯ says what it needs now (an answer, a review, failing CI, a merge), and ⌘G does
  it.
- **Done check**: your scripts and a second agent's review run as each agent finishes; a failure goes back to it, three
  times at most, then to you.
- **Collision radar**: two worktrees changing the same lines are flagged while the agents work, not on merge day.
- **Agents outlive the window**: quit it, restart Laki or hit a plan limit, and they keep running or resume; *Auto
  fallback* moves a tab at its limit to your next account.
- **Agents show, you pick**: a screenshot, a before and after, a live prototype or a form opens in Laki's window and
  your answer goes back; a file goes to your phone with `laki phone send`.
- **Agents work as a team**: a lead and its workers message each other signed, never as your words, with a mailbox,
  shared facts and their plan's steps on each tab; questions that would leave two of them waiting on each other are refused.
- **See and steer**: Claude's thinking folded in the Reader, a limit on subagents at once, and *Copy resume command* to go
  on with a chat in any terminal.
- **No account, MIT, your data stays local**: no sign-up and no telemetry; your agents run signed in as you.
  [What Laki sends, and to whom](docs/trust.md).

| | Laki | Agents in terminal tabs (tmux, iTerm) |
|---|---|---|
| A git worktree per task | Made, set up and cleaned up for you | By hand (`git worktree add`) |
| Any CLI agent | Claude Code, Codex, Antigravity, Grok, OpenCode, Pi, Cursor, any command | Any |
| A second agent checks the work | Done check, as each turn ends | No |
| Conflicts between parallel tasks | Collision radar, while they work | At merge |
| What the agents cost | Every agent chat on this Mac, each answer once, at API prices; each plan's limits | Each agent's own `/usage` |
| Account needed | None | None |
| Platforms | macOS 13+ on Apple silicon; Intel Macs and Linux (x64, arm64), every tenth minor version; Windows (WSL 2): build it yourself | Any |

Everything else (themes, extensions, workflows, scheduled prompts, the CLI and its MCP server, trusted clients for apps
outside Laki): [docs/features.md](docs/features.md).

## Install

macOS 13 or later on Apple silicon. Download the dmg from [the latest release](https://github.com/igorkasyanchuk/laki-releases/releases/latest)
(signed and notarized), or:

```bash
brew install --cask igorkasyanchuk/laki/laki    # then: brew upgrade --cask laki
```

An Intel Mac: [Laki 0.120.0 for Intel Macs](https://github.com/igorkasyanchuk/laki-releases/releases/tag/v0.120.0),
or the same `brew install`. Every tenth minor version (0.120.0, 0.130.0) has an Intel build.

Linux (Ubuntu 22.04+, Debian 12, Fedora 40; x64 or arm64): the AppImage from
[the newest release that has one](https://github.com/igorkasyanchuk/laki-releases/releases) (some are for macOS only), which updates itself
([docs/install.md](docs/install.md#linux); Ubuntu 23.10+ keeps Chromium's sandbox with
[one AppArmor profile](docs/install.md#chromiums-sandbox-on-ubuntu-2310-and-later)).

You need git and the agents you use on your PATH; `gh` (signed in) for pull requests. Building it yourself and
Windows (WSL 2): [docs/install.md](docs/install.md).

## Use

1. **⌘O** (or drop a folder on the window or the Dock icon) adds a project.
2. Pick an agent, write the task, **Create**: Laki makes the worktree, runs setup, starts the agent.
3. **⌘N** for more. Review in the side panel (**⌥⌘B**), then **Ship**.

```bash
laki new app --prompt "fix the login redirect"        # a worktree with claude on it
laki new app --issue 42 --fan claude,codex           # a GitHub issue, raced by two agents
laki new app --no-setup --perm acceptEdits --prompt "…"  # no setup script; it edits without asking
laki send fix-the-login --when-idle "now add tests"  # typed in when its turn ends
laki ship fix-the-login -m "Fix the login redirect"
```

`laki help` lists every command; **⌘/** shows the keys.

## Docs

| | |
|---|---|
| [Features](docs/features.md) | Everything Laki does, a few lines each |
| [Guide](docs/guide.md) | How each part works: workspaces, agents, reviews, PRs, keys, the CLI, settings |
| [Install & build](docs/install.md) | The dmg, Homebrew, building it yourself, Linux and Windows (WSL 2), troubleshooting |
| [Extensions](docs/extensions.md) | The SDK: widgets for the sidebar, bars and My Desk, the UI kit, events, tools for agents |
| [Headless](docs/headless.md) | Laki on a server with no screen, in your browser |
| [Trust](docs/trust.md) | No account, no telemetry: what stays on your Mac, every host Laki connects to, how to verify the build, who maintains it |
| [Security](SECURITY.md) | The threat model, known limits, how to report a vulnerability |
| [Release notes](docs/release-notes.md) | What changed in each version |
| [Contributing](CONTRIBUTING.md) | Build, test, the demo world, the rules; [AGENTS.md](AGENTS.md): how the code works |

## License

[MIT](LICENSE) © 2026 Igor Kasyanchuk

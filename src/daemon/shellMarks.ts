// F118: a shell tab's shell marks its own commands (OSC 133, shared/osc133.ts) with no setup: zsh by a ZDOTDIR of Laki's
// whose .zshenv puts yours back before it reads your own files, bash by --rcfile, fish by -C. Files in <data>/shell, 0600,
// written again as a tab starts; nothing in your home changes. Another integration there: Laki's adds nothing. A shell tab
// of this Mac's only (core.ts spawnTab); settings.shellMarks off, another shell, or a write that fails: started as ever
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { writeAtomic } from '../shared/conn.ts'
import { dir } from './dir.ts'
import { log } from './core.ts'

// Read first, with your ZDOTDIR put back: from there on zsh reads your files itself (a .zshrc that returns early, or its own
// ZDOTDIR, HISTFILE by /etc/zshrc: all as without it). The hooks go in at the first prompt, after everything of yours
const ZSH = String.raw`# Laki's, for its shell tabs (Settings › Terminal › Mark commands in the shell). Written again at each start
if [[ -n ${'$'}{LAKI_ZDOTDIR+x} ]]; then
  export ZDOTDIR="$LAKI_ZDOTDIR"
  unset LAKI_ZDOTDIR
else
  unset ZDOTDIR
fi
{
  [[ ! -r "${'$'}{ZDOTDIR-$HOME}/.zshenv" ]] || source "${'$'}{ZDOTDIR-$HOME}/.zshenv"
} always {
  if [[ -o interactive ]]; then
    _laki_first() {
      local f
      precmd_functions=("${'$'}{(@)precmd_functions:#_laki_first}")
      [[ -z "${'$'}{ITERM_SHELL_INTEGRATION_INSTALLED-}${'$'}{VSCODE_SHELL_INTEGRATION-}" && "${'$'}{PS1-}" != *']133;'* ]] || return 0
      for f in precmd preexec "${'$'}{precmd_functions[@]}" "${'$'}{preexec_functions[@]}"; do
        [[ "${'$'}{functions[$f]-}" != *']133;'* ]] || return 0
      done
      preexec_functions+=(_laki_preexec)
      _laki_precmd
    }
    _laki_precmd() {
      builtin printf '\e]133;D;%s\a\e]133;A\a' $? > /dev/tty
      [[ ! -o prompt_percent || "${'$'}{PS1-}" == *']133;B'* ]] || PS1+=$'%{\e]133;B\a%}'
      [[ "${'$'}{precmd_functions[-1]-}" == _laki_precmd ]] || precmd_functions=("${'$'}{(@)precmd_functions:#_laki_precmd}" _laki_precmd)
    }
    _laki_preexec() { builtin printf '\e]133;C\a' > /dev/tty }
    typeset -ga precmd_functions preexec_functions
    precmd_functions+=(_laki_first)
  fi
}
`
// What a login bash reads, then the hooks. PS0 (bash 4.4) says a command runs; macOS's 3.2 has none: a DEBUG trap, unless you
// have one. To /dev/tty: in "{ …; } > file" the trap's own output would be the file's.
// ponytail: not a login shell to bash (shopt login_shell is off, .bash_logout isn't read); 3.2's ( … ) gets no mark
const BASH = String.raw`# Laki's, for its shell tabs (Settings › Terminal › Mark commands in the shell). Written again at each start
[ ! -r /etc/profile ] || . /etc/profile
for _laki_f in ~/.bash_profile ~/.bash_login ~/.profile; do
  if [ -r "$_laki_f" ]; then . "$_laki_f"; break; fi
done
unset _laki_f
if [ -z "${'$'}{ITERM_SHELL_INTEGRATION_INSTALLED-}${'$'}{VSCODE_SHELL_INTEGRATION-}" ] && [[ "$(declare -f)${'$'}{PS1-}${'$'}{PS0-}${'$'}{PROMPT_COMMAND-}" != *']133;'* ]]; then
  _laki_pre() { local s=$?; _laki_at=; printf '\033]133;D;%s\007' "$s" > /dev/tty; return "$s"; }
  _laki_post() {
    printf '\033]133;A\007' > /dev/tty
    case "${'$'}{PS1-}" in *']133;B'*) ;; *) PS1="${'$'}{PS1-}"$'\\[\033]133;B\007\\]' ;; esac
    _laki_at=1
  }
  _laki_run() { [ -z "$_laki_at" ] || [ -n "${'$'}{COMP_LINE-}${'$'}{READLINE_LINE+x}" ] || [ "$BASH_COMMAND" = _laki_pre ] || { _laki_at=; printf '\033]133;C\007' > /dev/tty; }; }
  _laki_at=
  if (( BASH_VERSINFO[0] * 100 + BASH_VERSINFO[1] >= 404 )); then PS0=$'\033]133;C\007'"${'$'}{PS0-}"; _laki_ok=1
  elif [ -z "$(trap -p DEBUG)" ]; then trap '_laki_run "$_"' DEBUG; _laki_ok=1
  fi
  if [ -n "${'$'}{_laki_ok-}" ]; then
    if [[ "$(declare -p PROMPT_COMMAND 2> /dev/null)" == 'declare -a'* ]]; then PROMPT_COMMAND=(_laki_pre "${'$'}{PROMPT_COMMAND[@]}" _laki_post)
    else PROMPT_COMMAND=$'_laki_pre\n'"${'$'}{PROMPT_COMMAND-}"$'\n_laki_post'
    fi
  fi
  unset _laki_ok
fi
`
// fish 4 marks its commands itself
const FISH = String.raw`if string match -qr '^[0-3]\.' -- $version; and not set -q ITERM_SHELL_INTEGRATION_INSTALLED; and not set -q VSCODE_SHELL_INTEGRATION; and not functions fish_prompt | string match -q '*]133;*'
  functions -c fish_prompt _laki_fish_prompt
  function fish_prompt; _laki_fish_prompt; printf '\e]133;B\a'; end
  function _laki_a --on-event fish_prompt; printf '\e]133;A\a'; end
  function _laki_c --on-event fish_preexec; printf '\e]133;C\a'; end
  function _laki_d --on-event fish_postexec; printf '\e]133;D;%s\a' $status; end
end`

const at = () => join(dir, 'shell')
export type ShellMarks = { args: string[]; zdot?: string }
export function shellMarks(path: string): ShellMarks | undefined {
  const name = path.split('/').pop()
  if (name === 'fish') return { args: ['-l', '-C', FISH] }
  if (name !== 'zsh' && name !== 'bash') return
  const [folder, file, text] = name === 'zsh' ? [join(at(), 'zsh'), '.zshenv', ZSH] : [at(), 'bashrc', BASH]
  try {
    mkdirSync(folder, { recursive: true, mode: 0o700 })
    let had = ''
    try {
      had = readFileSync(join(folder, file), 'utf8')
    } catch {} // not written yet
    if (had !== text) writeAtomic(join(folder, file), text, 0o600)
  } catch (e) {
    return void log(`the shell's marks: ${(e as Error).message}`)
  }
  return name === 'zsh' ? { args: ['-l'], zdot: folder } : { args: ['--rcfile', join(folder, file), '-i'] }
}
// a tab's environment with zsh's folder in it, yours beside it for .zshenv to put back
export const markedEnv = (env: Record<string, string>, m?: ShellMarks): Record<string, string> =>
  m?.zdot ? { ...env, ZDOTDIR: m.zdot, ...(env.ZDOTDIR !== undefined && env.ZDOTDIR !== m.zdot && { LAKI_ZDOTDIR: env.ZDOTDIR }) } : env

// Local Whisper's language and server (Settings › Voice › Local Whisper, daemon/voiceLocal.ts): pure, so Settings
// checks a field as you type and test:fast covers it
// a language code (en, uk, yue…) or auto: anything else is auto
export const whisperLang = (v?: unknown) => (typeof v === 'string' && /^[a-z]{2,3}$/.test(v.trim()) ? v.trim() : 'auto')
// a whisper-server of your own on this Mac (whisper.cpp's, http://127.0.0.1:8178/inference): http(s) to 127.0.0.1,
// localhost or ::1 only, no user or password in it, so a recording never leaves the Mac; else undefined
export function whisperUrl(v?: unknown): URL | undefined {
  if (typeof v !== 'string' || !v.trim()) return undefined
  try {
    const u = new URL(v.trim())
    return /^https?:$/.test(u.protocol) && ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname) && !u.username && !u.password ? u : undefined
  } catch {
    return undefined
  }
}
// the program's arguments: whisper.cpp's whisper-cli takes -l (auto too), mlx_whisper --language only when one's set
export function whisperArgs(o: { kind: 'whisper.cpp' | 'mlx'; file: string; dir: string; model?: string; prompt: string; lang: string }): string[] {
  const { kind, file, dir, model, prompt, lang } = o
  return kind === 'mlx'
    ? [file, '--output-dir', dir, '--output-name', 'out', '--output-format', 'txt', '--verbose', 'False', ...(model ? ['--model', model] : []), ...(lang !== 'auto' ? ['--language', lang] : []), ...(prompt ? ['--initial-prompt', prompt] : [])]
    : ['-m', model!, '-f', file, '-otxt', '-of', `${dir}/out`, '-np', '-nt', '-l', lang, ...(prompt ? ['--prompt', prompt] : [])]
}

// Local Whisper's language, server and arguments (src/shared/whisper.ts)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { whisperArgs, whisperLang, whisperUrl } from '../src/shared/whisper.ts'

test('whisperLang: a 2 or 3 letter code, else auto', () => {
  assert.deepEqual(['en', ' uk ', 'yue', 'auto', 'EN', 'english', 'e', '', undefined, 3].map(whisperLang), ['en', 'uk', 'yue', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto'])
})

test('whisperUrl: http(s) to this Mac only, no credentials', () => {
  const ok = ['http://127.0.0.1:8178/inference', 'http://localhost:8080/inference', 'https://localhost/x', 'http://[::1]:9000/inference']
  const no = ['http://192.168.1.4:8178/inference', 'http://localhost.evil.com/inference', 'http://127.0.0.1.nip.io/', 'file:///tmp/x', 'ftp://127.0.0.1/', 'http://user:pw@127.0.0.1:8178/', 'http://0.0.0.0:8178/', 'not a url', '', undefined]
  assert.deepEqual(ok.map(u => !!whisperUrl(u)), ok.map(() => true))
  assert.deepEqual(no.map(u => !!whisperUrl(u)), no.map(() => false))
})

test("whisperArgs: whisper-cli's -l always, mlx_whisper's --language only when set; the prompt and model when there", () => {
  const cpp = whisperArgs({ kind: 'whisper.cpp', file: '/t/in.wav', dir: '/t', model: '/m/ggml-base.bin', prompt: 'Laki, pnpm', lang: 'uk' })
  assert.deepEqual(cpp, ['-m', '/m/ggml-base.bin', '-f', '/t/in.wav', '-otxt', '-of', '/t/out', '-np', '-nt', '-l', 'uk', '--prompt', 'Laki, pnpm'])
  assert.deepEqual(whisperArgs({ kind: 'whisper.cpp', file: 'f', dir: 'd', model: 'm', prompt: '', lang: 'auto' }).slice(-2), ['-l', 'auto'])
  const mlx = whisperArgs({ kind: 'mlx', file: '/t/in.wav', dir: '/t', prompt: '', lang: 'auto' })
  assert.ok(!mlx.includes('--language') && !mlx.includes('--model') && !mlx.includes('--initial-prompt'))
  assert.deepEqual(whisperArgs({ kind: 'mlx', file: 'f', dir: 'd', model: 'mlx-community/whisper-small', prompt: 'x', lang: 'de' }).slice(-6), ['--model', 'mlx-community/whisper-small', '--language', 'de', '--initial-prompt', 'x'])
})

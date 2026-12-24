// V15: macOS 26's app icon (electron-builder's afterPack, before signing): build/Laki.icon, Icon Composer's document
// (layers from build/icon/*.svg: the fill, the caret, the sun; a dark fill; the sun a little fainter tinted), compiled
// by Xcode 26's actool into Contents/Resources/Assets.car, Info.plist's CFBundleIconName pointing at it. macOS 26 draws
// that (light, dark, tinted, clear); macOS 15 and earlier keep CFBundleIconFile, build/icon.icns (scripts/icon.swift).
// Not mac.icon = the .icon: electron-builder then makes the .icns from it too and fails without Xcode 26. No Xcode 26
// (or not a Mac build): the .icns alone, said in one line. A custom Dock icon (Settings, dock.ts) still overrides both
const { execFileSync } = require('node:child_process')
const { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')

// Laki Node (docs/dev/helper.md): what runs as node (the daemon, the CLI, hooks, laki mcp, the pty host, extensions'
// scripts: src/shared/helper.ts) runs on a binary of its own, as the app's binary has the runAsNode fuse off. macOS:
// Contents/Frameworks/Laki Node.app, the app's own stub (it finds its framework beside it: Contents/Frameworks) with a
// copy of Electron's framework, fuse on: only what node needs of it (the binary, ICU's data, V8's snapshot, the
// libraries it links), not Chromium's pages, locales or GPU libraries; its own bundle id (<appId>.node), no privacy usage
// strings, no Dock icon. Linux: <exe>-node beside the app's binary (its resources are beside it too). Before
// electron-builder's fuses and signing: it signs this with the rest; the copy's fuses are the app's but runAsNode
const NODE_APP = 'Laki Node'
async function nodeFuses(ctx, at) {
  const cfg = await ctx.packager.generateFuseConfig({ ...ctx.packager.config.electronFuses, runAsNode: true })
  await require('@electron/fuses').flipFuses(at, cfg)
}
// none made: the app's binary runs no node (its runAsNode fuse off), so neither would its daemon: the build stops. With
// the fuse on (the back out: docs/dev/helper.md) the app's binary runs it, said in one line
function noNode(ctx, why) {
  if (ctx.packager.config.electronFuses?.runAsNode === false) throw new Error(`${NODE_APP}: ${why}, and the app's runAsNode fuse is off: its daemon couldn't start`)
  console.log(`  • ${NODE_APP} skipped: ${why}`)
}
async function nodeHelper(ctx, app) {
  const fw = join(app, 'Contents/Frameworks')
  const exe = ctx.packager.appInfo.productFilename
  const plistFrom = join(fw, `${exe} Helper.app/Contents/Info.plist`)
  const efw = join(fw, 'Electron Framework.framework')
  if (!existsSync(plistFrom) || !existsSync(efw)) return noNode(ctx, 'no helper app or framework to copy')
  const to = join(fw, `${NODE_APP}.app`)
  rmSync(to, { recursive: true, force: true })
  mkdirSync(join(to, 'Contents/MacOS'), { recursive: true })
  copyFileSync(join(app, 'Contents/MacOS', exe), join(to, 'Contents/MacOS', NODE_APP))
  const plist = join(to, 'Contents/Info.plist')
  copyFileSync(plistFrom, plist)
  const pb = (cmd, ok = false) => {
    try {
      execFileSync('/usr/libexec/PlistBuddy', ['-c', cmd, plist], { stdio: 'ignore' })
    } catch (e) {
      if (!ok) throw e
    }
  }
  const set = (k, v, type = 'string') => (pb(`Delete :${k}`, true), pb(`Add :${k} ${type} ${v}`))
  set('CFBundleIdentifier', `${ctx.packager.appInfo.id}.node`)
  set('CFBundleName', NODE_APP)
  set('CFBundleDisplayName', NODE_APP)
  set('CFBundleExecutable', NODE_APP)
  set('LSUIElement', 'true', 'bool')
  const keys = execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Print', plist], { encoding: 'utf8' }).match(/^\s{4}(NS\w+UsageDescription)\b/gm) ?? []
  for (const k of keys) pb(`Delete :${k.trim()}`, true)
  const from = join(efw, 'Versions/A')
  const fwTo = join(to, 'Contents/Frameworks/Electron Framework.framework')
  const a = join(fwTo, 'Versions/A')
  for (const d of ['Resources', 'Libraries']) mkdirSync(join(a, d), { recursive: true })
  copyFileSync(join(from, 'Electron Framework'), join(a, 'Electron Framework'))
  for (const f of readdirSync(join(from, 'Resources'))) if (f === 'icudtl.dat' || f === 'Info.plist' || /^v8_context_snapshot.*\.bin$/.test(f)) copyFileSync(join(from, 'Resources', f), join(a, 'Resources', f))
  for (const f of readdirSync(join(from, 'Libraries'))) if (f.endsWith('.dylib') && !/swiftshader|EGL|GLES/i.test(f)) copyFileSync(join(from, 'Libraries', f), join(a, 'Libraries', f)) // libffmpeg: linked
  symlinkSync('A', join(fwTo, 'Versions/Current'))
  for (const l of ['Electron Framework', 'Resources', 'Libraries']) symlinkSync(`Versions/Current/${l}`, join(fwTo, l))
  for (const f of readdirSync(fw)) if (f.endsWith('.framework') && f !== 'Electron Framework.framework') cpSync(join(fw, f), join(to, 'Contents/Frameworks', f), { recursive: true, verbatimSymlinks: true }) // Squirrel's: the framework links them
  await nodeFuses(ctx, to)
  console.log(`  • ${NODE_APP}: Contents/Frameworks/${NODE_APP}.app`)
}
async function nodeHelperLinux(ctx) {
  const exe = join(ctx.appOutDir, ctx.packager.executableName)
  if (!existsSync(exe)) return noNode(ctx, `no ${exe}`)
  copyFileSync(exe, `${exe}-node`)
  chmodSync(`${exe}-node`, 0o755)
  await nodeFuses(ctx, `${exe}-node`)
  console.log(`  • ${NODE_APP}: ${ctx.packager.executableName}-node`)
}

// Laki Speech (native/laki-speech.swift): the talk key's on-device engine, built with swiftc for this build's arch
// (electron-builder's Arch: 1 x64, 3 arm64) into Contents/MacOS/laki-speech, signed with the rest (the release's
// entitlementsInherit gives it audio-input). No swiftc here (Xcode's command line tools): left out, said in one line;
// the talk key then has Cloud only. Laki Haptic (native/laki-haptic.swift) the same way: the trackpad's taps; none: no taps
function swiftHelper(ctx, app, name, title, without) {
  const arch = ctx.arch === 1 ? 'x86_64' : 'arm64'
  try {
    execFileSync('xcrun', ['swiftc', '-O', '-swift-version', '5', '-target', `${arch}-apple-macos13.0`, '-o', join(app, `Contents/MacOS/${name}`), join(ctx.packager.projectDir, `native/${name}.swift`)], { stdio: ['ignore', 'ignore', 'pipe'] })
    execFileSync('codesign', ['--force', '--sign', '-', join(app, `Contents/MacOS/${name}`)], { stdio: 'ignore' }) // the linker signs arm64 code only: the app's binary is signed before this one, and refuses an unsigned one beside it (x64). Signed again with the rest
    console.log(`  • ${title}: Contents/MacOS/${name} (${arch})`)
  } catch (e) {
    console.log(`  • ${title} skipped: no swiftc here (${String(e.stderr || e.message).trim().split('\n')[0].slice(0, 120)}); ${without}`)
  }
}
// Laki Glass (V1, native/laki-glass.mm): macOS 26's Liquid Glass under the window, a Node-API addon main loads on Darwin
// 25+, built with Xcode's clang++ for this build's arch into Contents/Resources/native/laki-glass.node, signed with the
// rest. Only with a macOS 26 SDK or newer (an older one has no NSGlassEffectView to try); none: the vibrancy, said in one line
function sdkVersion() {
  try {
    return execFileSync('xcrun', ['--sdk', 'macosx', '--show-sdk-version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return ''
  }
}
function glassAddon(ctx, app) {
  const arch = ctx.arch === 1 ? 'x86_64' : 'arm64'
  const sdk = sdkVersion()
  if ((Number.parseInt(sdk, 10) || 0) < 26) return console.log(`  • Laki Glass skipped: no macOS 26 SDK here (${sdk || 'no Xcode'}), the vibrancy alone`)
  const out = join(app, 'Contents/Resources/native')
  mkdirSync(out, { recursive: true })
  try {
    execFileSync('xcrun', ['clang++', '-std=c++17', '-ObjC++', '-fobjc-arc', '-O2', '-bundle', '-undefined', 'dynamic_lookup', '-target', `${arch}-apple-macos13.0`, '-framework', 'AppKit', '-o', join(out, 'laki-glass.node'), join(ctx.packager.projectDir, 'native/laki-glass.mm')], { stdio: ['ignore', 'ignore', 'pipe'] })
    console.log(`  • Laki Glass: Contents/Resources/native/laki-glass.node (${arch}, SDK ${sdk})`)
  } catch (e) {
    rmSync(out, { recursive: true, force: true })
    console.log(`  • Laki Glass skipped: clang++ failed (${String(e.stderr || e.message).trim().split('\n')[0].slice(0, 120)}), the vibrancy alone`)
  }
}
exports.default = async function afterPack(ctx) {
  if (ctx.electronPlatformName === 'linux') return nodeHelperLinux(ctx)
  if (ctx.electronPlatformName !== 'darwin') return
  await nodeHelper(ctx, join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.app`))
  swiftHelper(ctx, join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.app`), 'laki-speech', 'Laki Speech', 'the talk key has Cloud only')
  swiftHelper(ctx, join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.app`), 'laki-haptic', 'Laki Haptic', 'no trackpad taps')
  // Laki Model (F18, native/laki-model.swift): Apple's on-device model, its framework in a macOS 26 SDK or newer only (linked
  // weakly: an older macOS starts it and reads unsupported)
  if ((Number.parseInt(sdkVersion(), 10) || 0) >= 26) swiftHelper(ctx, join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.app`), 'laki-model', 'Laki Model', "no quick asks on Apple's model")
  else console.log("  • Laki Model skipped: no macOS 26 SDK here, no quick asks on Apple's model")
  glassAddon(ctx, join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.app`))
  let v = ''
  try {
    v = execFileSync('xcrun', ['actool', '--version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  } catch {}
  const major = Number(/short-bundle-version<\/key>\s*<string>(\d+)/.exec(v)?.[1] ?? 0)
  if (major < 26) return console.log('  • macOS 26 icon skipped: no Xcode 26 (actool) here, the .icns alone')
  const app = join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.app`)
  const tmp = mkdtempSync(join(tmpdir(), 'laki-icon-'))
  try {
    execFileSync('xcrun', ['actool', join(ctx.packager.projectDir, 'build/Laki.icon'), '--compile', tmp, '--platform', 'macosx', '--minimum-deployment-target', '13.0', '--app-icon', 'Laki', '--include-all-app-icons', '--output-partial-info-plist', join(tmp, 'info.plist'), '--output-format', 'human-readable-text', '--errors'], { stdio: ['ignore', 'ignore', 'inherit'] })
    copyFileSync(join(tmp, 'Assets.car'), join(app, 'Contents/Resources/Assets.car'))
    const plist = join(app, 'Contents/Info.plist')
    try {
      execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Set :CFBundleIconName Laki', plist], { stdio: 'ignore' })
    } catch {
      execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Add :CFBundleIconName string Laki', plist])
    }
    console.log('  • macOS 26 icon: Assets.car from build/Laki.icon')
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

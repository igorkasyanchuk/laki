// Laki Haptic: a Force Touch trackpad's tap for the app (a swipe's action arming, a split's snap, an Allow). main
// (src/main/index.ts haptic) starts it on the first one and keeps it till Laki quits: one word a line on stdin,
// alignment, levelChange or generic (anything else skipped); stdin's end ends it. Built by scripts/after-pack.cjs into
// Contents/MacOS/laki-haptic. macOS plays it only with a finger on the trackpad, and may only for the frontmost app.
// stdin is read off the main thread, each tap played on it (AppKit's main queue, kept running by dispatchMain)
//
//   laki-haptic --version     {"version":"1"}
import AppKit

if CommandLine.arguments.dropFirst().first == "--version" {
  print("{\"version\":\"1\"}")
  exit(0)
}
let patterns: [String: NSHapticFeedbackManager.FeedbackPattern] = ["alignment": .alignment, "levelChange": .levelChange, "generic": .generic]
DispatchQueue.global().async {
  while let line = readLine() {
    if let p = patterns[line.trimmingCharacters(in: .whitespaces)] { DispatchQueue.main.async { NSHapticFeedbackManager.defaultPerformer.perform(p, performanceTime: .now) } }
  }
  DispatchQueue.main.async { exit(0) }
}
dispatchMain()

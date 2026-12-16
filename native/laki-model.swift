// Laki Model: Apple's on-device language model (Apple Intelligence's, the FoundationModels framework) for Laki AI's quick
// asks (Settings › AI › Quick asks on this Mac): free, offline, nothing leaves the Mac. The daemon (src/daemon/appleModel.ts)
// starts it for each ask. Built by scripts/after-pack.cjs into Contents/MacOS/laki-model with a macOS 26 SDK or newer.
//
// One JSON request on stdin, one JSON answer on stdout:
//   {"op":"status"}                                     {"state":"ready"|"unsupported"|"disabled"|"downloading","context":4096}
//   {"op":"complete","system":"…","prompt":"…","maxChars":8000}   {"text":"…"} or {"error":"…","code":"…"}
// code: a state above, "long" (the prompt doesn't fit: maxChars, or the model's context), "refused", "failed". No tools,
// no network, no files
import Foundation
#if canImport(FoundationModels)
import FoundationModels
#endif

func say(_ o: [String: Any], _ status: Int32 = 0) -> Never {
  if let d = try? JSONSerialization.data(withJSONObject: o) { FileHandle.standardOutput.write(d + Data("\n".utf8)) }
  exit(status)
}
func fail(_ msg: String, _ code: String) -> Never { say(["error": msg, "code": code], 1) }

let req = (try? JSONSerialization.jsonObject(with: FileHandle.standardInput.readDataToEndOfFile())) as? [String: Any] ?? [:]
let op = req["op"] as? String
guard op == "status" || op == "complete" else { fail("op: status or complete", "failed") }

#if canImport(FoundationModels)
@available(macOS 26.0, *)
func state() -> String {
  switch SystemLanguageModel.default.availability {
  case .available: return "ready"
  case .unavailable(.appleIntelligenceNotEnabled): return "disabled"
  case .unavailable(.modelNotReady): return "downloading"
  default: return "unsupported"
  }
}
@available(macOS 26.0, *)
func context() -> Int {
  if #available(macOS 26.4, *) { return SystemLanguageModel.default.contextSize }
  return 4096
}
@available(macOS 26.0, *)
func complete() async {
  let now = state()
  if now != "ready" { fail("Apple's model isn't ready: \(now)", now) }
  guard let prompt = req["prompt"] as? String, !prompt.isEmpty else { fail("no prompt", "failed") }
  let system = req["system"] as? String ?? ""
  if let max = req["maxChars"] as? Int, prompt.count + system.count > max { fail("over \(max) characters", "long") }
  do {
    let session = LanguageModelSession(instructions: system)
    let r = try await session.respond(to: prompt, options: GenerationOptions(temperature: 0))
    say(["text": r.content])
  } catch LanguageModelSession.GenerationError.exceededContextWindowSize {
    fail("over the model's context", "long")
  } catch LanguageModelSession.GenerationError.guardrailViolation {
    fail("Apple's model won't answer this", "refused")
  } catch {
    fail(error.localizedDescription, "failed")
  }
}
#endif

#if canImport(FoundationModels)
if #available(macOS 26.0, *) {
  if op == "status" { say(["state": state(), "context": context()]) }
  Task { await complete() }
  dispatchMain()
}
#endif
if op == "status" { say(["state": "unsupported"]) }
fail("Apple's model needs macOS 26 and Apple Intelligence", "unsupported")

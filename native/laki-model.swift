// Laki Model: Apple's on-device language model (Apple Intelligence's, the FoundationModels framework) for Laki AI's quick
// asks (Settings › AI › Quick asks on this Mac): free, offline, nothing leaves the Mac. The daemon (src/daemon/appleModel.ts)
// starts it. Built by scripts/after-pack.cjs into Contents/MacOS/laki-model with a macOS 26 SDK or newer.
//
// One JSON request on stdin, one JSON answer on stdout:
//   {"op":"status"}                                     {"state":"ready"|"unsupported"|"disabled"|"downloading","context":4096}
//   {"op":"complete","system":"…","prompt":"…","maxChars":8000}   {"text":"…"} or {"error":"…","code":"…"}
// code: a state above, "long" (the prompt doesn't fit: maxChars, or the model's context), "refused", "failed". No tools,
// no network, no files.
// --serve (F25): a request a line, an answer a line, one after the other, until stdin ends or nothing came for 5 minutes
// (LAKI_APPLE_IDLE_MS): the next ask needn't start it again
import Foundation
#if canImport(FoundationModels)
import FoundationModels
#endif

typealias Answer = [String: Any]
func say(_ o: Answer) {
  if let d = try? JSONSerialization.data(withJSONObject: o) { FileHandle.standardOutput.write(d + Data("\n".utf8)) }
}
func no(_ msg: String, _ code: String) -> Answer { ["error": msg, "code": code] }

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
func complete(_ req: Answer) async -> Answer {
  let now = state()
  if now != "ready" { return no("Apple's model isn't ready: \(now)", now) }
  guard let prompt = req["prompt"] as? String, !prompt.isEmpty else { return no("no prompt", "failed") }
  let system = req["system"] as? String ?? ""
  if let max = req["maxChars"] as? Int, prompt.count + system.count > max { return no("over \(max) characters", "long") }
  do {
    let session = LanguageModelSession(instructions: system) // one of its own each time: no ask hears another's
    let r = try await session.respond(to: prompt, options: GenerationOptions(temperature: 0))
    return ["text": r.content]
  } catch LanguageModelSession.GenerationError.exceededContextWindowSize {
    return no("over the model's context", "long")
  } catch LanguageModelSession.GenerationError.guardrailViolation {
    return no("Apple's model won't answer this", "refused")
  } catch {
    return no(error.localizedDescription, "failed")
  }
}
#endif

func answer(_ data: Data) async -> Answer {
  let req = (try? JSONSerialization.jsonObject(with: data)) as? Answer ?? [:]
  let op = req["op"] as? String
  guard op == "status" || op == "complete" else { return no("op: status or complete", "failed") }
  #if canImport(FoundationModels)
  if #available(macOS 26.0, *) { return op == "status" ? ["state": state(), "context": context()] : await complete(req) }
  #endif
  return op == "status" ? ["state": "unsupported"] : no("Apple's model needs macOS 26 and Apple Intelligence", "unsupported")
}

// stdin's lines, read on a thread of their own: the idle clock and the model's work go on meanwhile
func serve() {
  let idle = Double(ProcessInfo.processInfo.environment["LAKI_APPLE_IDLE_MS"] ?? "").map { $0 / 1000 } ?? 300
  var quit: DispatchWorkItem? // main queue only
  let arm = {
    let w = DispatchWorkItem { exit(0) }
    quit = w
    DispatchQueue.main.asyncAfter(deadline: .now() + idle, execute: w)
  }
  DispatchQueue.main.async { arm() }
  Thread.detachNewThread {
    let ready = DispatchSemaphore(value: 0)
    while let line = readLine(strippingNewline: true) {
      if line.isEmpty { continue }
      DispatchQueue.main.sync { quit?.cancel() }
      Task.detached {
        say(await answer(Data(line.utf8)))
        ready.signal()
      }
      ready.wait()
      DispatchQueue.main.async { arm() }
    }
    exit(0)
  }
}

if CommandLine.arguments.contains("--serve") {
  serve()
} else {
  let data = FileHandle.standardInput.readDataToEndOfFile()
  Task.detached {
    let a = await answer(data)
    say(a)
    exit(a["error"] == nil ? 0 : 1)
  }
}
dispatchMain()

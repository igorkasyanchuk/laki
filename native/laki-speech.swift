// Laki Speech: the talk key's on-device engine (Settings › Voice › Talk key › On this Mac). Apple's Speech framework with
// on-device recognition required (nothing leaves the Mac), the microphone through AVAudioEngine. main (src/main/index.ts)
// starts it, so its privacy grants are Laki's. Built by scripts/after-pack.cjs into Contents/MacOS/laki-speech.
//
//   laki-speech --version     {"version":"1"}
//   laki-speech --locales     {"locales":[…]}: the ones this Mac recognizes on device
//   laki-speech [--wav <path>] <locale> [words…]   listens: JSON lines {"level":0…1}, {"partial":"…"}, {"final":"…"}, {"error":"…","code":"…"}
//
// --wav: what it hears goes to that file too, 16 kHz mono 16-bit (Settings › Voice › Live transcription: the cloud or a
// Whisper writes the exact text from it; main makes its folder and deletes it).
// A line on stdin (or its end), or SIGTERM, stops it: the final text, then exit 0. src/shared/speech.ts reads the lines
import AVFoundation
import Foundation
import Speech

let VERSION = "1"
setvbuf(stdout, nil, _IOLBF, 0)

func say(_ o: [String: Any]) {
  guard let d = try? JSONSerialization.data(withJSONObject: o), let s = String(data: d, encoding: .utf8) else { return }
  print(s)
  fflush(stdout)
}
func fail(_ msg: String, _ code: String, _ status: Int32 = 1) -> Never {
  say(["error": msg, "code": code])
  exit(status)
}

var args = Array(CommandLine.arguments.dropFirst())
if args.first == "--version" {
  say(["version": VERSION])
  exit(0)
}
if args.first == "--locales" {
  let ids = SFSpeechRecognizer.supportedLocales().map { $0.identifier }.sorted()
  say(["locales": ids.filter { SFSpeechRecognizer(locale: Locale(identifier: $0))?.supportsOnDeviceRecognition == true }])
  exit(0)
}

var wavPath: String?
if args.first == "--wav", args.count > 1 {
  wavPath = args[1]
  args.removeFirst(2)
}
let id = args.first ?? Locale.current.identifier
guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: id)) else { fail("No speech recognition for \(id)", "locale", 2) }
guard recognizer.supportsOnDeviceRecognition else { fail("\(id) isn't recognized on this Mac", "no-on-device", 2) }

// the grants: asked once by macOS, as Laki (the responsible app)
let asked = DispatchSemaphore(value: 0)
var speechOk = false
SFSpeechRecognizer.requestAuthorization { s in
  speechOk = s == .authorized
  asked.signal()
}
asked.wait()
if !speechOk { fail("Speech recognition is off for Laki: System Settings › Privacy & Security › Speech Recognition", "denied", 3) }
var micOk = false
AVCaptureDevice.requestAccess(for: .audio) { ok in
  micOk = ok
  asked.signal()
}
asked.wait()
if !micOk { fail("The microphone is off for Laki: System Settings › Privacy & Security › Microphone", "mic-denied", 3) }

func newRequest() -> SFSpeechAudioBufferRecognitionRequest {
  let r = SFSpeechAudioBufferRecognitionRequest()
  r.requiresOnDeviceRecognition = true
  r.shouldReportPartialResults = true
  if #available(macOS 13, *) { r.addsPunctuation = true }
  // #V9: the words to expect after the locale (your words and the project's: names, branches): the recognizer favors them
  r.contextualStrings = Array(args.dropFirst().prefix(100))
  return r
}
// one request and its task at a time: Apple ends one after a minute or so, the next goes on from there (listen), on the
// same microphone and recording. The tap's thread reads request, the main one sets it
let requestLock = NSLock()
var request = newRequest()
var task: SFSpeechRecognitionTask?

let engine = AVAudioEngine()
let input = engine.inputNode
var confirmed = "" // what the requests before heard
var heard = "" // this one's best transcription so far
func said() -> String { [confirmed, heard].filter { !$0.isEmpty }.joined(separator: " ") }
var stopping = false
var levelAt = Date.distantPast
// the recording: written on the tap's thread, closed (its header's sizes filled in) before any exit
let wavLock = NSLock()
let WAV_MAX = (18 << 20) - 65536 // bytes: what main takes (speech.ts WAV_MAX), less the header
var wavBytes = 0
var wav: AVAudioFile?
var toWav: AVAudioConverter?
if let w = wavPath {
  umask(0o077)
  let pcm: [String: Any] = [AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: 16000, AVNumberOfChannelsKey: 1, AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false, AVLinearPCMIsBigEndianKey: false]
  wav = try? AVAudioFile(forWriting: URL(fileURLWithPath: w), settings: pcm)
  toWav = wav.flatMap { AVAudioConverter(from: input.outputFormat(forBus: 0), to: $0.processingFormat) }
}
func record(_ b: AVAudioPCMBuffer) {
  wavLock.lock()
  defer { wavLock.unlock() }
  guard let f = wav, let c = toWav, let out = AVAudioPCMBuffer(pcmFormat: f.processingFormat, frameCapacity: AVAudioFrameCount(Double(b.frameLength) * 16000 / b.format.sampleRate) + 64) else { return }
  var given = false
  var e: NSError?
  c.convert(to: out, error: &e) { _, status in
    status.pointee = given ? .noDataNow : .haveData
    defer { given = true }
    return given ? nil : b
  }
  guard e == nil, out.frameLength > 0 else { return }
  wavBytes += Int(out.frameLength) * 2
  if wavBytes > WAV_MAX { // main stops it at 9 minutes, before this: here, if it didn't
    wav = nil
    return DispatchQueue.main.async { stop() }
  }
  try? f.write(from: out)
}
func closeWav() {
  wavLock.lock()
  wav = nil
  wavLock.unlock()
}
func finish() -> Never {
  closeWav()
  say(["final": said()])
  exit(0)
}
input.installTap(onBus: 0, bufferSize: 1024, format: input.outputFormat(forBus: 0)) { buffer, _ in
  requestLock.lock()
  request.append(buffer)
  requestLock.unlock()
  record(buffer)
  guard Date().timeIntervalSince(levelAt) > 0.08, let ch = buffer.floatChannelData?[0], buffer.frameLength > 0 else { return }
  levelAt = Date()
  var sum: Float = 0
  for i in 0..<Int(buffer.frameLength) { sum += ch[i] * ch[i] }
  say(["level": min(1, Double(sqrt(sum / Float(buffer.frameLength))) * 5)]) // speech's RMS is small: about the pill's scale
}
engine.prepare()
do { try engine.start() } catch { fail("The microphone: \(error.localizedDescription)", "mic", 4) }

var turn = 0 // the request under way: a late word of one before is dropped
var quick = 0 // requests in a row that ended as they started
func listen() {
  turn += 1
  let mine = turn
  let began = Date()
  // it ended by itself (its minute, a pause) while you talk: its words kept, a new request. Several at once: it's broken
  let next = {
    quick = Date().timeIntervalSince(began) < 2 ? quick + 1 : 0
    if quick > 3 { finish() }
    confirmed = said()
    heard = ""
    requestLock.lock()
    request = newRequest()
    requestLock.unlock()
    listen()
  }
  task = recognizer.recognitionTask(with: request) { result, error in
    guard mine == turn else { return }
    if let r = result {
      let text = r.bestTranscription.formattedString
      if !text.isEmpty { heard = text }
      if !r.isFinal {
        say(["partial": said()])
      } else if stopping {
        finish()
      } else {
        return next()
      }
    }
    if let e = error {
      if stopping { finish() }
      // no word yet, and not its minute of silence: it can't listen here, and why
      if said().isEmpty, Date().timeIntervalSince(began) < 30 { fail(e.localizedDescription, "recognition", 5) }
      next()
    }
  }
}
listen()

func stop() {
  if stopping { return }
  stopping = true
  engine.stop()
  input.removeTap(onBus: 0)
  request.endAudio()
  DispatchQueue.main.asyncAfter(deadline: .now() + 3) { // no final in 3 s: what it had
    task?.cancel()
    finish()
  }
}
signal(SIGTERM, SIG_IGN)
let term = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main)
term.setEventHandler { stop() }
term.resume()
DispatchQueue.global().async {
  _ = readLine() // a line, or stdin's end (main gone): stop
  DispatchQueue.main.async { stop() }
}
dispatchMain()

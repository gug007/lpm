import AVFoundation
import XCTest
@testable import LpmMobile

/// A take the Mac transcribes, through a link that drops: the phone keeps what was
/// said until the words are in.
@MainActor
final class ComputerDictationTests: XCTestCase {
    private final class FakeLink: DictationLink {
        struct Take {
            let id: String
            var pieces: [String] = []
            var stopped = false
            var cancelled = false
        }

        var takes: [Take] = []
        var leaving: [@MainActor () -> Void] = []
        var holdsPieces = false

        func dictateStart(_ id: String, hint: String?) { takes.append(Take(id: id)) }
        func dictateAudio(_ id: String, pcm: String, sent: @escaping @MainActor () -> Void) {
            takes[takes.count - 1].pieces.append(pcm)
            if holdsPieces { leaving.append(sent) } else { DispatchQueue.main.async(execute: sent) }
        }
        func dictateStop(_ id: String) { takes[takes.count - 1].stopped = true }
        func dictateCancel(_ id: String) { takes[takes.count - 1].cancelled = true }
    }

    private final class FakeMicrophone: DictationSource {
        var deliver: ((AVAudioPCMBuffer) -> Void)?
        var listening = false
        private var said = 0

        func allowed() async -> Bool { true }
        func open(meter: DictationMeter, deliver: @escaping @Sendable (AVAudioPCMBuffer) -> Void,
                  lost: @escaping () -> Void) -> Bool {
            self.deliver = deliver
            listening = true
            return true
        }
        func close() { listening = false }

        /// `pieces` tenths of a second, each different from the last.
        func say(_ pieces: Int) {
            let format = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16_000, channels: 1, interleaved: true)!
            for _ in 0..<pieces {
                said += 1
                let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 1_600)!
                buffer.frameLength = 1_600
                for i in 0..<1_600 { buffer.int16ChannelData![0][i] = Int16(said) }
                deliver?(buffer)
            }
        }
    }

    private let link = FakeLink()
    private let microphone = FakeMicrophone()
    private let store = DictationStore()
    private var inserted: [String] = []
    private var engine: ComputerDictationEngine!

    private func record(waits: ComputerDictationEngine.Waits = .init()) async throws {
        engine = ComputerDictationEngine(link: link, microphone: microphone, waits: waits)
        store.makeEngine = { [engine] _ in engine! }
        store.start(owner: "field") { [weak self] in self?.inserted.append($0) }
        try await wait("recording") { store.phase == .recording }
    }

    private func say(_ pieces: Int) async throws {
        let before = link.takes.last?.pieces.count ?? 0
        microphone.say(pieces)
        try await wait("audio") { (self.link.takes.last?.pieces.count ?? 0) == before + pieces }
    }

    private func answer(_ kind: String, _ fields: [String: Any] = [:]) {
        engine.apply(DictationEvent(["id": link.takes.last?.id ?? "", "event": kind].merging(fields) { _, new in new }))
    }

    private func wait(_ what: String, _ done: () -> Bool) async throws {
        for _ in 0..<400 {
            if done() { return }
            try await Task.sleep(for: .milliseconds(5))
        }
        XCTFail("no \(what)")
    }

    private func reconnect() {
        engine.linkReady(link)
        answer("started")
    }

    private func settle() async throws { try await Task.sleep(for: .milliseconds(60)) }

    func testADropMidTakeSendsAllOfItAgain() async throws {
        try await record()
        try await say(30)
        engine.linkLost()
        XCTAssertTrue(microphone.listening)
        XCTAssertEqual(store.phase, .recording)

        microphone.say(12)
        try await settle()
        XCTAssertEqual(link.takes.count, 1)

        engine.linkReady(link)
        try await settle()
        XCTAssertEqual(link.takes.last?.pieces, [], "a busy Mac would throw the audio away")
        answer("started")
        try await wait("the whole take") { link.takes.count == 2 && link.takes[1].pieces.count == 42 }
        XCTAssertNotEqual(link.takes[0].id, link.takes[1].id)
        XCTAssertEqual(Array(link.takes[1].pieces.prefix(30)), link.takes[0].pieces)
        XCTAssertEqual(Set(link.takes[1].pieces).count, 42)

        store.stop()
        try await wait("Stop") { link.takes[1].stopped }
        answer("transcript", ["text": "All of it."])
        XCTAssertEqual(inserted, ["All of it."])
        XCTAssertEqual(store.phase, .idle)
    }

    func testStoppedWithNoLinkItWaitsThenCanBeSentAgain() async throws {
        try await record(waits: .init(link: .milliseconds(150)))
        try await say(25)
        engine.linkLost()
        store.stop()
        XCTAssertEqual(store.phase, .transcribing)
        try await wait("the notice") { store.failure("field") != nil }
        XCTAssertEqual(store.failure("field"), .computer("Lost the connection to your Mac."))
        XCTAssertTrue(store.canResend("field"))

        store.leave("field")
        XCTAssertTrue(store.canResend("field"), "leaving the screen keeps the take")

        engine.linkReady(link)
        XCTAssertEqual(link.takes.count, 1, "a failed take goes again only when asked to")
        store.resend()
        XCTAssertEqual(store.phase, .transcribing)
        answer("started")
        try await wait("the take") { link.takes.count == 2 && link.takes[1].stopped }
        XCTAssertEqual(link.takes[1].pieces, link.takes[0].pieces)
        answer("transcript", ["text": "Kept."])
        XCTAssertEqual(inserted, ["Kept."])
    }

    func testAnAnswerLostWithTheLinkIsAskedForAgain() async throws {
        try await record()
        try await say(5)
        store.stop()
        try await wait("Stop") { link.takes[0].stopped }
        engine.linkLost()
        reconnect()
        try await wait("Stop again") { link.takes.count == 2 && link.takes[1].stopped }
        XCTAssertEqual(link.takes[1].pieces.count, 5)
    }

    func testABusyMacIsAskedAgainOnlyAfterADrop() async throws {
        let busy = ["code": "busy", "message": "VoiceToText is already recording."]
        try await record(waits: .init(busyPause: .milliseconds(20)))
        try await say(25)
        engine.linkLost()
        engine.linkReady(link)
        answer("error", busy)
        try await wait("another go") { link.takes.count == 3 }
        answer("started")
        try await wait("the take") { link.takes[2].pieces.count == 25 }
        XCTAssertEqual(link.takes[1].pieces, [])
        XCTAssertEqual(store.phase, .recording)
        store.cancel()

        try await record()
        answer("error", busy)
        XCTAssertEqual(store.failure("field"), .computer("VoiceToText is already recording."))
        XCTAssertFalse(store.canResend("field"), "nothing worth sending was said yet")
    }

    func testASlowLinkIsNeverHandedMoreThanTwoSeconds() async throws {
        link.holdsPieces = true
        try await record()
        microphone.say(50)
        store.stop()
        try await settle()
        XCTAssertEqual(link.takes[0].pieces.count, 20)
        XCTAssertFalse(link.takes[0].stopped)
        while !link.leaving.isEmpty { link.leaving.removeFirst()() }
        XCTAssertEqual(link.takes[0].pieces.count, 50)
        XCTAssertTrue(link.takes[0].stopped)
    }

    func testLiveWordsStayUpWhileTheTakeIsHeardAgain() async throws {
        try await record(waits: .init(link: .milliseconds(20)))
        try await say(5)
        answer("partial", ["text": "run the tests"])
        engine.linkLost()
        reconnect()
        try await wait("the take") { link.takes.last?.pieces.count == 5 }
        answer("partial", ["text": "run"])
        XCTAssertEqual(store.words("field"), "run the tests")
        answer("partial", ["text": "run the tests now"])
        XCTAssertEqual(store.words("field"), "run the tests now")

        engine.linkLost()
        store.stop()
        try await wait("the words") { !inserted.isEmpty }
        XCTAssertEqual(inserted, ["run the tests now"])
    }

    func testLiveWordsThatCoverLittleOfTheTakeDontReplaceIt() async throws {
        try await record(waits: .init(link: .milliseconds(20)))
        try await say(5)
        answer("partial", ["text": "run the tests"])
        engine.linkLost()
        microphone.say(40)
        store.stop()
        try await wait("the notice") { store.failure("field") != nil }
        XCTAssertTrue(store.canResend("field"))
        XCTAssertEqual(inserted, [])
    }

    func testSilenceAndAnotherMacLeaveNothingToSend() async throws {
        try await record()
        try await say(25)
        store.stop()
        answer("error", ["code": "no_speech", "message": "No speech detected."])
        XCTAssertEqual(store.failure("field"), .noSpeech)
        XCTAssertFalse(store.canResend("field"))

        try await record()
        try await say(25)
        engine.macLeft()
        XCTAssertEqual(store.failure("field"), .computer("Lost the connection to your Mac."))
        XCTAssertFalse(store.canResend("field"))
        XCTAssertFalse(microphone.listening)
    }
}

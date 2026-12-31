import XCTest
@testable import LpmMobile

/// Read-aloud while the microphone is open, as the Android app's SpeechStoreDictationTest has it.
@MainActor
final class SpeechDictationTests: XCTestCase {
    private final class FakeTake: DictationEngine {
        var refuse: DictationFailure?
        var finished: ((Result<String, DictationFailure>) -> Void)?

        func start(meter: DictationMeter, heard: @escaping @MainActor (String) -> Void,
                   finished: @escaping @MainActor (Result<String, DictationFailure>) -> Void) async -> DictationFailure? {
            self.finished = finished
            return refuse
        }
        func stop() {}
        func cancel() {}
    }

    private let speech = SpeechStore()
    private let dictation = DictationStore()
    private let take = FakeTake()

    override func setUp() async throws {
        let speech = speech
        let take = take
        dictation.makeEngine = { _ in take }
        dictation.onMicrophone = { speech.quiet($0) }
    }

    override func tearDown() async throws { speech.stop() }

    private func read() {
        speech.read(id: "a", title: "", subtitle: "", segments: SpeechText.segments("One two three. Four five."), onPhone: true)
        XCTAssertEqual(speech.mode, .speaking)
    }

    private func dictate() async {
        dictation.start(owner: "a") { _ in }
        while dictation.phase == .starting { await Task.yield() }
    }

    func testReadingIsQuietWhileDictatingAndGoesOnAfter() async {
        read()
        await dictate()
        XCTAssertEqual(speech.mode, .paused)
        speech.togglePause()
        speech.skip(1)
        XCTAssertEqual(speech.mode, .paused, "the microphone is still open")
        XCTAssertEqual(speech.segment, 1)

        take.finished?(.success("Hello"))
        XCTAssertEqual(speech.mode, .speaking)
        XCTAssertEqual(speech.segment, 1)
    }

    func testItGoesOnAfterATakeThatFailedOrWasDropped() async {
        read()
        await dictate()
        dictation.cancel()
        XCTAssertEqual(speech.mode, .speaking)
        take.refuse = .denied
        await dictate()
        XCTAssertEqual(speech.mode, .speaking)
    }

    func testAReadingThatWasPausedOrStoppedStaysSo() async {
        read()
        speech.pause()
        await dictate()
        take.finished?(.success("Hello"))
        XCTAssertEqual(speech.mode, .paused)

        speech.resume()
        await dictate()
        speech.stop()
        take.finished?(.success("Hello"))
        XCTAssertEqual(speech.mode, .idle)
    }
}

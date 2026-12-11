import XCTest
@testable import LpmMobile

/// Catch up over Demo Mode's replies, driven as headphones drive it.
@MainActor
final class CatchUpRunTests: XCTestCase {
    private func wait(_ what: String, seconds: Double = 12, until done: () -> Bool) async throws {
        let end = Date().addingTimeInterval(seconds)
        while !done() {
            if Date() > end { return XCTFail("Timed out: \(what)") }
            try await Task.sleep(for: .milliseconds(50))
        }
    }

    private func run() async throws -> (AppModel, CatchUpStore) {
        let model = AppModel()
        model.enterDemo()
        try await wait("the demo's replies") { model.agentReplies().filter { $0.text != nil }.count >= 2 }
        for reply in model.agentReplies().filter({ $0.text != nil }).prefix(2) {
            model.markAgentUnread(reply.row, project: reply.project)
        }
        try await wait("two unread") { model.catchUpItems().count == 2 }
        model.catchUp.start()
        return (model, model.catchUp)
    }

    func testPlayAfterAReplyAnswersItWithoutTheScreen() async throws {
        let (model, catchUp) = try await run()
        defer { catchUp.close(); model.exitDemo() }
        let first = try XCTUnwrap(catchUp.current)
        XCTAssertEqual(catchUp.phase, .reading)
        XCTAssertTrue(catchUp.canReply)

        model.speech.stop()
        catchUp.speechEnded()
        XCTAssertEqual(catchUp.phase, .gap)
        XCTAssertTrue(catchUp.heard.contains(first.id))
        XCTAssertEqual(model.catchUpItems().map(\.id).contains(first.id), false, "heard to its end, so it's read")

        XCTAssertTrue(catchUp.remote(.play))
        XCTAssertEqual(catchUp.phase, .listening)
        try await wait("the take to end by itself") { catchUp.phase == .reviewing }
        XCTAssertEqual(catchUp.draft, DemoDictationEngine.words)
        XCTAssertEqual(model.speech.segments.first?.text,
                       "You said: \(DemoDictationEngine.words). Press play to cancel.")
        model.speech.stop()
        catchUp.speechEnded()
        try await wait("the next reply", seconds: 20) { catchUp.index == 1 && catchUp.phase == .reading }
    }

    func testPlayWhileTheWordsAreReadBackCancelsThem() async throws {
        let (model, catchUp) = try await run()
        defer { catchUp.close(); model.exitDemo() }
        model.speech.stop()
        catchUp.speechEnded()
        XCTAssertTrue(catchUp.remote(.toggle))
        try await wait("the microphone") { model.dictation.phase == .recording }
        XCTAssertTrue(catchUp.remote(.toggle), "pressed again: the take is over")
        try await wait("the words") { catchUp.phase == .reviewing }
        XCTAssertTrue(catchUp.remote(.play))
        XCTAssertEqual(catchUp.phase, .gap)
        XCTAssertFalse(catchUp.hasDraft)
    }

    func testPressingAgainBeforeTheMicrophoneOpensIsNoReply() async throws {
        let (model, catchUp) = try await run()
        defer { catchUp.close(); model.exitDemo() }
        model.speech.stop()
        catchUp.speechEnded()
        XCTAssertTrue(catchUp.remote(.toggle))
        XCTAssertTrue(catchUp.remote(.toggle))
        XCTAssertEqual(catchUp.phase, .gap)
        XCTAssertFalse(model.dictation.isActive(CatchUpStore.dictationOwner))
    }

    func testSkippingLeavesAReplyUnread() async throws {
        let (model, catchUp) = try await run()
        defer { catchUp.close(); model.exitDemo() }
        XCTAssertTrue(catchUp.remote(.next))
        XCTAssertEqual(catchUp.index, 1)
        XCTAssertTrue(catchUp.remote(.next))
        XCTAssertEqual(catchUp.phase, .finished)
        XCTAssertTrue(catchUp.leftSome)
        XCTAssertEqual(model.catchUpItems().count, 2)
    }

    func testListeningToSomethingElseEndsIt() async throws {
        let (model, catchUp) = try await run()
        defer { model.exitDemo() }
        model.speech.toggle(id: "other", title: "Other", subtitle: "", markdown: "Something else.")
        XCTAssertFalse(catchUp.open)
        XCTAssertEqual(model.speech.sourceID, "other")
        model.speech.stop()
    }
}

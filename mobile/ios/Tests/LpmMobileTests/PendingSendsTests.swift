import XCTest
@testable import LpmMobile

/// What waits on the phone for the link, and an answer taken back before it has left: one
/// its card called failed never reaches the agent later on. Android's PendingSendsTest.
final class PendingSendsTests: XCTestCase {
    private func answer(_ reqId: String, to question: String = "q1") -> PendingSends.Frame {
        PendingSends.Frame(text: "answer \(reqId)", answer: .init(reqId: reqId, question: question))
    }

    func testAnAnswerTakenBackNeverGoes() {
        var pending = PendingSends()
        pending.begin(answer("a"))
        XCTAssertTrue(pending.queue(answer("a")))
        XCTAssertTrue(pending.queue(.init(text: "commit")))
        XCTAssertTrue(pending.holds("a"))
        XCTAssertTrue(pending.withdraw("a"))
        XCTAssertFalse(pending.holds("a"))
        XCTAssertEqual(pending.take().map(\.text), ["commit"])
        XCTAssertTrue(pending.isEmpty)
    }

    func testAnotherAnswerToTheQuestionTakesTheFirstOnesPlace() {
        var pending = PendingSends()
        for frame in [answer("yes"), answer("other", to: "q2"), answer("no")] {
            pending.begin(frame)
            _ = pending.queue(frame)
        }
        XCTAssertFalse(pending.holds("yes"))
        XCTAssertEqual(pending.take().map(\.text), ["answer other", "answer no"])
    }

    func testAnAnswerTakenBackOnItsWayOutIsNotPutBackInTheQueue() {
        var pending = PendingSends()
        pending.begin(answer("a"))
        pending.withdraw("a")
        XCTAssertTrue(pending.queue(answer("a")), "dropped quietly")
        XCTAssertTrue(pending.isEmpty)
    }

    func testAnAnswerThatLeftCannotBeTakenBack() {
        var pending = PendingSends()
        pending.begin(answer("a"))
        pending.left(answer("a"))
        XCTAssertFalse(pending.holds("a"))
        XCTAssertFalse(pending.withdraw("a"))
    }

    // An Allow from a notification is tried again on a connection of its own, which could
    // get there before the No given in the app since.
    func testTheAnswerGivenLastInATerminalIsKnown() {
        var pending = PendingSends()
        let allow = answer("allow", to: "t1\u{0}claude\u{0}7"), no = answer("no", to: "t1\u{0}d1")
        pending.begin(allow)
        pending.left(allow)
        pending.begin(answer("other", to: "t2\u{0}d2"))
        XCTAssertFalse(pending.answered("t1", since: "allow"))
        pending.begin(no)
        XCTAssertTrue(pending.answered("t1", since: "allow"))
        XCTAssertFalse(pending.answered("t1", since: "no"))
        XCTAssertFalse(pending.answered("t3", since: "allow"))
        pending.clear()
        XCTAssertTrue(pending.answered("t1", since: "allow"), "the link was reset meanwhile")
    }

    func testAFullQueueTurnsTheNewOneDown() {
        var pending = PendingSends()
        for n in 0..<PendingSends.most { XCTAssertTrue(pending.queue(.init(text: "\(n)"))) }
        pending.begin(answer("a"))
        XCTAssertFalse(pending.queue(answer("a")))
        XCTAssertFalse(pending.holds("a"))
        XCTAssertEqual(pending.take().count, PendingSends.most)
    }

    // MARK: the question card

    /// A Mac nobody answers at, so everything sent stays on the phone.
    @MainActor
    private func offline() -> AppModel {
        let model = AppModel()
        model.connect(host: "127.0.0.1", port: 9, credential: MacCredential(deviceId: "test", token: "test"))
        return model
    }

    private func read(_ id: String = "d1") -> AgentDialogRead {
        AgentDialogRead(["project": "shop", "terminalId": "t", "key": "claude_code_t", "ts": 7,
                         "dialog": ["id": id, "question": "Do you want to proceed?",
                                    "options": [["key": "1", "label": "Yes"], ["key": "2", "label": "No"]]]])
    }

    @MainActor
    func testAnAnswerItsCardCalledFailedIsTakenBack() async throws {
        let model = offline(), store = model.agentDialogs
        defer { model.client?.disconnect() }
        store.patience = 0.2
        store.apply(read())
        store.pick(read().dialog!.options[0], of: read())
        let reqId = try XCTUnwrap(store.sent.keys.first)
        XCTAssertTrue(model.client?.holds(reqId) == true)
        store.handleConnectionReset()
        XCTAssertEqual(store.picking["t"], "1", "it still goes once the link is back")

        try await Task.sleep(for: .milliseconds(600))
        XCTAssertEqual(store.errors["t"], AgentDialogStore.unreached)
        XCTAssertNil(store.picking["t"])
        XCTAssertFalse(model.client?.holds(reqId) == true)
    }

    @MainActor
    func testReadingTheQuestionAgainWithNoLinkLeavesRoomForItsAnswer() throws {
        let model = offline(), store = model.agentDialogs
        defer { model.client?.disconnect() }
        var full = false
        model.client?.onSendQueueFull = { full = true }
        for _ in 0...PendingSends.most { model.client?.requestAgentDialog(project: "shop", terminalId: "t") }
        store.apply(read())
        store.pick(read().dialog!.options[0], of: read())
        XCTAssertFalse(full)
        XCTAssertTrue(model.client?.holds(try XCTUnwrap(store.sent.keys.first)) == true)
    }

    @MainActor
    func testStoppingTheAgentTakesItsAnswerBack() throws {
        let model = offline(), store = model.agentDialogs
        defer { model.client?.disconnect() }
        store.apply(read())
        store.pick(read().dialog!.options[0], of: read())
        let reqId = try XCTUnwrap(store.sent.keys.first)
        store.forget("t")
        XCTAssertFalse(model.client?.holds(reqId) == true)
        XCTAssertNil(store.picking["t"])
        XCTAssertTrue(store.sent.isEmpty)
    }
}

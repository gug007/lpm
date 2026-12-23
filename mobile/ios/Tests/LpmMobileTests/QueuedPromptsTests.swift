import XCTest
@testable import LpmMobile

@MainActor
final class QueuedPromptsTests: XCTestCase {
    func testTheListIsReadAndKeptPerTab() {
        let frame = #"{"t":"queued","rev":4,"ok":true,"items":[{"id":"a","project":"app","tabKey":"k1","text":"Bump the version","agent":"claude","at":1},{"id":"b","project":"app","tabKey":"k2","text":"Open a PR","at":2}]}"#
        guard case let .queued(rev, items, refused, _) = Wire.Inbound.parse(frame) else {
            return XCTFail("not read as the queue")
        }
        let store = QueuedPromptsStore()
        store.apply(rev: rev, items: items, refused: refused)
        XCTAssertEqual(store.items(project: "app", tabKey: "k1").map(\.text), ["Bump the version"])
        XCTAssertEqual(store.items.map(\.agent), ["claude", ""])
        store.apply(rev: 3, items: [], refused: nil)
        XCTAssertEqual(store.items.count, 2)
        XCTAssertNil(store.refused)
    }

    func testAPromptTheMacWouldNotQueueComesBackToItsTab() {
        let frame = #"{"t":"queued","rev":5,"ok":false,"error":"That tab isn't open on the Mac any more.","terminalId":"lpm-3","text":"Run the tests","items":[]}"#
        guard case let .queued(_, _, refused, _) = Wire.Inbound.parse(frame) else {
            return XCTFail("not read as the queue")
        }
        XCTAssertEqual(refused?.terminal, "lpm-3")
        XCTAssertEqual(refused?.text, "Run the tests")
    }

    func testTheTraySaysWhatHoldsTheQueue() {
        XCTAssertEqual(queueHold(.error, label: "Claude"), "Paused · Claude hit a problem · Send now sends it anyway")
        XCTAssertEqual(queueHold(.needsYou, label: "Claude"), "Waiting for your answer in Claude")
        XCTAssertEqual(queueHold(nil, gone: true, label: "Claude"), "Waiting for Claude to start")
        XCTAssertNil(queueHold(.working, label: "Claude"))
        XCTAssertNil(queueHold(nil, label: "Claude"))
    }

    func testATabWhoseAgentQuitRunsNone() {
        XCTAssertTrue(TerminalInfo(["id": "t1", "cli": "claude"]).agentRunning)
        XCTAssertFalse(TerminalInfo(["id": "t1", "cli": "claude", "agentEnded": true]).agentRunning)
        XCTAssertFalse(TerminalInfo(["id": "t1", "cli": ""]).agentRunning)
    }
}

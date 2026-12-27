import XCTest
@testable import LpmMobile

/// Taking back a message Claude hasn't read (PROTOCOL.md).
@MainActor
final class TakeBackTests: XCTestCase {
    func testSendsEveryMessageWaitingAndWhichOneToTakeBack() throws {
        let text = Wire.takeBack(project: "api", terminalId: "t", queued: ["Skip the tests", "Then push"], at: 1, reqId: "r")
        let sent = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any])
        XCTAssertEqual(sent["t"] as? String, "takeBack")
        XCTAssertEqual(sent["queued"] as? [String], ["Skip the tests", "Then push"])
        XCTAssertEqual(sent["at"] as? Int, 1)
    }

    func testReadsHowItWentOrWhyNot() {
        guard case let .takeBack(_, taken, none) = Wire.Inbound.parse(#"{"t":"takeBack","ok":true,"taken":"mixed","reqId":"r"}"#)
        else { return XCTFail("not read") }
        XCTAssertEqual(taken, .mixed)
        XCTAssertNil(none)
        guard case let .takeBack(_, missing, error) = Wire.Inbound.parse(#"{"t":"takeBack","ok":false,"error":"Gone","reqId":"r"}"#)
        else { return XCTFail("not read") }
        XCTAssertNil(missing)
        XCTAssertEqual(error, "Gone")
    }

    func testSaysWhyAMessageStayed() {
        XCTAssertNil(QueuedTaken.taken.why)
        XCTAssertEqual(QueuedTaken.read.why?.title, "Claude has already read that message")
        XCTAssertEqual(QueuedTaken.read.why?.detail, "Send another one to add to it.")
        XCTAssertEqual(QueuedTaken.mixed.why?.title, "Couldn't take the message back")
        XCTAssertEqual(QueuedTaken.covered.why?.detail,
                       "Something else is open in Claude's terminal. Your message is still waiting.")
    }

    func testTakesOneBackAtATimeInATab() {
        let store = TakeBackStore()
        XCTAssertTrue(store.begin("t"))
        XCTAssertFalse(store.begin("t"))
        XCTAssertTrue(store.begin("u"))
        store.end("t", why: nil)
        XCTAssertNil(store.stayed)
        XCTAssertTrue(store.begin("t"))
        store.end("t", why: QueuedTaken.read.why)
        XCTAssertEqual(store.stayed?.terminal, "t")
        XCTAssertEqual(store.taking, ["u"])
    }

    func testOnlyAPromptInTheQueueWaits() {
        XCTAssertTrue(PendingPrompt(text: "a", queued: true).waits)
        XCTAssertFalse(PendingPrompt(text: "a", queued: false).waits)
        XCTAssertFalse(PendingPrompt(text: "a", queued: true, failed: true).waits)
    }
}

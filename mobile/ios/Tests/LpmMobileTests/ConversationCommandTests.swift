import XCTest
@testable import LpmMobile

/// A "/" command sent from a chat, which the conversation may never hold.
final class ConversationCommandTests: XCTestCase {
    func testAPathThatStartsAMessageIsNoCommand() {
        XCTAssertTrue(sent("/compact").command)
        XCTAssertTrue(sent("/model sonnet").command)
        XCTAssertFalse(sent("/Users/me/shot.png what is this?").command)
        XCTAssertFalse(sent("run /compact").command)
    }

    func testOneTheChatNeverGotLeavesTheNextPromptToSettle() throws {
        var status = sent("/status")
        status.inTerminal = true
        var list = ConversationList(sending: [status, sent("next")])
        list.apply([try XCTUnwrap(ConversationItem(["id": "a", "kind": "prompt", "text": "next"]))])
        XCTAssertEqual(list.sending.map(\.text), ["/status"])
    }

    func testAPromptKeptOutOfAnOpenPanelSaysWhatsInTheWay() {
        var failed = sent("hello")
        failed.failed = true
        var list = ConversationList(sending: [failed, sent("hello"), sent("next")])
        list.hold("hello ", by: .closes)
        XCTAssertEqual(list.sending.map(\.heldBy), [nil, .closes, nil])
        XCTAssertEqual(list.sending.map(\.failed), [true, true, false])
    }

    func testThePageSaysWhatHeldAPrompt() {
        XCTAssertEqual(["close", "go back", "quit", "ask"].map(PromptHold.init(page:)),
                       [.closes, .stays, .quit, .asks])
    }

    private func sent(_ text: String) -> PendingPrompt { PendingPrompt(text: text, queued: false) }
}

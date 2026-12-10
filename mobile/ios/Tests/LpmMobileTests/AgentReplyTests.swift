import XCTest
@testable import LpmMobile

final class AgentReplyTests: XCTestCase {
    private func row(_ state: AgentState, seenAt: Int? = nil) -> ProjectAgentRow {
        ProjectAgentRow(id: "claude_code_a", state: state, title: "Fix CI", provider: "Claude Code",
                        terminalId: "t1", since: 1_000, until: 5_000, keys: ["claude_code_a"], seenAt: seenAt)
    }

    func testPreviewIsTheClosingParagraphWithoutMarkdown() {
        let text = "Done — checkout is two steps now:\n\n- **lib/payments.ts** card checks\n\n"
            + "All 23 tests pass. Want me to update the `cart` badge?"
        XCTAssertEqual(AgentReply(project: "web", row: row(.done), text: text).preview,
                       "All 23 tests pass. Want me to update the cart badge?")
    }

    func testPreviewSkipsCodeAndTables() {
        let text = "Here is the fix.\n\n```swift\nlet a = 1\n```\n\n| a | b |\n|---|---|"
        XCTAssertEqual(AgentReply(project: "web", row: row(.done), text: text).preview, "Here is the fix.")
    }

    func testPreviewFallsBackToTheState() {
        XCTAssertEqual(AgentReply(project: "web", row: row(.done), text: nil).preview, "Finished")
        XCTAssertEqual(AgentReply(project: "web", row: row(.error), text: nil).preview, "Stopped with a problem")
    }

    func testUnreadUntilTheAgentIsSeen() {
        XCTAssertTrue(AgentReply(project: "web", row: row(.done), text: nil).unread)
        XCTAssertFalse(AgentReply(project: "web", row: row(.done, seenAt: 9_000), text: nil).unread)
    }

    func testOpensItsReplyByTerminal() {
        XCTAssertEqual(AgentReply(project: "web", row: row(.done), text: nil).route,
                       .reply(project: "web", terminal: "t1"))
    }

    func testAgeReadsInTheLargestUnit() {
        XCTAssertEqual(AgentReply.age(20_000), "now")
        XCTAssertEqual(AgentReply.age(6 * 60_000), "6m")
        XCTAssertEqual(AgentReply.age(3 * 3_600_000 + 60_000), "3h")
        XCTAssertEqual(AgentReply.age(50 * 3_600_000), "2d")
        XCTAssertEqual(AgentReply.ago(20_000), "just now")
        XCTAssertEqual(AgentReply.ago(6 * 60_000), "6m ago")
    }
}

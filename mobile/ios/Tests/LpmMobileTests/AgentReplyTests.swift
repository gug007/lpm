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

    func testPreviewSkipsACodeBlockWhole() {
        let run = "Run these two commands:\n\n```sh\nnpm ci\n\nnpm start\n```\n"
        XCTAssertEqual(AgentReply.closingParagraph(run), "Run these two commands:")
        XCTAssertEqual(AgentReply.closingParagraph("Run this:\r\n```sh\r\nnpm ci\r\n```"), "Run this:")
        XCTAssertNil(AgentReply.closingParagraph("```sh\nnpm ci\n\nnpm start\n```"))
    }

    func testPreviewReadsLinksAsTheirWords() {
        XCTAssertEqual(AgentReply.closingParagraph("See [the docs](https://lpm.cx/docs) and ![Cart page](shots/cart.png)."),
                       "See the docs and Cart page.")
    }

    func testPreviewFallsBackToTheState() {
        XCTAssertEqual(AgentReply(project: "web", row: row(.done), text: nil).preview, "Finished")
        XCTAssertEqual(AgentReply(project: "web", row: row(.error), text: nil).preview, "Stopped with a problem")
    }

    func testUnreadUntilTheAgentIsSeen() {
        XCTAssertTrue(AgentReply(project: "web", row: row(.done), text: nil).unread)
        XCTAssertFalse(AgentReply(project: "web", row: row(.done, seenAt: 9_000), text: nil).unread)
    }

    func testNamesItsProjectByItsLabel() {
        let copy = AgentReply(project: "web-ZsAPOC", row: row(.done), text: nil, projectLabel: "web-issue")
        XCTAssertEqual(copy.projectTitle, "web-issue")
        XCTAssertEqual(AgentReply(project: "web", row: row(.done), text: nil).projectTitle, "web")
    }

    func testOpensItsSession() {
        XCTAssertEqual(AgentReply(project: "web", row: row(.done), text: nil).route,
                       .terminal(project: "web", id: "t1"))
    }

    func testAgeIsSinceItFinished() {
        let reply = AgentReply(project: "web", row: row(.done), text: nil)
        let finished = Date(timeIntervalSince1970: 5)
        XCTAssertEqual(reply.age(now: finished.addingTimeInterval(20)), "now")
        XCTAssertEqual(reply.age(now: finished.addingTimeInterval(6 * 60)), "6m")
        XCTAssertEqual(reply.age(now: finished.addingTimeInterval(50 * 3600)), "2d")
        XCTAssertEqual(reply.ago(now: finished.addingTimeInterval(20)), "just now")
        XCTAssertEqual(reply.ago(now: finished.addingTimeInterval(6 * 60)), "6m ago")
    }

    func testAnAnswerMatchesTheReplyKeptFromIt() {
        let text = "\n  Done.\n\n/Users/me/demo.mp4\n"
        let kept = AgentAnswerStore.kept(text)
        XCTAssertEqual(kept, "Done.\n\n/Users/me/demo.mp4")
        XCTAssertEqual(AgentAnswerStore.kept(kept), kept)
        XCTAssertEqual(AgentAnswerStore.kept(String(repeating: "x", count: 40_000)).count, 32_000)
    }
}

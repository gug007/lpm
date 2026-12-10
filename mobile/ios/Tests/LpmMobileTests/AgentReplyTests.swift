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

    func testAgeIsSinceItFinished() {
        let reply = AgentReply(project: "web", row: row(.done), text: nil)
        let finished = Date(timeIntervalSince1970: 5)
        XCTAssertEqual(reply.age(now: finished.addingTimeInterval(20)), "now")
        XCTAssertEqual(reply.age(now: finished.addingTimeInterval(6 * 60)), "6m")
        XCTAssertEqual(reply.age(now: finished.addingTimeInterval(50 * 3600)), "2d")
        XCTAssertEqual(reply.ago(now: finished.addingTimeInterval(20)), "just now")
        XCTAssertEqual(reply.ago(now: finished.addingTimeInterval(6 * 60)), "6m ago")
    }

    func testAnAnswerBringsTheMediaItNames() {
        let answer = RecentAnswer([
            "text": "Here it is:\n/Users/me/Movies/demo/demo.mp4", "at": 5_000,
            "media": [["path": "/Users/me/Movies/demo/demo.mp4", "kind": "video", "made": true,
                       "duration": 42.5, "poster": "/Users/me/Movies/demo/thumbnail.jpg"],
                      ["path": "/Users/me/shot.png", "kind": "image", "width": 800, "height": 600],
                      ["path": "/Users/me/notes.txt", "kind": "text"]],
        ])
        XCTAssertEqual(answer.media.map(\.path), ["/Users/me/Movies/demo/demo.mp4", "/Users/me/shot.png"])
        let placed = ConversationMedia.placed(answer.media)
        XCTAssertEqual(placed.made.map(\.kind), [.video])
        XCTAssertEqual(placed.made.first?.poster, "/Users/me/Movies/demo/thumbnail.jpg")
        XCTAssertEqual(placed.named.map(\.path), ["/Users/me/shot.png"])
        XCTAssertTrue(RecentAnswer(["text": "Done."]).media.isEmpty)
    }

    func testAnAnswerMatchesTheReplyKeptFromIt() {
        let text = "\n  Done.\n\n/Users/me/demo.mp4\n"
        let kept = AgentAnswerStore.kept(text)
        XCTAssertEqual(kept, "Done.\n\n/Users/me/demo.mp4")
        XCTAssertEqual(AgentAnswerStore.kept(kept), kept)
        XCTAssertEqual(AgentAnswerStore.kept(String(repeating: "x", count: 40_000)).count, 32_000)
    }
}

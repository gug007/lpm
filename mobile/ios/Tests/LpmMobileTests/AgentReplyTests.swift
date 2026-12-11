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

    func testAReplyStaysWhileItsAgentGoesOn() {
        let read = AgentReply(project: "web", row: row(.done), text: "Done.")
        func now(_ state: AgentState, until: Int? = nil) -> AgentReply {
            AgentReply(project: "web", row: ProjectAgentRow(
                id: "claude_code_a", state: state, title: "Fix CI", provider: "Claude Code", terminalId: "t1",
                since: 6_000, until: until, keys: ["claude_code_a"], seenAt: nil), text: nil)
        }
        let next = now(.done, until: 9_000)
        XCTAssertEqual(ReplyShown(read, kept: nil), .reply(read, since: .nothing))
        XCTAssertEqual(ReplyShown(read, kept: read), .reply(read, since: .nothing))
        XCTAssertEqual(ReplyShown(now(.working), kept: read), .reply(read, since: .working))
        XCTAssertEqual(ReplyShown(now(.needsYou), kept: read), .reply(read, since: .asked))
        XCTAssertEqual(ReplyShown(next, kept: read), .reply(read, since: .newer(next)))
        XCTAssertEqual(ReplyShown(now(.working), kept: nil), .waiting(now(.working)))
        XCTAssertEqual(ReplyShown(nil, kept: read), .gone)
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

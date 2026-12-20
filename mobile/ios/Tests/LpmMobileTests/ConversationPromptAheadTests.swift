import XCTest
@testable import LpmMobile

final class ConversationPromptAheadTests: XCTestCase {
    private func prompt(_ id: String) -> ConversationItem {
        ConversationItem(["id": id, "kind": "prompt", "text": id])!
    }

    private func answer(_ id: String) -> ConversationItem {
        ConversationItem(["id": id, "kind": "text", "text": "Done."])!
    }

    private func agent(_ state: AgentState, since: Int? = 1, until: Int? = nil) -> ProjectAgentRow {
        ProjectAgentRow(id: "claude", state: state, title: "Claude", provider: "claude", since: since, until: until)
    }

    func testAPromptInBeforeTheStatusWaitsOnItsAnswerUntilTheStatusMoves() {
        let ahead = ConversationPromptAhead()
        let asked = agent(.needsYou)
        let items = [prompt("p1"), answer("a1")]
        XCTAssertFalse(ahead.read(items, loaded: true, agent: asked))
        let sent = items + [prompt("p2")]
        XCTAssertTrue(ahead.read(sent, loaded: true, agent: asked))
        XCTAssertFalse(ahead.read(sent, loaded: true, agent: agent(.working)))
        XCTAssertFalse(ahead.read(sent, loaded: true, agent: agent(.done, until: 2)))
    }

    func testLeavesThePromptItOpenedOnAndAnAgentWithNoStatus() {
        let opened = ConversationPromptAhead()
        let unanswered = [prompt("p1"), answer("a1"), prompt("p2")]
        XCTAssertFalse(opened.read(unanswered, loaded: true, agent: agent(.done, until: 2)))
        XCTAssertFalse(opened.read(unanswered, loaded: true, agent: agent(.done, until: 2)))

        let unknown = ConversationPromptAhead()
        XCTAssertFalse(unknown.read([prompt("p1"), answer("a1")], loaded: true, agent: nil))
        XCTAssertFalse(unknown.read([prompt("p1"), answer("a1"), prompt("p2")], loaded: true, agent: nil))
    }

    func testLeavesASlashCommandClaudeMayRunItself() {
        let ahead = ConversationPromptAhead()
        let idle = agent(.done, until: 2)
        let items = [prompt("p1"), answer("a1")]
        XCTAssertFalse(ahead.read(items, loaded: true, agent: idle))
        let command = ConversationItem(["id": "c1", "kind": "prompt", "text": "/effort low"])!
        XCTAssertFalse(ahead.read(items + [command], loaded: true, agent: idle))
        XCTAssertTrue(ahead.read(items + [command, prompt("p2")], loaded: true, agent: idle))
    }

    func testTheFirstPromptOfAnEmptyConversationCounts() {
        let ahead = ConversationPromptAhead()
        XCTAssertFalse(ahead.read([], loaded: false, agent: agent(.done, until: 2)))
        XCTAssertFalse(ahead.read([], loaded: true, agent: agent(.done, until: 2)))
        XCTAssertTrue(ahead.read([prompt("p1")], loaded: true, agent: agent(.done, until: 2)))
    }
}

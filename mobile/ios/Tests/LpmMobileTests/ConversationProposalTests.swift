import XCTest
@testable import LpmMobile

/// The desktop's src/conversation/proposal.test.ts.
final class ConversationProposalTests: XCTestCase {
    private func item(_ fields: [String: Any]) -> ConversationItem { ConversationItem(fields)! }

    private func proposal(_ state: String) -> ConversationItem {
        item(["id": "p1", "kind": "tool", "what": "other", "verb": "Proposing a plan", "state": state,
              "plan": "# Ship it\n\n1. Build\n2. Test"])
    }

    private func read(_ id: String) -> ConversationItem {
        item(["id": id, "kind": "tool", "what": "read", "verb": "Read", "subject": "\(id).ts", "state": "done"])
    }

    private func kinds(_ rows: [ConversationRow]) -> [String] {
        rows.map { row in
            switch row {
            case .item, .reply: return "item"
            case .proposal: return "proposal"
            case .work: return "work"
            case .steps: return "steps"
            default: return "other"
            }
        }
    }

    func testWaitsOnTheReaderOnlyWhileTheTurnIsOn() {
        XCTAssertEqual(ConversationProposal.state(proposal("running").tool!, live: true), .waiting)
        XCTAssertEqual(ConversationProposal.state(proposal("running").tool!, live: false), .declined)
        XCTAssertEqual(ConversationProposal.state(proposal("done").tool!, live: false), .approved)
        XCTAssertEqual(ConversationProposal.state(proposal("failed").tool!, live: true), .declined)
    }

    func testHoldsALongPlanToItsStart() {
        XCTAssertFalse(ConversationProposal.held("a\nb\nc"))
        XCTAssertTrue(ConversationProposal.held((1...12).map { "\($0). step" }.joined(separator: "\n")))
    }

    func testNamesThePlanByItsFirstWordsAndCountsItsSteps() {
        let gist = ConversationProposal.gist("# Ship `v2`\n\nWhy.\n\n1. Build\n   1. Lint\n2. Test")
        XCTAssertEqual(gist.title, "Ship v2")
        XCTAssertEqual(gist.steps, 2)
        XCTAssertEqual(ConversationProposal.gist("1. Build\n2. Test").title, "Build")
    }

    func testLeavesOutATitlesOwnWordForAPlan() {
        XCTAssertEqual(ConversationProposal.gist("# Plan: ship it").title, "ship it")
        XCTAssertEqual(ConversationProposal.gist("## Implementation plan\n\nShip it.").title, "Ship it.")
        XCTAssertEqual(ConversationProposal.gist("# Planner fixes").title, "Planner fixes")
    }

    func testCountsNoStepsWhereTheNumbersStartOverOrSitInACodeBlock() {
        XCTAssertEqual(ConversationProposal.gist("# Ship it\n1. Build\n2. Test\n\n## Later\n1. Tidy").steps, 0)
        XCTAssertEqual(ConversationProposal.gist("# Ship it\n```\n1. a\n2. b\n```").steps, 0)
        XCTAssertEqual(ConversationProposal.gist("").title, "")
    }

    func testStandsUnderItsPromptOutOfTheFinishedTurnsFold() {
        let items = [
            item(["id": "q", "kind": "prompt", "text": "Plan the release"]), read("r1"), read("r2"), proposal("done"),
            item(["id": "e1", "kind": "tool", "what": "edit", "verb": "Edited", "subject": "a.ts", "state": "done"]),
            item(["id": "a", "kind": "text", "text": "Shipped."]),
        ]
        let rows = ConversationRow.rows(items)
        XCTAssertEqual(kinds(rows), ["item", "proposal", "work", "item"])
        guard case .work(let work) = rows[2] else { return XCTFail("no fold") }
        XCTAssertFalse(work.rows.contains { $0.holds("p1") })
    }

    func testIsARowOfItsOwnInTheLiveTurn() {
        let items = [item(["id": "q", "kind": "prompt", "text": "Plan the release"]), read("r1"), read("r2"),
                     proposal("running")]
        XCTAssertEqual(kinds(ConversationRow.rows(items, live: true)), ["item", "steps", "proposal"])
    }
}

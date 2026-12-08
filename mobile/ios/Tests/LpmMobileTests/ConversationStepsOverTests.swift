import XCTest
@testable import LpmMobile

/// The desktop's stepsOver.test.ts: the steps the agent has written past in its turn.
final class ConversationStepsOverTests: XCTestCase {
    private func entry(_ fields: [String: Any]) -> ConversationItem { ConversationItem(fields)! }

    private func prompt(_ id: String) -> ConversationItem { entry(["id": id, "kind": "prompt", "text": id]) }
    private func text(_ id: String) -> ConversationItem { entry(["id": id, "kind": "text", "text": id]) }

    private func tool(_ id: String, _ what: String, _ extra: [String: Any] = [:]) -> ConversationItem {
        let fields: [String: Any] = ["id": id, "kind": "tool", "what": what, "verb": "Ran", "state": "done"]
        return entry(fields.merging(extra) { $1 })
    }

    private func edit(_ id: String, _ state: String = "done") -> ConversationItem {
        tool(id, "edit", ["path": "\(id).ts", "state": state])
    }

    private func rows(_ items: [ConversationItem], live: Bool = true, splitAt: String? = nil) -> [ConversationRow] {
        ConversationRow.rows(items, live: live, splitAt: splitAt)
    }

    private func over(_ rows: [ConversationRow]) -> [String] {
        rows.filter { if case .steps(_, true) = $0 { return true } else { return false } }.map(\.id)
    }

    func testFoldInTheTurnItsOnWithTheStepsAfterItsNewestWordsOpen() {
        let items = [prompt("p"), text("t1"), edit("e1"), edit("e2"), tool("x1", "run"),
                     text("t2"), edit("e3"), edit("e4"), text("t3"), tool("r1", "read"), edit("e5")]
        let drawn = rows(items)
        XCTAssertEqual(drawn.map(\.id), ["p", "t1", "steps:e1", "t2", "steps:e3", "t3", "steps:r1"])
        XCTAssertEqual(over(drawn), ["steps:e1", "steps:e3"])
        XCTAssertTrue(drawn[2].holds("e2"))
        XCTAssertEqual(over(rows(Array(items.prefix(5)))), [])
    }

    func testKeepTheirRowAndDrawAgainOnlyAsTheyFold() {
        let items = [prompt("p"), edit("e1"), edit("e2")]
        let before = rows(items)[1]
        let after = rows(items + [text("t")])[1]
        XCTAssertEqual(after.id, before.id)
        XCTAssertNotEqual(after, before)
        XCTAssertEqual(after, rows(items + [text("t"), edit("e3")])[1])
    }

    func testStayWhenTheyreOneLineAlreadyAThoughtsAside() {
        XCTAssertEqual(over(rows([prompt("p"), tool("x", "run"), text("t")])), [])
        XCTAssertEqual(over(rows([prompt("p"), tool("r1", "read"), tool("r2", "read"), text("t")])), [])
        XCTAssertEqual(over(rows([prompt("p"), tool("k", "think"), tool("x", "run"), text("t")])), [])
    }

    func testStayWhileOneStillRuns() {
        XCTAssertEqual(over(rows([prompt("p"), edit("e1"), tool("x", "run", ["state": "running"]), text("t")])), [])
    }

    func testStayWhenTheFailuresUnderTheLineWouldMakeItNoShorter() {
        XCTAssertEqual(over(rows([prompt("p"), edit("e1"), edit("f1", "failed"), text("t")])), [])
        XCTAssertEqual(over(rows([prompt("p"), edit("e1"), edit("e2"), edit("f1", "failed"), text("t")])), ["steps:e1"])
        let retried = [prompt("p"), edit("f1", "failed"), tool("f2", "edit", ["path": "f1.ts"]), text("t")]
        XCTAssertEqual(over(rows(retried)), ["steps:f1"])
    }

    func testLeaveSubagentsAndPlansWhereTheyAre() {
        let items = [prompt("p"), edit("e1"), edit("e2"), tool("a", "other", ["agent": ["kind": "Explore"]]),
                     tool("d", "other", ["plan": "# Plan"]), text("t")]
        let drawn = rows(items)
        XCTAssertEqual(drawn.map(\.id), ["p", "steps:e1", "a", "d", "t"])
        XCTAssertEqual(over(drawn), ["steps:e1"])
    }

    func testBreakWhereTheReadersNewEntriesStartEachPartByItsOwnLength() {
        let items = [prompt("p"), edit("e1"), edit("e2"), edit("e3"), text("t")]
        XCTAssertEqual(over(rows(items, splitAt: "e3")), ["steps:e1"])
    }

    func testGoBehindTheTurnsOneLineWhenItEndsAndStayFoldedInOneWhosePromptIsntLoaded() {
        let items = [prompt("p"), edit("e1"), edit("e2"), text("t1"), edit("e3"), text("t2")]
        let done = rows(items, live: false)
        XCTAssertEqual(done.map(\.id), ["p", "work:p", "t2"])
        guard case .work(let work) = done[1] else { return XCTFail("no work") }
        XCTAssertEqual(over(work.rows), [])
        let cut = Array(items.dropFirst())
        XCTAssertEqual(over(rows(cut)), ["steps:e1"])
        XCTAssertEqual(over(rows(cut, live: false)), ["steps:e1"])
        XCTAssertEqual(over(rows(Array(cut.prefix(3)), live: false)), ["steps:e1"])
    }
}

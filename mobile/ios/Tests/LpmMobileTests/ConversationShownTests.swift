import XCTest
@testable import LpmMobile

@MainActor
final class ConversationShownTests: XCTestCase {
    private func prompt(_ id: String) -> ConversationItem {
        ConversationItem(["id": id, "kind": "prompt", "text": id])!
    }

    private func read(_ id: String, _ path: String) -> ConversationItem {
        ConversationItem(["id": id, "kind": "tool", "what": "read", "verb": "Read", "state": "done", "path": path])!
    }

    private func answer(_ id: String) -> ConversationItem {
        ConversationItem(["id": id, "kind": "text", "text": "Changed `a.ts`."])!
    }

    func testTheSameEntriesMakeNothingAgain() {
        let cache = ConversationShownCache()
        let items = [prompt("p"), read("r", "src/a.ts"), answer("a")]
        let first = cache.shown(items, live: false, firstNew: nil)
        XCTAssertEqual(first.entries, ["p", "r", "a"])
        XCTAssertNotNil(first.links.url("a.ts"))
        let again = cache.shown(items, live: false, firstNew: nil)
        XCTAssertEqual(again.rows, first.rows)
    }

    func testTheAgentStartingKeepsTheTurnItFinishedFoldedUntilSomethingComesIn() {
        let cache = ConversationShownCache()
        let items = [prompt("p"), read("r", "src/a.ts"), read("s", "src/b.ts"), answer("a")]
        let finished = cache.shown(items, live: false, firstNew: nil)
        XCTAssertEqual(finished.rows.map(\.id), ["p", "work:p", "a"])
        XCTAssertNotEqual(ConversationShownCache().shown(items, live: true, firstNew: nil).rows, finished.rows)
        // Working before the prompt is in, and still once that's held: the turn stays folded.
        XCTAssertEqual(cache.shown(items, live: true, firstNew: nil).rows, finished.rows)
        let held = cache.shown(items, live: true, settled: true, firstNew: nil)
        XCTAssertTrue(held.live)
        XCTAssertFalse(held.working)
        XCTAssertEqual(held.rows, finished.rows)
        let next = cache.shown(items + [prompt("p2")], live: true, firstNew: nil)
        XCTAssertTrue(next.working)
        XCTAssertEqual(next.rows.map(\.id), ["p", "work:p", "a", "p2"])
    }

    func testATurnFoldsWithItsLastAnswerRatherThanBeforeIt() {
        let cache = ConversationShownCache()
        let going = [prompt("p"), read("r", "src/a.ts"), read("s", "src/b.ts")]
        let working = cache.shown(going, live: true, firstNew: nil)
        XCTAssertTrue(working.working)
        // Done before the answer is in: the turn stays open on what it holds.
        let early = cache.shown(going, live: false, firstNew: nil)
        XCTAssertTrue(early.live)
        XCTAssertEqual(early.rows, working.rows)
        let done = cache.shown(going + [answer("a")], live: false, firstNew: nil)
        XCTAssertFalse(done.live)
        XCTAssertEqual(done.rows.map(\.id), ["p", "work:p", "a"])
    }

    func testATurnItsReaderStayedInFoldsOnlyOnceTheyAreBackAtTheEnd() {
        let cache = ConversationShownCache()
        let going = [prompt("p"), read("r", "src/a.ts"), read("s", "src/b.ts"), answer("a")]
        let next = going + [prompt("p2")]
        let working = cache.shown(going, live: true, firstNew: nil, unfolded: ["p"]).rows
        XCTAssertEqual(cache.shown(next, live: true, firstNew: nil, unfolded: ["p"]).rows.map(\.id),
                       working.map(\.id) + ["p2"])
        XCTAssertEqual(cache.shown(next, live: true, firstNew: nil).rows.map(\.id), ["p", "work:p", "a", "p2"])
    }

    func testTheQuestionAnAgentWaitsOnIsNoRowWhileItsTurnIsOn() {
        let question = ConversationItem(["id": "q", "kind": "tool", "what": "other", "verb": "Asking",
                                         "subject": "Which one?", "state": "running"])!
        let items = [prompt("p"), read("r", "src/a.ts"), question]
        let holds = { (shown: ConversationShown) in shown.rows.contains { $0.holds("q") } }
        XCTAssertFalse(holds(ConversationShownCache().shown(items, live: true, firstNew: nil)))
        XCTAssertTrue(holds(ConversationShownCache().shown(items, live: false, firstNew: nil)))
    }

    func testAStatusWithNoEntriesAfterItIsTakenOnceItHolds() {
        let cache = ConversationShownCache()
        let items = [prompt("p"), read("r", "src/a.ts"), read("s", "src/b.ts"), answer("a")]
        XCTAssertTrue(cache.shown(items, live: true, firstNew: nil).working)
        XCTAssertTrue(cache.shown(items, live: false, firstNew: nil).working)
        let settled = cache.shown(items, live: false, settled: false, firstNew: nil)
        XCTAssertFalse(settled.live)
        XCTAssertEqual(settled.rows.map(\.id), ["p", "work:p", "a"])
    }

    func testNewEntriesShowAndANewFileLinks() {
        let cache = ConversationShownCache()
        var items = [prompt("p"), read("r", "src/a.ts")]
        _ = cache.shown(items, live: true, firstNew: nil)
        items.append(read("s", "src/b.ts"))
        let shown = cache.shown(items, live: true, firstNew: nil)
        XCTAssertEqual(shown.entries, ["p", "r", "s"])
        XCTAssertEqual(shown.newest, "Read")
        XCTAssertNotNil(shown.links.url("b.ts"))
    }

    func testTheSessionEndsOnItsLastTurnsReply() {
        func ends(_ items: [ConversationItem], live: Bool = false) -> String? {
            ConversationShownCache().shown(items, live: live, firstNew: nil).reply
        }
        let first = [prompt("p"), read("r", "src/a.ts"), answer("a")]
        let notice = ConversationItem(["id": "n", "kind": "notice", "notice": "error", "text": "Limit"])!
        XCTAssertEqual(ends(first), "a")
        XCTAssertEqual(ends(first + [notice]), "a")
        XCTAssertEqual(ends(first + [prompt("q"), answer("b")]), "b")
        XCTAssertNil(ends(first + [prompt("q"), read("s", "src/b.ts")]), "no reply in the last turn")
        XCTAssertNil(ends(first + [prompt("q"), answer("b")], live: true), "still going")
        XCTAssertNil(ends([]))
    }
}

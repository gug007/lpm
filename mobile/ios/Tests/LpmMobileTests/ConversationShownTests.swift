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

    func testTheAgentStartingFoldsTheLastTurnAgain() {
        let cache = ConversationShownCache()
        let items = [prompt("p"), read("r", "src/a.ts"), read("s", "src/b.ts"), answer("a")]
        let finished = cache.shown(items, live: false, firstNew: nil)
        let going = cache.shown(items, live: true, firstNew: nil)
        XCTAssertNotEqual(finished.rows, going.rows)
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
}

import XCTest
@testable import LpmMobile

/// What the run of a to-do to review left, and where its Open Tab goes.
@MainActor
final class TodoResultTests: XCTestCase {
    private func item(_ status: String, endedAt: Double = 0) throws -> TodoItem {
        try XCTUnwrap(TodoItem(["id": "a", "project": "shop", "text": "Fix the cart", "status": status, "agent": "claude",
                                "tab": "shop-copy|shop-copy-1", "endedAt": endedAt]))
    }

    func testAnotherRunLetsGoOfTheLastOnesResult() throws {
        let store = TodosStore()
        store.apply(rev: 1, items: [try item("review", endedAt: 10)], error: nil)
        store.apply(TodoResult(["id": "a", "answer": "Done."]))
        store.apply(rev: 2, items: [try item("review", endedAt: 10)], error: nil)
        XCTAssertNotNil(store.results["a"])
        store.apply(rev: 3, items: [try item("review", endedAt: 20)], error: nil)
        XCTAssertNil(store.results["a"])
    }

    func testReadsWhatARunLeft() throws {
        let result = TodoResult(["id": "a", "ok": true, "project": "shop-copy", "tab": "shop-copy-2", "answer": "Done.",
                                 "changes": ["files": 2, "added": 38, "removed": 4, "run": true, "uncommitted": true]])
        XCTAssertEqual(result.project, "shop-copy")
        XCTAssertEqual(result.answer, "Done.")
        let changes = try XCTUnwrap(result.changes)
        XCTAssertEqual([changes.files, changes.added, changes.removed], [2, 38, 4])
        XCTAssertTrue(changes.ofRun && changes.uncommitted)
    }

    func testACopyThatIsGoneLeavesNothing() {
        let gone = TodoResult(["id": "a", "ok": true, "project": "", "tab": "", "changes": NSNull()])
        XCTAssertNil(gone.changes)
        XCTAssertNil(gone.answer)
        XCTAssertNil(gone.tabRef)
    }

    func testOpenTabFollowsWhereTheAgentIsNow() throws {
        let store = TodosStore()
        XCTAssertEqual(store.openTab(of: try item("review"))?.tab, "shop-copy-1", "until the Mac says")
        store.apply(TodoResult(["id": "a", "project": "shop-copy", "tab": "shop-copy-2"]))
        XCTAssertEqual(store.openTab(of: try item("review"))?.tab, "shop-copy-2")
        store.apply(TodoResult(["id": "a", "project": "shop-copy", "tab": ""]))
        XCTAssertNil(store.openTab(of: try item("review")))
        XCTAssertEqual(store.openTab(of: try item("running"))?.tab, "shop-copy-1")
    }

    func testOnlyALongAnswerIsCut() {
        XCTAssertFalse(TodoResult.isLong("All 12 tests pass."))
        XCTAssertTrue(TodoResult.isLong(String(repeating: "word ", count: 100)))
        XCTAssertTrue(TodoResult.isLong(Array(repeating: "- a", count: 9).joined(separator: "\n")))
    }
}

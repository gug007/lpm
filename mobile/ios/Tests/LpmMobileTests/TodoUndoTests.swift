import XCTest
@testable import LpmMobile

@MainActor
final class TodoUndoTests: XCTestCase {
    private func todo(_ id: String, _ fields: [String: Any] = [:]) -> TodoItem {
        TodoItem(["id": id, "project": "shop", "text": "Fix the cart \(id)"].merging(fields) { $1 })!
    }

    func testADeletedToDoIsBackInItsPlaceOnUndo() {
        let store = TodosStore()
        store.apply(rev: 1, items: [todo("a"), todo("b"), todo("c")], error: nil)
        store.remove(todo("b"))
        XCTAssertEqual(store.items.map(\.id), ["a", "c"])
        XCTAssertEqual(store.removingMessage, "Deleted “Fix the cart b”")
        store.apply(rev: 2, items: [todo("a"), todo("b"), todo("c"), todo("d")], error: nil)
        XCTAssertEqual(store.items.map(\.id), ["a", "c", "d"], "the Mac hasn't heard yet")
        store.undoRemove()
        XCTAssertEqual(store.items.map(\.id), ["a", "b", "c", "d"])
        XCTAssertNil(store.removingMessage)
    }

    func testDeletesInARowShareOneUndoAndGoTogether() {
        let store = TodosStore()
        store.apply(rev: 1, items: [todo("a"), todo("b"), todo("c")], error: nil)
        store.remove(todo("a"))
        store.remove(todo("b"))
        XCTAssertEqual(store.removingMessage, "Deleted 2 to-dos")
        store.finishRemoving()
        XCTAssertEqual(store.items.map(\.id), ["c"])
        XCTAssertNil(store.removingMessage)
    }

    func testARunningToDoSaysItsAgentWaitsForAnAnswer() {
        let model = AppModel()
        model.projects = [Project(["name": "shop", "running": true, "statusEntries": [
            ["key": "claude_code_t-1", "value": "Waiting", "paneID": "t-1"],
            ["key": "claude_code_t-2", "value": "Running", "paneID": "t-2"],
        ]])]
        XCTAssertTrue(model.todoNeedsYou(todo("a", ["status": "running", "tab": "shop|t-1"])))
        XCTAssertFalse(model.todoNeedsYou(todo("a", ["status": "review", "tab": "shop|t-1"])))
        XCTAssertFalse(model.todoNeedsYou(todo("a", ["status": "running", "tab": "shop|t-2"])))
        XCTAssertFalse(model.todoNeedsYou(todo("a", ["status": "running", "tab": "docs|t-1"])))
    }
}

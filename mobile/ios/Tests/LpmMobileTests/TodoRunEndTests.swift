import XCTest
@testable import LpmMobile

/// How a to-do's run ended, the agent and place the next one starts from, and the
/// project one from the Inbox is given.
final class TodoRunEndTests: XCTestCase {
    private func item(_ fields: [String: Any]) throws -> TodoItem {
        try XCTUnwrap(TodoItem(["id": "a", "project": "shop", "text": "Fix the cart", "status": "review"]
            .merging(fields) { _, new in new }))
    }

    func testARunSaysHowItEnded() throws {
        XCTAssertEqual(try item([:]).ended.said, "finished", "an older Mac doesn't say")
        XCTAssertEqual(try item(["ended": "stopped"]).ended.said, "stopped")
        XCTAssertEqual(try item(["ended": "error"]).ended.said, "hit a problem")
        XCTAssertEqual(try item(["endedAt": 5, "workedMs": 60_000]).workedMs, 60_000)
    }

    func testHowLongItRan() {
        XCTAssertEqual(todoRanFor(0), "")
        XCTAssertEqual(todoRanFor(20_000), "1 min")
        XCTAssertEqual(todoRanFor(14 * 60_000), "14 min")
        XCTAssertEqual(todoRanFor(60 * 60_000), "1h")
        XCTAssertEqual(todoRanFor(65 * 60_000), "1h 5m")
    }

    func testTheNextOneStartsFromTheLastPicks() throws {
        let defaults = try XCTUnwrap(UserDefaults(suiteName: "TodoRunEndTests"))
        defer { defaults.removePersistentDomain(forName: "TodoRunEndTests") }
        XCTAssertEqual(TodoRunChoice.place(defaults), "here")
        TodoRunChoice.remember(agent: "codex", place: "worktree", in: defaults)
        XCTAssertEqual(TodoRunChoice.agent(defaults), "codex")
        XCTAssertEqual(TodoRunChoice.place(defaults), "worktree")
        TodoRunChoice.remember(agent: "codex", place: "tab", in: defaults)
        XCTAssertEqual(TodoRunChoice.place(defaults), "here", "an open tab is picked each time")
    }

    func testOneFromTheInboxIsGivenAProject() throws {
        let frame = try XCTUnwrap(JSONSerialization.jsonObject(
            with: Data(Wire.todoUpdate(id: "todo-4", project: "blog").utf8)) as? [String: String])
        XCTAssertEqual(frame, ["t": "todoUpdate", "id": "todo-4", "project": "blog"])
        let server = DemoServer()
        server.receive(Wire.todoUpdate(id: "todo-4", project: "blog"))
        XCTAssertEqual(server.world.todos.first { $0.id == "todo-4" }?.project, "blog")
    }

    @MainActor
    func testWordsOfAChatAreKeptAsATodo() async {
        let model = AppModel()
        model.enterDemo()
        for _ in 0 ..< 100 where !model.todos.available { try? await Task.sleep(for: .milliseconds(50)) }
        let toast = model.keepAsTodo("Refund the double charge", from: "storefront")
        XCTAssertEqual(toast.tap, .todos)
        XCTAssertEqual(toast.action, "Open")
        for _ in 0 ..< 100 where !model.todos.items.contains(where: { $0.text == "Refund the double charge" }) {
            try? await Task.sleep(for: .milliseconds(50))
        }
        XCTAssertEqual(model.todos.items.first { $0.text == "Refund the double charge" }?.project, "storefront")
    }
}

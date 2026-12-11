import XCTest
@testable import LpmMobile

/// The demo Mac keeps to-dos that wait for a day as todos_day.rs does.
final class DemoTodoDaysTests: XCTestCase {
    private let server = DemoServer()

    private var waiting: [String] {
        server.world.todos.filter { $0.status == "todo" }.sorted { $0.rank < $1.rank }.map(\.id)
    }

    private func send(_ fields: [String: Any]) { server.receive(Wire.json(fields)) }

    private func demo(_ id: String) throws -> DemoTodo {
        try XCTUnwrap(server.world.todos.first { $0.id == id })
    }

    func testTheSampleOneWaitsEighteenDays() throws {
        let held = try demo("todo-8")
        XCTAssertEqual(held.project, "blog")
        XCTAssertEqual(held.nextOn, RecapDates.adding(18, to: RecapDates.today()))
        XCTAssertEqual(waiting.last, "todo-8")
        XCTAssertEqual(held.wire["nextOn"] as? String, held.nextOn)
        XCTAssertEqual(held.wire["cameUp"] as? String, "")
    }

    func testDatedOnesGoLastSoonestFirst() {
        send(["t": "todoUpdate", "id": "todo-2", "nextOn": DemoTodo.day(ahead: 30)])
        send(["t": "todoAdd", "project": "blog", "text": "Soon", "nextOn": DemoTodo.day(ahead: 2)])
        XCTAssertEqual(waiting, ["todo-3", "todo-4", "todo-5", "todo-6", "todo-new-1", "todo-8", "todo-2"])
        send(["t": "todoMove", "id": "todo-2", "before": "todo-3"])
        XCTAssertEqual(waiting.last, "todo-2")
    }

    func testANewOneGoesBelowUpNextWithoutCountingDatedOnes() {
        send(["t": "todoUpdate", "id": "todo-3", "nextOn": DemoTodo.day(ahead: 3)])
        send(["t": "todoAdd", "project": "", "text": "New"])
        XCTAssertEqual(waiting, ["todo-2", "todo-4", "todo-5", "todo-new-1", "todo-6", "todo-3", "todo-8"])
    }

    func testTodayMovesItToTheTopAndADayClearsThat() throws {
        send(["t": "todoUpdate", "id": "todo-6", "nextOn": DemoTodo.day()])
        XCTAssertEqual(waiting.first, "todo-6")
        XCTAssertEqual(try demo("todo-6").nextOn, "")
        XCTAssertEqual(try demo("todo-6").cameUp, DemoTodo.day())
        send(["t": "todoUpdate", "id": "todo-6", "nextOn": ""])
        XCTAssertEqual(try demo("todo-6").cameUp, "")
        XCTAssertEqual(waiting.first, "todo-6")
    }

    func testTickingKeepsItsDayAndRunningLetsGoOfIt() throws {
        let day = try demo("todo-8").nextOn
        send(["t": "todoUpdate", "id": "todo-8", "status": "done"])
        XCTAssertEqual(try demo("todo-8").nextOn, day)
        send(["t": "todoUpdate", "id": "todo-8", "status": "todo"])
        XCTAssertEqual(waiting.last, "todo-8")
        send(["t": "todoRun", "id": "todo-8", "agent": "claude", "where": "here"])
        XCTAssertEqual(try demo("todo-8").status, "running")
        XCTAssertEqual(try demo("todo-8").nextOn, "")
    }

    func testWhatIsNotADayIsRefused() throws {
        let day = try demo("todo-8").nextOn
        let refused = expectation(description: "refused")
        server.deliver = { text in
            if text.contains("isn't a day.") { refused.fulfill() }
        }
        send(["t": "todoUpdate", "id": "todo-8", "nextOn": "soon"])
        wait(for: [refused], timeout: 2)
        XCTAssertEqual(try demo("todo-8").nextOn, day)
    }
}

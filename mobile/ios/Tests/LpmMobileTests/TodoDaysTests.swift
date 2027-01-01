import XCTest
@testable import LpmMobile

/// Next on a day: where a to-do that waits for one is listed, the days the phone
/// offers, how a row says it, what the phone sends, and the demo Mac's rules.
final class TodoDaysTests: XCTestCase {
    private let english = Locale(identifier: "en_US")

    private func todo(_ id: String, _ fields: [String: Any] = [:]) -> TodoItem {
        TodoItem(["id": id, "text": id, "status": "todo"].merging(fields) { $1 })!
    }

    private func mark(_ fields: [String: Any]) -> (text: String, spoken: String)? {
        TodoDay.mark(todo("a", fields), today: "2026-12-11", locale: english)
    }

    private func sections(_ todos: [TodoItem]) -> [String: [String]] {
        Dictionary(uniqueKeysWithValues: TodoListing.sections(todos, .all).map { ($0.id, $0.items.map(\.id)) })
    }

    private func frame(_ json: String) throws -> [String: String] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: String])
    }

    func testDoneOnesPastTheWeekAreListedApartWithTheirDays() {
        let now = Date(timeIntervalSince1970: 40 * 86_400)
        let done = { (id: String, daysAgo: Double) in
            self.todo(id, ["status": "done", "doneAt": (now.timeIntervalSince1970 - daysAgo * 86_400) * 1_000])
        }
        let lists = TodoListing.done([done("old", 12), done("new", 1), done("older", 20), todo("open")], .all, now: now)
        XCTAssertEqual(lists.week.map(\.id), ["new"])
        XCTAssertEqual(lists.earlier.map(\.id), ["old", "older"])
        XCTAssertEqual(lists.earlier.map { todoDoneAge($0.doneAt, now: now) }, ["12d", "20d"])
    }

    func testAMacWithoutDaysLeavesThemEmpty() {
        XCTAssertEqual(todo("a").nextOn, "")
        XCTAssertEqual(todo("a").cameUp, "")
        XCTAssertEqual(todo("a", ["nextOn": "2026-12-29"]).nextOn, "2026-12-29")
        XCTAssertEqual(todo("a", ["cameUp": "2026-12-11"]).cameUp, "2026-12-11")
    }

    func testOneThatWaitsForItsDayIsNeverUpNext() {
        let waiting = ["a", "b", "c", "d"].enumerated().map { todo($1, ["rank": $0 + 1]) }
        let held = todo("held", ["rank": 0, "nextOn": "2026-12-29"])
        XCTAssertEqual(sections([held] + waiting), ["next": ["a", "b", "c"], "later": ["held", "d"]])
        XCTAssertEqual(sections([held, waiting[0]]), ["next": ["a"], "later": ["held"]])
        XCTAssertEqual(sections([held]), ["later": ["held"]])
    }

    func testOneWhoseAgentAsksComesFirst() {
        let todos = [todo("asks", ["status": "running", "updatedAt": 1]),
                     todo("works", ["status": "running", "updatedAt": 2]), todo("done", ["status": "review"])]
        let shape = { (asking: Set<String>) in
            TodoListing.sections(todos, .all, asks: { asking.contains($0.id) }).map { "\($0.label): \($0.items.map(\.id))" }
        }
        XCTAssertEqual(shape(["asks"]), [#"Needs your answer: ["asks"]"#, #"Needs your review: ["done"]"#,
                                         #"Running: ["works"]"#])
        XCTAssertEqual(shape(["asks", "works", "done"]), [#"Needs your answer: ["works", "asks"]"#,
                                                          #"Needs your review: ["done"]"#])
        XCTAssertEqual(shape([]), [#"Needs your review: ["done"]"#, #"Running: ["works", "asks"]"#])
    }

    func testADayThatPassedStillWaitsForTheMacToMoveIt() {
        XCTAssertEqual(sections([todo("held", ["nextOn": "2001-01-01"])]), ["later": ["held"]])
    }

    func testTheMenuOffersFourDaysFromToday() {
        let days = { TodoDay.choices(today: $0).map(\.day) }
        XCTAssertEqual(TodoDay.choices(today: "2026-12-11").map(\.title),
                       ["Tomorrow", "Monday", "In 2 weeks", "In a month"])
        XCTAssertEqual(days("2026-12-11"), ["2026-12-12", "2026-12-14", "2026-12-25", "2027-01-11"])
        XCTAssertEqual(days("2026-12-14"), ["2026-12-15", "2026-12-21", "2026-12-28", "2027-01-14"])
        XCTAssertEqual(days("2026-12-13")[1], "2026-12-14")
        XCTAssertEqual(days("2027-01-31")[3], "2027-02-28")
    }

    func testOnASundayOnlyTomorrowIsTicked() {
        let choices = TodoDay.choices(today: "2026-12-13")
        XCTAssertEqual(choices.filter { $0.day == "2026-12-14" }.map(\.title), ["Tomorrow", "Monday"])
        XCTAssertEqual(TodoDay.picked("2026-12-14", from: choices)?.title, "Tomorrow")
        XCTAssertEqual(TodoDay.picked("2026-12-27", from: choices)?.title, "In 2 weeks")
        XCTAssertNil(TodoDay.picked("2026-12-29", from: choices))
        XCTAssertNil(TodoDay.picked("", from: choices))
    }

    func testARowSaysTheDayAndTheYearOnlyWhenItIsFarOff() {
        XCTAssertEqual(mark(["nextOn": "2026-12-29"])?.text, "Dec 29")
        XCTAssertEqual(mark(["nextOn": "2026-12-29"])?.spoken, "Next on December 29")
        XCTAssertEqual(mark(["nextOn": "2027-12-10"])?.text, "Dec 10")
        XCTAssertEqual(mark(["nextOn": "2027-12-11"])?.text, "Dec 11, 2027")
        XCTAssertEqual(mark(["nextOn": "2027-12-11"])?.spoken, "Next on December 11, 2027")
        XCTAssertEqual(TodoDay.full("2026-12-12", today: "2026-12-11", locale: english), "Sat, Dec 12")
    }

    func testOnlyAWaitingOneThatCameUpTodaySaysToday() {
        XCTAssertEqual(mark(["cameUp": "2026-12-11"])?.text, "Today")
        XCTAssertEqual(mark(["cameUp": "2026-12-11"])?.spoken, "Next on today")
        XCTAssertNil(mark(["cameUp": "2026-12-10"]))
        XCTAssertNil(mark([:]))
        XCTAssertNil(mark(["cameUp": "2026-12-11", "status": "running"]))
        XCTAssertNil(mark(["nextOn": "2026-12-29", "status": "done"]))
    }

    func testTheDayIsSentOnlyWhenPickedAndClearedWithAnEmptyOne() throws {
        XCTAssertEqual(try frame(Wire.todoAdd(project: "web", text: "Fix it", nextOn: "")),
                       ["t": "todoAdd", "project": "web", "text": "Fix it"])
        XCTAssertEqual(try frame(Wire.todoAdd(project: "web", text: "Fix it", nextOn: "2026-12-29")),
                       ["t": "todoAdd", "project": "web", "text": "Fix it", "nextOn": "2026-12-29"])
        XCTAssertEqual(try frame(Wire.todoUpdate(id: "a", nextOn: "2026-12-29")),
                       ["t": "todoUpdate", "id": "a", "nextOn": "2026-12-29"])
        XCTAssertEqual(try frame(Wire.todoUpdate(id: "a", nextOn: "")), ["t": "todoUpdate", "id": "a", "nextOn": ""])
        XCTAssertEqual(try frame(Wire.todoUpdate(id: "a", status: "done")),
                       ["t": "todoUpdate", "id": "a", "status": "done"])
    }
}

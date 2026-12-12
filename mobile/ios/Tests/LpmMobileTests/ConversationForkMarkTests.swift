import XCTest
@testable import LpmMobile

/// The desktop's src/conversation/forkMarks.test.ts, on the phone's rows.
final class ConversationForkMarkTests: XCTestCase {
    private let now = Calendar.current.date(from: DateComponents(year: 2026, month: 12, day: 2, hour: 12))!

    private func at(_ minutes: Double) -> Date { now.addingTimeInterval(minutes * 60) }

    private func entry(_ id: String, _ kind: String, _ minutes: Double) -> ConversationItem {
        ConversationItem(["id": id, "kind": kind, "text": id, "at": at(minutes).timeIntervalSince1970 * 1000])!
    }

    private var chat: [ConversationItem] {
        [entry("p1", "prompt", -50), entry("t1", "text", -49), entry("p2", "prompt", -30),
         entry("t2", "text", -29), entry("p3", "prompt", -10), entry("t3", "text", -9)]
    }

    private func ids(_ forks: [ConversationForkMark]) -> [String] {
        ConversationRow.rows(chat, now: now, forks: forks).map(\.id)
    }

    func testAForksMarkGoesBeforeItsFirstTurnOfItsOwn() {
        let from = ConversationForkMark(id: "from", kind: .from, label: "Search", at: at(-20))
        XCTAssertEqual(ids([from]), ["p1", "t1", "p2", "t2", "fork:from", "p3", "t3"])
    }

    func testTheMarkGoesLastWhileTheForkHasSaidNothingOfItsOwn() {
        let from = ConversationForkMark(id: "from", kind: .from, label: "Search", at: at(-5))
        XCTAssertEqual(ids([from]).last, "fork:from")
    }

    func testTheOriginalIsMarkedAfterTheTurnTheForkWasCutAt() {
        let into = ConversationForkMark(id: "t-2", kind: .into, label: "Search · fork", at: at(-5), cut: "t1")
        XCTAssertEqual(ids([into]), ["p1", "t1", "fork:t-2", "p2", "t2", "p3", "t3"])
    }

    func testACutNotReadYetIsLeftOut() {
        let into = ConversationForkMark(id: "t-2", kind: .into, label: "Search · fork", at: at(-40), cut: "gone")
        XCTAssertFalse(ids([into]).contains("fork:t-2"))
    }

    func testMarksAreReadFromTheTabList() {
        let marks = ConversationForkMark.list([
            ["id": "from", "kind": "from", "label": "Claude", "at": 1_000.0, "tab": "shop-1"],
            ["id": "shop-3", "kind": "into", "label": "Claude · fork", "at": 2_000.0, "cut": "e-7", "tab": "shop-3"],
            ["id": "x", "kind": "sideways", "label": "?", "at": 1.0],
        ])
        XCTAssertEqual(marks.map(\.id), ["from", "shop-3"])
        XCTAssertEqual(marks[0].tab, "shop-1")
        XCTAssertNil(marks[0].cut)
        XCTAssertEqual(marks[1].cut, "e-7")
        XCTAssertEqual(marks[1].at, Date(timeIntervalSince1970: 2))
    }
}

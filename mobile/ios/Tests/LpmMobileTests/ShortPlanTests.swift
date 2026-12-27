import XCTest
@testable import LpmMobile

/// A long live plan cut to what matters now, as the desktop's conversation/shortPlan.ts.
final class ShortPlanTests: XCTestCase {
    private func plan(_ states: String) -> [ConversationTodo] {
        states.enumerated().map { index, state in
            ConversationTodo(text: "\(index)", state: state == "d" ? .done : state == "a" ? .active : .pending)
        }
    }

    func testShowsWhatTheAgentIsOnAndTheTwoAfterIt() {
        let short = ShortPlan(plan("ddddddddappp"))
        XCTAssertEqual(short.done, 8)
        XCTAssertEqual(short.next.map(\.text), ["8", "9", "10"])
        XCTAssertEqual(short.more(of: 12), "1 more after these · Show All 12")
    }

    func testCountsWhatItLeavesOutWhereverThatIs() {
        XCTAssertEqual(ShortPlan(plan("pappppp")).more(of: 7), "4 more · Show All 7")
        XCTAssertEqual(ShortPlan(plan("appppppp")).more(of: 8), "5 more after these · Show All 8")
        XCTAssertEqual(ShortPlan(plan("dddddapp")).more(of: 8), "Show All 8")
    }

    func testStartsAtTheFirstLeftWhenNoneIsActive() {
        let short = ShortPlan(plan("dpppppp"))
        XCTAssertEqual(short.next.map(\.text), ["1", "2", "3"])
        XCTAssertTrue(short.after)
        XCTAssertEqual(ShortPlan(plan("ddddddd")).next, [])
    }
}

import XCTest
@testable import LpmMobile

/// A Stats period with no usage: which longer one it offers, and what it says.
final class StatsEmptyTests: XCTestCase {
    private func stats(_ days: Int, _ total: Int, machine: String = "all") -> AgentStats {
        AgentStats(["days": days, "totals": ["totalTokens": total]], reply: ["machine": machine])
    }

    private let studio = UsageMachine(["id": "local", "name": "Studio", "platform": "macos", "local": true, "connected": true])
    private func laptop(connected: Bool = true) -> UsageMachine {
        UsageMachine(["id": "aaaaaaaa", "name": "MacBook Pro", "platform": "macos", "connected": connected])
    }

    private func text(_ days: Int = 1, machine: String = "all", machines: [UsageMachine] = [],
                      earlier: EarlierUsage.Answer = .period(7)) -> StatsEmptyText {
        StatsEmptyText(days: days, machine: machine, machines: machines, earlier: earlier,
                       today: parseUsageDate("2026-12-25") ?? Date())
    }

    func testTheShortestLongerPeriodWithUsageIsFound() {
        var earlier = EarlierUsage()
        XCTAssertEqual(earlier.shown(stats(1, 0)), 7)
        XCTAssertEqual(earlier.received(stats(7, 0)), 30)
        XCTAssertEqual(earlier.answer, .unknown)
        XCTAssertNil(earlier.received(stats(30, 5)))
        XCTAssertEqual(earlier.answer, .period(30))
    }

    func testAnEmptyHistoryHasNoLongerPeriod() {
        var earlier = EarlierUsage()
        XCTAssertEqual(earlier.shown(stats(30, 0)), 0)
        XCTAssertNil(earlier.received(stats(0, 0)))
        XCTAssertEqual(earlier.answer, .never)

        var allTime = EarlierUsage()
        XCTAssertNil(allTime.shown(stats(0, 0)))
        XCTAssertEqual(allTime.answer, .never)
    }

    func testOnlyTheReplyAskedForCounts() {
        var earlier = EarlierUsage()
        _ = earlier.shown(stats(1, 0))
        XCTAssertNil(earlier.received(stats(30, 5)))
        XCTAssertNil(earlier.received(stats(7, 5, machine: "aaaaaaaa")))
        XCTAssertEqual(earlier.answer, .unknown)
        earlier.stop()
        XCTAssertNil(earlier.received(stats(7, 5)))
        XCTAssertEqual(earlier.answer, .unknown)
    }

    func testARefreshAsksAgainAndKeepsTheAnswerUntilThen() {
        var earlier = EarlierUsage()
        _ = earlier.shown(stats(1, 0))
        _ = earlier.received(stats(7, 5))
        XCTAssertEqual(earlier.shown(stats(1, 0)), 7)
        XCTAssertEqual(earlier.answer, .period(7))
        XCTAssertEqual(earlier.shown(stats(7, 0)), 30)
        XCTAssertEqual(earlier.answer, .unknown)
        XCTAssertNil(earlier.shown(stats(7, 5)))
        XCTAssertEqual(earlier, EarlierUsage())
    }

    func testItSpeaksOfThePeriodShown() {
        XCTAssertEqual(text().title, "No agent usage today")
        XCTAssertEqual(text().body, "Claude Code and Codex haven't run in your local projects since midnight. Earlier days are still here.")
        XCTAssertEqual(text().action, "See the last 7 days")
        let week = text(7, earlier: .period(0))
        XCTAssertEqual(week.title, "No agent usage in the last 7 days")
        XCTAssertTrue(week.body.contains("since \(shortUsageDate("2026-12-19"))."))
        XCTAssertEqual(week.action, "See all time")
    }

    func testEarlierDaysArePromisedOnlyOnceKnown() {
        let unknown = text(earlier: .unknown)
        XCTAssertEqual(unknown.title, "No agent usage today")
        XCTAssertFalse(unknown.body.contains("Earlier days"))
        XCTAssertNil(unknown.action)
        for never in [text(earlier: .never), text(0, earlier: .never)] {
            XCTAssertEqual(never.title, "No local agent usage yet")
            XCTAssertNil(never.action)
        }
    }

    func testItNamesTheComputersItSpeaksOf() {
        XCTAssertTrue(text(machines: [studio, laptop()]).body.contains("in your projects on 2 Macs since"))
        XCTAssertTrue(text(machines: [studio, laptop(connected: false)]).body.contains("in your projects on 1 of your 2 Macs since"))
        XCTAssertTrue(text(machine: "aaaaaaaa", machines: [studio, laptop()]).body.contains("in the projects on MacBook Pro since"))
        XCTAssertTrue(text(machine: "local", machines: [studio, laptop()]).body.contains("in your local projects since"))
        let never = text(machine: "aaaaaaaa", machines: [studio, laptop()], earlier: .never)
        XCTAssertEqual(never.title, "No agent usage yet")
        XCTAssertTrue(never.body.hasSuffix("after an agent runs in the projects on MacBook Pro."))
    }
}

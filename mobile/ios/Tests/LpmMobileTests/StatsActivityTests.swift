import XCTest
@testable import LpmMobile

/// The Stats screen's bars, and the period and computer it opens on.
final class StatsActivityTests: XCTestCase {
    private let calendar = Calendar.current
    private var now: Date { calendar.date(from: DateComponents(year: 2026, month: 10, day: 1, hour: 11, minute: 20))! }

    private func stats(_ days: Int, daily: [String], hours: [[String: Any]]? = nil) -> AgentStats {
        var o: [String: Any] = ["days": days, "daily": daily.map { ["date": $0, "claudeTokens": 5, "totalTokens": 5] }]
        o["hours"] = hours
        return AgentStats(o)
    }

    func testTodayIsShownByTheHourOverTheWholeDay() throws {
        let hours: [[String: Any]] = [["date": "2026-10-01T09", "claudeTokens": 7, "codexTokens": 2, "totalTokens": 9]]
        let chart = try XCTUnwrap(UsageActivityChart(stats(1, daily: ["2026-10-01"], hours: hours), days: 1, now: now))
        XCTAssertTrue(chart.hourly)
        XCTAssertEqual(chart.points.map(\.tokens), [7, 2])
        XCTAssertEqual(calendar.component(.hour, from: chart.points[0].date), 9)
        XCTAssertEqual(chart.domain.lowerBound, calendar.startOfDay(for: now))
        XCTAssertEqual(calendar.dateComponents([.day], from: chart.domain.lowerBound, to: chart.domain.upperBound).day, 1)
    }

    func testAPickedDaySaysItsTotalAndCost() throws {
        let day: [String: Any] = [
            "date": "2026-10-01", "claudeTokens": 15_000_000, "codexTokens": 2_400_000, "totalTokens": 17_400_000,
            "models": [["provider": "claude", "model": "claude-opus-5-5",
                        "tokens": ["inputTokens": 5_000_000, "outputTokens": 200_000]]],
        ]
        let stats = AgentStats(["days": 7, "daily": [["date": "2026-09-29", "totalTokens": 900], day]])
        let chart = try XCTUnwrap(UsageActivityChart(stats, days: 7, now: now))
        let bar = try XCTUnwrap(chart.bar(at: now))
        XCTAssertEqual(bar.id, "2026-10-01")
        XCTAssertEqual(bar.total, "17M · ≈ $24")
        XCTAssertTrue(bar.label.contains("1"))
        XCTAssertEqual(chart.bars[0].total, "900")
        XCTAssertNil(chart.bar(at: calendar.date(byAdding: .day, value: -1, to: now)!))
    }

    func testAPickedHourIsTodays() throws {
        let hours: [[String: Any]] = [["date": "2026-10-01T09", "claudeTokens": 7, "totalTokens": 7]]
        let chart = try XCTUnwrap(UsageActivityChart(stats(1, daily: ["2026-10-01"], hours: hours), days: 1, now: now))
        let nine = calendar.date(bySettingHour: 9, minute: 40, second: 0, of: now)!
        XCTAssertEqual(chart.bar(at: nine)?.id, "2026-10-01T09")
        XCTAssertNil(chart.bar(at: now))
    }

    func testAMacThatSaysNoHoursKeepsTheDay() throws {
        let chart = try XCTUnwrap(UsageActivityChart(stats(1, daily: ["2026-10-01"]), days: 1, now: now))
        XCTAssertFalse(chart.hourly)
        XCTAssertNil(UsageActivityChart(stats(7, daily: []), days: 7, now: now))
    }

    func testAllTimeKeepsItsLatestFourWeeks() throws {
        let days = (0..<30).map { usageDateKey(calendar.date(byAdding: .day, value: $0 - 29, to: now)!) }
        let chart = try XCTUnwrap(UsageActivityChart(stats(0, daily: days), days: 0, now: now))
        XCTAssertEqual(chart.points.count, 56)
        XCTAssertEqual(chart.strideDays, 7)
    }

    func testTheLastPickIsKeptTheComputerForEachMac() throws {
        let defaults = try XCTUnwrap(UserDefaults(suiteName: "StatsActivityTests"))
        defer { defaults.removePersistentDomain(forName: "StatsActivityTests") }
        XCTAssertEqual(StatsChoice.load(defaults), StatsChoice())
        var choice = StatsChoice(days: 7)
        choice.pick(machine: "laptop", on: "studio")
        choice.save(defaults)
        let kept = StatsChoice.load(defaults)
        XCTAssertEqual(kept.days, 7)
        XCTAssertEqual(kept.machine(on: "studio"), "laptop")
        XCTAssertEqual(kept.machine(on: "other"), StatsMachines.all)
        choice.pick(machine: StatsMachines.all, on: "studio")
        XCTAssertEqual(choice.machines, [:])
        StatsChoice(days: 14).save(defaults)
        XCTAssertEqual(StatsChoice.load(defaults).days, StatsChoice.defaultDays)
    }
}

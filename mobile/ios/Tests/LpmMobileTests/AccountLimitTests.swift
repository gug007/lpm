import XCTest
@testable import LpmMobile

/// The limit named under an account where one is picked, and the window a usage row
/// reads once one is used up.
final class AccountLimitTests: XCTestCase {
    private let now = 1_792_065_600_000.0

    private func window(_ used: Double, in minutes: Int?) -> [String: Any] {
        ["usedPercent": used, "resetsAt": minutes.map { Int(now / 1000) + $0 * 60 } ?? 0]
    }

    private func reading(weekly: [String: Any]?, fiveHour: [String: Any]?, noFiveHour: Bool = false,
                         age minutes: Int = 0) -> ProviderLimits {
        var entry: [String: Any] = ["provider": "claude", "accountId": "work", "noFiveHour": noFiveHour,
                                    "updatedAt": Int(now) - minutes * 60_000]
        entry["weekly"] = weekly
        entry["fiveHour"] = fiveHour
        return ProviderLimits(entry)
    }

    private func limit(weekly: [String: Any]?, fiveHour: [String: Any]?, noFiveHour: Bool = false) -> AccountLimit? {
        accountLimit(reading(weekly: weekly, fiveHour: fiveHour, noFiveHour: noFiveHour), now: now)
    }

    func testAnAccountWithRoomHasNoLine() {
        XCTAssertNil(accountLimit(nil, now: now))
        XCTAssertNil(limit(weekly: nil, fiveHour: nil))
        XCTAssertNil(limit(weekly: window(89.9, in: 60), fiveHour: window(40, in: 60)))
    }

    func testALimitThatIsUsedUpComesBeforeOneThatIsClose() {
        XCTAssertEqual(limit(weekly: window(97, in: 120), fiveHour: window(100, in: 105)),
                       AccountLimit(text: "5-hour limit hit, resets in 1h 45m", hit: true))
    }

    func testOfTwoUsedUpTheOneItWaitsLongestFor() {
        XCTAssertEqual(limit(weekly: window(100, in: 50 * 60), fiveHour: window(100, in: 105))?.text,
                       "Weekly limit hit, resets in 2d 2h")
        XCTAssertEqual(limit(weekly: window(100, in: 30), fiveHour: window(104, in: 105))?.text,
                       "5-hour limit hit, resets in 1h 45m")
        XCTAssertEqual(limit(weekly: window(100, in: nil), fiveHour: window(100, in: 105))?.text, "Weekly limit hit")
    }

    func testCloseToALimitNamesTheFullestWindow() {
        XCTAssertEqual(limit(weekly: window(91, in: 600), fiveHour: window(93.4, in: 85)),
                       AccountLimit(text: "93% of 5-hour limit, resets in 1h 25m", hit: false))
        XCTAssertEqual(limit(weekly: window(97, in: 120), fiveHour: window(12, in: 85))?.text,
                       "97% of weekly limit, resets in 2h")
        XCTAssertEqual(limit(weekly: window(90, in: 60), fiveHour: window(90, in: 60))?.text,
                       "90% of weekly limit, resets in 1h")
    }

    func testAWindowPastItsResetOrLeftOutByThePlanSaysNothing() {
        XCTAssertNil(limit(weekly: window(30, in: 600), fiveHour: window(100, in: -1)))
        XCTAssertNil(limit(weekly: window(30, in: 600), fiveHour: window(100, in: 60), noFiveHour: true))
    }

    private func usage(weekly: [String: Any]?, fiveHour: [String: Any]?, noFiveHour: Bool = false,
                     age: Int = 0) -> UsageRow {
        let entry: [String: Any] = ["provider": "claude", "accountId": "default", "noFiveHour": noFiveHour,
                                    "weekly": weekly as Any, "fiveHour": fiveHour as Any,
                                    "updatedAt": Int(now) - age * 60_000]
        return usageRows(LimitsSnapshot(["limits": ["claude:default": entry]]), today: nil, accounts: [],
                         now: now, macNow: now)[0]
    }

    func testAUsedUpFiveHourLimitTakesTheRow() {
        let row = usage(weekly: window(30, in: 600), fiveHour: window(100, in: 72))
        XCTAssertEqual([row.windowShort, row.detail, row.percentText], ["5h", "1h 12m", "100%"])
        XCTAssertTrue(row.reached)
        XCTAssertTrue(row.nearLimit)
        XCTAssertEqual(row.laneText, "weekly 30% used")
    }

    func testTheRowGoesBackOnceTheLimitResets() {
        let row = usage(weekly: window(30, in: 600), fiveHour: window(100, in: 0))
        XCTAssertEqual([row.windowShort, row.detail, row.percentText], ["", "10h", "30%"])
        XCTAssertFalse(row.reached)
    }

    func testWithBothUsedUpTheRowWaitsForTheLaterReset() {
        XCTAssertEqual(usage(weekly: window(100, in: 3000), fiveHour: window(100, in: 72)).windowLabel, "weekly")
        XCTAssertEqual(usage(weekly: window(100, in: 30), fiveHour: window(100, in: 72)).windowLabel, "5-hour")
        XCTAssertEqual(usage(weekly: window(100, in: 72), fiveHour: window(100, in: 72)).windowLabel, "weekly")
        XCTAssertEqual(usage(weekly: window(100, in: 72), fiveHour: window(100, in: nil)).windowLabel, "5-hour")
    }

    func testAFiveHourLimitThatLastsUntilItsResetLeavesTheWeeklyRow() {
        let row = usage(weekly: window(30, in: 600), fiveHour: window(95, in: 5))
        XCTAssertEqual(row.windowLabel, "weekly")
        XCTAssertFalse(row.reached)
    }

    func testAUsedUpLimitNeverReadsAsOld() {
        XCTAssertFalse(usage(weekly: window(30, in: 600), fiveHour: window(100, in: 72), age: 60).stale)
        XCTAssertTrue(usage(weekly: window(30, in: 600), fiveHour: window(99, in: 72), age: 60).stale)
    }

    func testAPlanWithoutAFiveHourWindowKeepsItsWeek() {
        let row = usage(weekly: window(30, in: 600), fiveHour: window(100, in: 72), noFiveHour: true)
        XCTAssertEqual(row.windowLabel, "weekly")
        XCTAssertFalse(row.reached)
    }
}

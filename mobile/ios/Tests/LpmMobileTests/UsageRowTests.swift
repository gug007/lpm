import XCTest
@testable import LpmMobile

/// What a usage row warns about, as the desktop's `sidebarUsage.test.ts` has it.
final class UsageRowTests: XCTestCase {
    private let now = 1_792_065_600_000.0

    private func window(_ used: Double, in hours: Double) -> [String: Any] {
        ["usedPercent": used, "resetsAt": Int(now / 1000 + hours * 3_600)]
    }

    private func rows(fiveHour: [String: Any], weekly: [String: Any], signedIn: Bool = true,
                      label: String = "Opus 4.6") -> [UsageRow] {
        let limits = LimitsSnapshot(["claudeEnabled": true, "limits": ["claude:work": [
            "provider": "claude", "accountId": "work", "label": label, "updatedAt": Int(now),
            "fiveHour": fiveHour, "weekly": weekly,
        ]]])
        let work = ClaudeAccountInfo(["id": "work", "label": "Work", "signedIn": signedIn, "planLabel": "Max 20x"])
        return usageRows(limits, today: nil, accounts: [work], now: now, macNow: now)
    }

    func testAWindowAboutToRunOutTakesTheRow() {
        let row = rows(fiveHour: window(80, in: 2.5), weekly: window(30, in: 80))[0]
        XCTAssertTrue(row.runsOut)
        XCTAssertEqual(row.windowShort, "5h")
        XCTAssertEqual(row.detail, "~38m")
        XCTAssertEqual(row.percentText, "80%")
    }

    func testAFastStartIsNoWarningYet() {
        let row = rows(fiveHour: window(60, in: 4), weekly: window(30, in: 80))[0]
        XCTAssertFalse(row.runsOut)
        XCTAssertEqual(row.windowShort, "")
    }

    func testALimitThatIsUsedUpComesBeforeAWarning() {
        let row = rows(fiveHour: window(80, in: 2.5), weekly: window(100, in: 80))[0]
        XCTAssertFalse(row.runsOut)
        XCTAssertTrue(row.reached)
        XCTAssertEqual(row.windowShort, "")
    }

    func testTheWidgetKeepsToTheWeeklyWindow() {
        let five = LimitWindow(window(80, in: 2.5)), week = LimitWindow(window(30, in: 80))
        XCTAssertEqual(UsageReading(weekly: week, fiveHour: five, now: now).main.label, "weekly")
        XCTAssertEqual(UsageReading(weekly: week, fiveHour: five, warns: true, now: now).main.label, "5-hour")
    }

    func testASignedOutAccountIsNotNearItsLimit() {
        let row = rows(fiveHour: window(10, in: 2), weekly: window(97, in: 80), signedIn: false)[0]
        XCTAssertTrue(row.signedOut)
        XCTAssertFalse(row.nearLimit)
    }

    func testARowAndItsCardHaveTheAccountsPlan() {
        XCTAssertEqual(rows(fiveHour: window(10, in: 2), weekly: window(20, in: 80))[0].plan, "Max 20x")
    }
}

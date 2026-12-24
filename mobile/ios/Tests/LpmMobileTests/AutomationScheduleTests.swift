import XCTest
@testable import LpmMobile

/// How an automation's schedule reads.
final class AutomationScheduleTests: XCTestCase {
    private func text(_ schedule: [String: Any]) -> String {
        automationScheduleText(AutomationJob(["id": "sync", "enabled": true, "schedule": schedule]))
    }

    func testANextRunWhoseTimeHasComeRunsInAMoment() {
        let now = Date(timeIntervalSince1970: 1_798_000_000)
        XCTAssertEqual(automationNextRunText(1_797_999_909, now: now), "in a moment")
        XCTAssertEqual(automationNextRunText(1_798_000_000, now: now), "in a moment")
        XCTAssertNotEqual(automationNextRunText(1_798_000_020, now: now), "in a moment")
    }

    func testAGapReadsAsLongAsItIs() {
        XCTAssertEqual(text(["mode": "interval", "everySecs": 1800]), "Every 30 minutes")
        XCTAssertEqual(text(["mode": "interval", "everySecs": 3600]), "Every hour")
        XCTAssertEqual(text(["mode": "interval", "everySecs": 5400]), "Every 90 minutes")
        XCTAssertEqual(text(["mode": "interval", "everySecs": 172_800]), "Every 2 days")
        XCTAssertEqual(text(["mode": "interval", "everySecs": 5400, "everyMaxSecs": 10_800]),
                       "Every 90 minutes to 3 hours")
    }
}

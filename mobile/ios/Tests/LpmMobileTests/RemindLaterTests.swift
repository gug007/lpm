import XCTest
@testable import LpmMobile

final class RemindLaterTests: XCTestCase {
    private var calendar: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Europe/Madrid")!
        return calendar
    }

    private func at(_ hour: Int, _ minute: Int = 0) -> Date {
        calendar.date(from: DateComponents(year: 2026, month: 12, day: 7, hour: hour, minute: minute))!
    }

    func testAnHourIsAnHour() {
        XCTAssertEqual(RemindLater.hour.date(from: at(9, 41), calendar: calendar), at(10, 41))
    }

    func testTonightIsEightInTheEveningWhileThatIsAnHourAway() {
        XCTAssertEqual(RemindLater.tonight.date(from: at(9, 41), calendar: calendar), at(20))
        XCTAssertEqual(RemindLater.tonight.date(from: at(19), calendar: calendar), at(20))
    }

    func testTonightIsThreeHoursOnOnceEightIsTooClose() {
        XCTAssertEqual(RemindLater.tonight.date(from: at(19, 30), calendar: calendar), at(22, 30))
        XCTAssertEqual(RemindLater.tonight.date(from: at(21), calendar: calendar), at(21).addingTimeInterval(3 * 3600))
    }

    func testButtonsAreKnownByTheirIdentifiers() {
        for choice in RemindLater.allCases {
            XCTAssertEqual(RemindLater(identifier: choice.identifier), choice)
        }
        XCTAssertNil(RemindLater(identifier: "lpm.answer.allow"))
    }

    func testOneReminderPerWait() {
        let id = RemindLater.identifier(serverId: "mac", project: "storefront", statusKey: "claude_code_t1")
        XCTAssertTrue(RemindLater.isReminder(id))
        XCTAssertEqual(id, RemindLater.identifier(serverId: "mac", project: "storefront", statusKey: "claude_code_t1"))
        XCTAssertFalse(RemindLater.isReminder("lpm.inapp.waiting"))
    }
}

final class PendingReminderTests: XCTestCase {
    private func reminder(_ key: String, project: String = "storefront", status: String = "Waiting",
                          ts: Int? = 100, serverId: String? = "mac") -> PendingReminder {
        var info: [AnyHashable: Any] = ["project": project, "statusKey": key, "status": status]
        if let ts { info["ts"] = ts }
        if let serverId { info["serverId"] = serverId }
        return PendingReminder(id: RemindLater.identifier(serverId: serverId, project: project, statusKey: key),
                               userInfo: info)!
    }

    private let live: [String: [String: PendingReminder.Live]] = [
        "storefront": ["waits": .init(value: "Waiting", ts: 100), "works": .init(value: "Running", ts: 200),
                       "again": .init(value: "Waiting", ts: 300)],
    ]

    func testAWaitThatStillStandsKeepsItsReminder() {
        XCTAssertEqual(PendingReminder.stale([reminder("waits")], live: live, activeServerId: "mac"), [])
    }

    func testAWaitThatIsOverLosesItsReminder() {
        let gone = reminder("gone"), works = reminder("works"), again = reminder("again")
        XCTAssertEqual(PendingReminder.stale([gone, works, again], live: live, activeServerId: "mac"),
                       [gone.id, works.id, again.id])
    }

    func testOnlyTheActiveMacsProjectsAreJudged() {
        XCTAssertEqual(PendingReminder.stale([reminder("gone", serverId: "other")], live: live,
                                             activeServerId: "mac"), [])
        XCTAssertEqual(PendingReminder.stale([reminder("gone", project: "blog")], live: live,
                                             activeServerId: "mac"), [])
        let unnamed = reminder("gone", serverId: nil)
        XCTAssertEqual(PendingReminder.stale([unnamed], live: live, activeServerId: "mac"), [unnamed.id])
    }

    func testAReminderWithNoReportTimeGoesByItsStateAlone() {
        XCTAssertEqual(PendingReminder.stale([reminder("again", ts: nil)], live: live, activeServerId: "mac"), [])
    }

    func testOtherNotificationsAreNotReminders() {
        XCTAssertNil(PendingReminder(id: "lpm.inapp.waiting", userInfo: ["project": "p", "statusKey": "k"]))
    }
}

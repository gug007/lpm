import XCTest
@testable import LpmMobile

/// An automation that runs on a computer in another time zone: whose clock its
/// times are, and when that is on this phone. The desktop's hostClock.test.ts.
final class AutomationClockTests: XCTestCase {
    private let dubai = TimeZone(identifier: "Asia/Dubai")!
    private let utc = AutomationZone(name: "UTC", offset: 0)!
    private let newYork = AutomationZone(name: "America/New_York", offset: -240)!
    private let tokyo = AutomationZone(name: "Asia/Tokyo", offset: 540)!
    private let english = Locale(identifier: "en_US")
    private let daily: [String: Any] = ["mode": "calendar", "atMinutes": 540, "days": [String]()]

    private func date(_ iso: String) -> Date { ISO8601DateFormatter().date(from: iso)! }
    private func unix(_ iso: String) -> Int { Int(date(iso).timeIntervalSince1970) }
    private func iso(_ seconds: Int?) -> String? {
        seconds.map { ISO8601DateFormatter().string(from: Date(timeIntervalSince1970: TimeInterval($0))) }
    }

    private func job(_ schedule: [String: Any], on machine: String = "srv", _ more: [String: Any] = [:]) -> AutomationJob {
        var fields: [String: Any] = ["id": "sync", "valid": true, "enabled": true, "schedule": schedule,
                                     "machines": [["id": machine, "name": "build-server"]]]
        fields.merge(more) { $1 }
        return AutomationJob(fields)
    }

    private func known(_ server: AutomationZone?, mac: AutomationZone? = AutomationZone(name: "Asia/Dubai", offset: 240)) -> [AutomationMachine] {
        [AutomationMachine(id: "mac", name: "Studio", here: true, timeZone: mac),
         AutomationMachine(id: "srv", name: "build-server", here: false, timeZone: server)]
    }

    private func note(_ schedule: [String: Any], _ zone: AutomationZone?, now: String = "2026-12-25T06:00:00Z",
                      here: TimeZone? = nil) -> String? {
        AutomationHostClock(job(schedule), known: known(zone), here: here ?? dubai)?
            .note(AutomationTimes(job(schedule)), now: date(now), locale: english)
    }

    private func slots(_ schedule: [String: Any], _ zone: AutomationZone, after now: String, _ count: Int = 1) -> [String?] {
        var found: [Int] = []
        _ = AutomationTimes(job(schedule)).firstSlot(after: unix(now), in: zone.zone) { slot in
            found.append(slot.at)
            return found.count == count
        }
        return found.map(iso)
    }

    func testTheNoteSaysWhoseTimesTheyAreAndWhatOneIsHere() {
        XCTAssertEqual(note(daily, utc), "Times are build-server's (UTC). 09:00 there is 13:00 here.")
        XCTAssertEqual(note(["mode": "calendar", "atMinutes": 60], newYork),
                       "Times are build-server's (New York). 01:00 there is 10:00 here.")
        XCTAssertEqual(note(["mode": "calendar", "atMinutes": 1320], utc),
                       "Times are build-server's (UTC). 22:00 there is 02:00 here, the next day.")
        XCTAssertEqual(note(["mode": "cron", "cron": "0 9 * * *"], utc),
                       "Times are build-server's (UTC). 09:00 there is 13:00 here.")
    }

    func testNothingIsSaidWhileTheClocksAgreeOrFromAnOlderMac() {
        XCTAssertNil(note(daily, AutomationZone(name: "Asia/Dubai", offset: 240)))
        XCTAssertNil(note(daily, AutomationZone(name: "Europe/Samara", offset: 240)))
        XCTAssertNil(note(daily, AutomationZone(name: "", offset: 240)))
        XCTAssertNil(note(daily, nil))
        XCTAssertNil(note(["mode": "manual"], utc))
        XCTAssertNil(note(["mode": "event", "on": "mailReceived"], utc))
        XCTAssertNil(note(["mode": "interval", "everySecs": 14400], utc))
    }

    func testTwoClocksThatAgreeTodaySayFromWhenTheyWont() {
        let phoenix = AutomationZone(name: "America/Phoenix", offset: -420)
        let losAngeles = TimeZone(identifier: "America/Los_Angeles")
        XCTAssertEqual(note(daily, phoenix, now: "2026-10-20T12:00:00Z", here: losAngeles),
                       "Times are build-server's (Phoenix). From Sun, Nov 1, 09:00 there is 08:00 here.")
        XCTAssertEqual(note(daily, phoenix, now: "2026-12-20T12:00:00Z", here: losAngeles),
                       "Times are build-server's (Phoenix). 09:00 there is 08:00 here.")
    }

    func testTheClockIsThePairedMacsUnlessAnotherComputerComesFirst() {
        let machines = known(tokyo, mac: utc)
        let here = AutomationHostClock(machines: [], known: machines, here: dubai)
        XCTAssertEqual(here?.note(AutomationTimes(job(daily)), now: date("2026-12-25T06:00:00Z")),
                       "Times are this Mac's (UTC). 09:00 there is 13:00 here.")
        XCTAssertEqual(AutomationHostClock(machines: ["srv", "mac"], known: machines)?.computer, "build-server")
        XCTAssertEqual(AutomationHostClock(machines: ["mac", "srv"], known: machines)?.computer, "this Mac")
        XCTAssertEqual(AutomationHostClock(machines: ["any"], known: machines)?.computer, "this Mac")
        XCTAssertNil(AutomationHostClock(machines: ["gone"], known: machines))
    }

    func testRunsFollowTheirOwnDaylightSavingBothWays() {
        XCTAssertEqual(slots(daily, newYork, after: "2026-10-31T10:00:00Z", 3),
                       ["2026-10-31T13:00:00Z", "2026-11-01T14:00:00Z", "2026-11-02T14:00:00Z"])
        XCTAssertEqual(slots(daily, newYork, after: "2027-03-13T10:00:00Z", 3),
                       ["2027-03-13T14:00:00Z", "2027-03-14T13:00:00Z", "2027-03-15T13:00:00Z"])
        XCTAssertEqual(note(daily, newYork, now: "2026-10-31T10:00:00Z"),
                       "Times are build-server's (New York). 09:00 there is 17:00 here.")
        XCTAssertEqual(note(daily, newYork, now: "2026-11-01T10:00:00Z"),
                       "Times are build-server's (New York). 09:00 there is 18:00 here.")
    }

    func testASkippedAndARepeatedTimeAreReadAsTheSchedulerDoes() {
        XCTAssertEqual(slots(["mode": "calendar", "atMinutes": 150], newYork, after: "2027-03-14T05:00:00Z"),
                       ["2027-03-14T07:30:00Z"])
        XCTAssertEqual(slots(["mode": "calendar", "atMinutes": 90], newYork, after: "2026-11-01T04:30:00Z"),
                       ["2026-11-01T05:30:00Z"])
        XCTAssertEqual(slots(["mode": "calendar", "atMinutes": 120], newYork, after: "2026-11-01T04:30:00Z"),
                       ["2026-11-01T07:00:00Z"])
    }

    func testDaysAreCountedOnItsCalendar() {
        // Dec 26 in Tokyo, still Dec 25 here.
        let now = "2026-12-25T15:30:00Z"
        XCTAssertEqual(slots(["mode": "cron", "cron": "0 9 26 12 *"], tokyo, after: now), ["2026-12-26T00:00:00Z"])
        XCTAssertEqual(slots(["mode": "calendar", "atMinutes": 540, "days": ["sat"]], tokyo, after: now),
                       ["2026-12-26T00:00:00Z"])
        XCTAssertEqual(slots(["mode": "calendar", "atMinutes": 540, "onDates": ["2026-12-26"]], tokyo, after: now),
                       ["2026-12-26T00:00:00Z"])
    }

    func testTheOtherWaysToNameADay() {
        let now = "2026-12-25T10:00:00Z"
        func first(_ rule: [String: Any]) -> String? {
            slots(daily.merging(rule) { $1 }, utc, after: now).first ?? nil
        }
        XCTAssertEqual(first(["monthDays": [15]]), "2027-01-15T09:00:00Z")
        XCTAssertEqual(first(["lastDay": true]), "2026-12-31T09:00:00Z")
        XCTAssertEqual(first(["nth": "first", "nthOf": "mon"]), "2027-01-04T09:00:00Z")
        XCTAssertEqual(first(["nth": "last", "nthOf": "weekday"]), "2026-12-31T09:00:00Z")
        XCTAssertEqual(first(["nth": "third", "nthOf": "day"]), "2027-01-03T09:00:00Z")
        XCTAssertEqual(slots(daily.merging(["monthDays": [31], "shortMonths": "last"]) { $1 }, utc, after: now, 3),
                       ["2026-12-31T09:00:00Z", "2027-01-31T09:00:00Z", "2027-02-28T09:00:00Z"])
        XCTAssertEqual(slots(daily.merging(["alsoAtMinutes": [1050]]) { $1 }, utc, after: "2026-12-25T06:00:00Z", 3),
                       ["2026-12-25T09:00:00Z", "2026-12-25T17:30:00Z", "2026-12-26T09:00:00Z"])
        XCTAssertEqual(slots(["mode": "interval", "everySecs": 14400, "fromMinutes": 540, "untilMinutes": 1020],
                             utc, after: "2026-12-25T06:00:00Z", 4),
                       ["2026-12-25T09:00:00Z", "2026-12-25T13:00:00Z", "2026-12-25T17:00:00Z", "2026-12-26T09:00:00Z"])
    }

    func testCronLines() {
        let now = "2026-12-25T10:00:00Z"
        func first(_ line: String) -> String? { slots(["mode": "cron", "cron": line], utc, after: now).first ?? nil }
        XCTAssertEqual(first("30 9,17 * * mon-fri"), "2026-12-25T17:30:00Z")
        XCTAssertEqual(first("*/15 11-12 * * *"), "2026-12-25T11:00:00Z")
        XCTAssertEqual(first("0 9 13 * fri"), "2027-01-01T09:00:00Z")
        XCTAssertEqual(first("0 9 1 feb 7"), "2027-02-01T09:00:00Z")
        XCTAssertEqual(first("@weekly"), "2026-12-27T00:00:00Z")
        XCTAssertNil(AutomationCron("0 9 * *"))
        XCTAssertNil(AutomationCron("0 25 * * *"))
        XCTAssertNil(AutomationCron("0 9 * * 5-1"))
    }

    // MARK: next run

    /// What the Mac, in Dubai, sends: its own 09:00, which is 05:00 UTC.
    private func next(_ schedule: [String: Any], _ zone: AutomationZone?, mac: AutomationZone? = nil, now: String,
                      nextFireAt: String, on machine: String = "srv", here: TimeZone? = nil,
                      _ more: [String: Any] = [:]) -> AutomationNextRun? {
        let fields = more.merging(["nextFireAt": unix(nextFireAt)]) { $1 }
        var run = AutomationNextRun(job(schedule, on: machine, fields),
                                    known: known(zone, mac: mac ?? AutomationZone(name: "Asia/Dubai", offset: 240)),
                                    here: here ?? dubai, now: date(now))
        run?.locale = english
        return run
    }

    func testAnotherComputersNextRunIsWorkedOutByItsClockNotTheMacs() {
        // 09:00 has gone by on the Mac, not on the server.
        let now = "2026-12-25T06:00:00Z"
        let run = next(daily, utc, now: now, nextFireAt: "2026-12-26T05:00:00Z")
        XCTAssertEqual(iso(run?.slot.at), "2026-12-25T09:00:00Z")
        XCTAssertEqual(run?.inList(now: date(now)).hasPrefix("13:00 here, "), true)
        // The phone keeps the server's time, so there's one clock to show; the moment is still the server's.
        let there = next(daily, utc, now: now, nextFireAt: "2026-12-26T05:00:00Z", here: TimeZone(identifier: "UTC"))
        XCTAssertEqual(iso(there?.slot.at), "2026-12-25T09:00:00Z")
        XCTAssertNil(there?.zone)
    }

    func testTheMacsOwnNextRunIsAsItSays() {
        let now = "2026-12-25T06:00:00Z"
        let run = next(daily, tokyo, mac: utc, now: now, nextFireAt: "2026-12-25T09:02:00Z", on: "mac")
        XCTAssertEqual(iso(run?.slot.at), "2026-12-25T09:02:00Z")
        XCTAssertEqual(run?.inList(now: date(now)).hasPrefix("13:02 here, "), true)
        let older = next(daily, nil, now: now, nextFireAt: "2026-12-26T05:00:00Z")
        XCTAssertEqual(iso(older?.slot.at), "2026-12-26T05:00:00Z")
        XCTAssertEqual(older?.inList(now: date(now)), automationNextRunText(unix("2026-12-26T05:00:00Z"), now: date(now)))
    }

    func testBothTimesAreSaidWithTheDayHereWhenItIsAnother() {
        let now = "2026-12-25T06:00:00Z"
        func said(_ minutes: Int) -> String? {
            next(["mode": "calendar", "atMinutes": minutes], utc, now: now, nextFireAt: "2026-12-26T05:00:00Z")?
                .onClock(now: date(now)).replacingOccurrences(of: "\u{202F}", with: " ")
        }
        XCTAssertEqual(said(540), "Fri at 9:00 AM (1:00 PM here)")
        XCTAssertEqual(said(1320), "Fri at 10:00 PM (Sat 2:00 AM here)")
    }

    func testATimeDrawnElsewhereIsSaidAsItsWindow() {
        let window: [String: Any] = ["mode": "calendar", "atMinutes": 540, "untilMinutes": 1020]
        let run = next(window, utc, now: "2026-12-25T06:00:00Z", nextFireAt: "2026-12-25T08:00:00Z")
        XCTAssertEqual(run?.onClock(now: date("2026-12-25T06:00:00Z")).replacingOccurrences(of: "\u{202F}", with: " "),
                       "Fri between 9:00 AM and 5:00 PM (1:00 PM–9:00 PM here)")
        XCTAssertEqual(run?.inList(now: date("2026-12-25T06:00:00Z")).hasPrefix("13:00–21:00 here, "), true)
    }

    func testARunOnlyTheOtherComputerCanTellIsntGuessed() {
        let now = "2026-12-25T11:00:00Z", next = "2026-12-26T08:00:00Z"
        let drawnDays = daily.merging(["pickDays": 2]) { $1 }
        let open = daily.merging(["untilMinutes": 1020]) { $1 }
        let gap: [String: Any] = ["mode": "interval", "everySecs": 14400, "fromMinutes": 540, "untilMinutes": 1020]
        for schedule in [drawnDays, open, gap] {
            XCTAssertNil(self.next(schedule, utc, now: now, nextFireAt: next))
            XCTAssertNotNil(self.next(schedule, utc, now: now, nextFireAt: next, on: "mac"))
        }
    }

    func testTheEditorsTimesAreTheForms() {
        var draft = JobEditorDraft()
        draft.machines = ["srv"]
        draft.time = "18:30"
        func said(_ job: AutomationJob? = nil) -> String? {
            AutomationHostClock(machines: draft.machines, known: known(utc), here: dubai)?
                .note(AutomationTimes(draft, job: job), now: date("2026-12-25T06:00:00Z"))
        }
        XCTAssertEqual(said(), "Times are build-server's (UTC). 18:30 there is 22:30 here.")
        draft.randomWindow = true
        draft.untilTime = "19:00"
        XCTAssertEqual(AutomationTimes(draft, job: nil).firstSlot(after: unix("2026-12-25T06:00:00Z"), in: utc.zone),
                       AutomationSlot(at: unix("2026-12-25T18:30:00Z"), untilAt: unix("2026-12-25T19:00:00Z")))
        draft.keptSchedule = ["cron": "0 9 * * *"]
        XCTAssertEqual(said(job(["mode": "cron", "cron": "0 9 * * *"])),
                       "Times are build-server's (UTC). 09:00 there is 13:00 here.")
        XCTAssertNil(said())
        draft.keptSchedule = nil
        draft.scheduleMode = "interval"
        XCTAssertNil(said())
        draft.scheduleMode = "manual"
        XCTAssertNil(said())
        draft.scheduleMode = "time"
        draft.machines = ["mac"]
        XCTAssertNil(said())
    }

    func testAZoneIsNamedByItsPlaceOrItsOffset() {
        XCTAssertEqual(AutomationZone(name: "Etc/UTC", offset: 0)?.label, "UTC")
        XCTAssertEqual(AutomationZone(name: "America/Argentina/Buenos_Aires", offset: -180)?.label, "Buenos Aires")
        XCTAssertEqual(AutomationZone(name: "", offset: 330)?.label, "UTC+5:30")
        XCTAssertEqual(AutomationZone(["offset": -240])?.label, "UTC-4")
        XCTAssertNil(AutomationZone(["name": "UTC"]))
        XCTAssertEqual(AutomationZone(name: "Mars/Olympus", offset: 120)?.zone.secondsFromGMT(), 7200)
    }
}

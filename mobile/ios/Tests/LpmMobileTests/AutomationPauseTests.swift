import XCTest
@testable import LpmMobile

/// Every automation paused at once: how long for, and what the rows say meanwhile.
final class AutomationPauseTests: XCTestCase {
    private var calendar: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = .current
        return calendar
    }()

    private func date(_ day: Int, _ hour: Int, _ minute: Int = 0) -> Date {
        calendar.date(from: DateComponents(year: 2026, month: 12, day: day, hour: hour, minute: minute))!
    }

    private func job(_ fields: [String: Any] = [:]) -> AutomationJob {
        let base: [String: Any] = [
            "id": "triage", "project": "web", "valid": true, "enabled": true,
            "schedule": ["mode": "calendar", "atMinutes": 540], "nextFireAt": 4_102_444_800,
        ]
        return AutomationJob(base.merging(fields) { $1 })
    }

    func testTheMorningIsTheNextNineAnHourAwayOrMore() {
        func choices(_ now: Date) -> [AutomationPauseChoice] { AutomationPauseChoice.all(now: now, calendar: calendar) }
        let evening = choices(date(14, 21))
        XCTAssertEqual(evening.map(\.label), ["For an hour", "Until tomorrow morning", "Until I resume them"])
        XCTAssertEqual(evening[0].until, Int(date(14, 22).timeIntervalSince1970))
        XCTAssertEqual(evening[1].until, Int(date(15, 9).timeIntervalSince1970))
        XCTAssertNil(evening[2].until)
        let night = choices(date(15, 2))
        XCTAssertEqual(night[1].label, "Until this morning")
        XCTAssertEqual(night[1].until, Int(date(15, 9).timeIntervalSince1970))
        XCTAssertEqual(choices(date(15, 8, 30))[1].until, Int(date(16, 9).timeIntervalSince1970))
    }

    func testAPauseSaysUntilWhen() {
        let now = date(14, 10)
        let clock = { (at: Date) in at.formatted(date: .omitted, time: .shortened) }
        func text(_ until: Date) -> String {
            AutomationsPause(until: Int(until.timeIntervalSince1970)).untilText(now: now, calendar: calendar)
        }
        XCTAssertEqual(text(date(14, 11, 12)), "until \(clock(date(14, 11, 12)))")
        XCTAssertEqual(text(date(15, 9)), "until tomorrow at \(clock(date(15, 9)))")
        XCTAssertEqual(AutomationsPause().untilText(now: now, calendar: calendar), "")
    }

    func testARowUnderAPauseSaysPausedInPlaceOfItsNextRun() {
        let paused = job(["paused": [String: Any]()])
        XCTAssertTrue(paused.isPaused())
        XCTAssertTrue(automationStatusText(paused).hasSuffix(" · Paused"))
        XCTAssertFalse(job().isPaused())
        XCTAssertFalse(job(["paused": ["until": 1]]).isPaused(), "it ran out")
        XCTAssertFalse(job(["paused": [String: Any](), "enabled": false]).isPaused(), "it's off anyway")
        XCTAssertFalse(job(["paused": [String: Any](), "schedule": ["mode": "manual"]]).isPaused())
        XCTAssertFalse(job(["paused": [String: Any](), "holds": [["project": "web", "copy": "web-2"]]]).isPaused(),
                       "the copy holds it up first")
    }

    func testPauseAndResumeGoToTheMac() {
        XCTAssertTrue(Wire.pauseJobs(until: 1_700).contains("\"until\":1700"))
        XCTAssertFalse(Wire.pauseJobs(until: nil).contains("until"))
        guard case .automationsPause(let error) = Wire.Inbound.parse(#"{"t":"pauseJobs","ok":false,"error":"no"}"#) else {
            return XCTFail("not a pause reply")
        }
        XCTAssertEqual(error, "no")
    }

    func testANewAutomationSaysWhatItDoesFirst() {
        XCTAssertEqual(automationCreatedText(nil, known: []), "Created")
        XCTAssertEqual(automationCreatedText(job(["schedule": ["mode": "manual"], "nextFireAt": NSNull()]), known: []),
                       "Created. Runs only when you start it.")
        XCTAssertEqual(automationCreatedText(job(["paused": [String: Any]()]), known: []),
                       "Created. Automations are paused.")
        XCTAssertTrue(automationCreatedText(job(), known: []).hasPrefix("Created. First run "))
        XCTAssertEqual(automationDayInSentence("Tomorrow at 3:00 AM"), "tomorrow at 3:00 AM")
        XCTAssertEqual(automationDayInSentence("Fri at 3:00 AM"), "Fri at 3:00 AM")
    }
}

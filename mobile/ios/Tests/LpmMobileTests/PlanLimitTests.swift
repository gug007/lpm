import XCTest
@testable import LpmMobile

/// The desktop's conversation/planLimit.test.ts.
final class PlanLimitTests: XCTestCase {
    private func utc(_ text: String) -> Date { ISO8601DateFormatter().date(from: text)! }

    private func local(_ day: Int, _ hour: Int, _ minute: Int = 0) -> Date {
        Calendar(identifier: .gregorian).date(from: DateComponents(year: 2026, month: 12, day: day, hour: hour,
                                                                   minute: minute))!
    }

    private func resets(_ text: String, at said: String = "2026-12-07T23:30:00Z") -> Date? {
        PlanLimit.resets(text, saidAt: utc(said))
    }

    func testNamesTheLimit() {
        XCTAssertEqual(PlanLimit.title("You've hit your session limit · resets 3pm"), "Session limit reached")
        XCTAssertEqual(PlanLimit.title("5-hour limit reached ∙ resets 3am"), "Session limit reached")
        XCTAssertEqual(PlanLimit.title("You've hit your weekly limit · resets 5am (Asia/Yerevan)"), "Weekly limit reached")
        XCTAssertEqual(PlanLimit.title("You've hit your Opus limit · resets 5am"), "Opus limit reached")
        XCTAssertEqual(PlanLimit.title("You’ve hit your usage limit. Try again later."), "Usage limit reached")
    }

    func testReadsTheNextSuchTimeAfterItWasSaidOnTheClockItNames() {
        XCTAssertEqual(resets("resets 4am (Europe/Paris)"), utc("2026-12-08T03:00:00Z"))
        XCTAssertEqual(resets("resets 12:15am (Europe/Paris)"), utc("2026-12-08T23:15:00Z"))
        XCTAssertEqual(resets("resets 5am (Asia/Yerevan)"), utc("2026-12-08T01:00:00Z"))
        XCTAssertEqual(resets("resets 4pm (America/New_York)", at: "2026-07-01T12:00:00Z"), utc("2026-07-01T20:00:00Z"))
    }

    func testReadsADateNextYearsTooAndCodexs() {
        XCTAssertEqual(resets("resets Dec 12 at 4am (Europe/Paris)"), utc("2026-12-12T03:00:00Z"))
        XCTAssertEqual(resets("resets Jan 2, 5:30pm (Europe/Paris)"), utc("2027-01-02T16:30:00Z"))
        XCTAssertEqual(resets("or try again at Dec 9th, 2026 6:52 PM."), local(9, 18, 52))
    }

    func testReadsSecondsSince1970AndNothingWhereNoTimeIsGiven() {
        XCTAssertEqual(resets("Claude AI usage limit reached|1812345678"), Date(timeIntervalSince1970: 1_812_345_678))
        XCTAssertNil(resets("Opus limit reached ∙ resets Oct 9"))
        XCTAssertNil(resets("Claude AI usage limit reached"))
    }

    func testTakesAClockItDoesntKnowForThisPhones() {
        XCTAssertNotNil(resets("resets 4am"))
        XCTAssertEqual(resets("resets 4am (Nowhere/Land)"), resets("resets 4am"))
    }

    func testSaysWhenAndInHowLongAndThatItsOverOnceItIs() {
        func clock(_ date: Date) -> String { date.formatted(date: .omitted, time: .shortened) }
        let now = local(7, 13, 18), at = local(7, 15), tomorrow = local(8, 4)
        XCTAssertEqual(PlanLimit.resetWords(at, now: now), "Resets at \(clock(at)), in 1h 42m.")
        XCTAssertEqual(PlanLimit.resetWords(tomorrow, now: now), "Resets tomorrow \(clock(tomorrow)), in 14h 42m.")
        XCTAssertEqual(PlanLimit.resetWords(at, now: at.addingTimeInterval(60)), "The limit reset at \(clock(at)).")
    }
}

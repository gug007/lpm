import XCTest
@testable import LpmMobile

/// An automation held up by the copy its last run left, and what a command printed.
final class AutomationHoldsTests: XCTestCase {
    private let hold: [String: Any] = ["project": "web", "copy": "web-2", "copyName": "web-2", "since": 1]

    private func job(_ fields: [String: Any] = [:]) -> AutomationJob {
        AutomationJob(["id": "bump", "project": "web", "valid": true, "enabled": true].merging(fields) { $1 })
    }

    func testOnlyAWorkingAutomationWithNoRunGoingIsHeld() {
        XCTAssertEqual(job(["holds": [hold]]).copyHold(in: "web")?.copy, "web-2")
        XCTAssertNil(job(["holds": [hold]]).copyHold(in: "api"))
        XCTAssertNil(job(["holds": [hold], "enabled": false]).copyHold(in: "web"))
        XCTAssertNil(job(["holds": [hold], "valid": false]).copyHold(in: "web"))
        XCTAssertNil(job(["holds": [hold], "running": true, "liveRuns": [["project": "web"]]]).copyHold(in: "web"))
    }

    func testRunNowLeavesOutTheProjectsThatAreHeld() {
        XCTAssertFalse(job(["holds": [hold]]).canRunNow)
        XCTAssertTrue(job(["holds": [[String: Any]]()]).canRunNow)
        let shared = job(["project": "", "targets": ["web", "api", "docs"], "holds": [hold]])
        XCTAssertTrue(shared.canRunNow)
        XCTAssertEqual(shared.openTargets, ["api", "docs"])
        XCTAssertEqual(automationRunBarTitle(shared) { $0 }, "Run in 2 projects")
    }

    func testAnOlderMacHoldsNothingAndKeepsItsLastResult() {
        let old = job(["lastResult": "skipped-pending-copy"])
        XCTAssertNil(old.holds)
        XCTAssertNil(old.copyHold(in: "web"))
        XCTAssertTrue(old.canRunNow)
        XCTAssertFalse(old.lastRunWasTurnedAway)
        XCTAssertTrue(job(["lastResult": "skipped-pending-copy", "holds": [[String: Any]]()]).lastRunWasTurnedAway)
    }

    func testSinceWhenItIsHeld() throws {
        let calendar = Calendar.current
        let now = try XCTUnwrap(calendar.date(from: DateComponents(year: 2026, month: 12, day: 25, hour: 14)))
        func held(daysAgo days: Int, _ region: String = "en_GB") -> String {
            let since = Int(calendar.date(byAdding: .day, value: -days, to: now)!.timeIntervalSince1970)
            return automationHoldSince(since, now: now, locale: Locale(identifier: region))
        }
        XCTAssertEqual(automationHoldSince(nil, now: now), "On hold")
        XCTAssertEqual(held(daysAgo: 0), "On hold since 14:00")
        XCTAssertEqual(held(daysAgo: 1), "On hold since yesterday")
        XCTAssertEqual(held(daysAgo: 4), "On hold since Monday")
        XCTAssertEqual(held(daysAgo: 22), "On hold since 3 Dec")
        XCTAssertEqual(held(daysAgo: 22, "en_US"), "On hold since Dec 3")
    }

    func testACommandsOutputReadsAsATerminalLeftIt() {
        XCTAssertEqual(automationCommandLog("\n\n\u{1B}[32m  ok\u{1B}[0m a.test\r\n10%\r50%\r100%\r\n\n"), "  ok a.test\n100%")
        XCTAssertEqual(automationCommandTail((1...30).map(String.init).joined(separator: "\n"), maxLines: 2), "29\n30")
        XCTAssertNil(automationCommandLog(" \n\n"))
        let pieces = automationCommandPieces(String(repeating: "x", count: 1000) + "\ny")
        XCTAssertEqual(pieces, [[400, 400, 200].map { String(repeating: "x", count: $0) }.joined(separator: "\n") + "\ny"])
    }

    func testOnlyWhatACommandPrintedIsShownAsOutput() {
        func shown(_ fields: [String: Any], _ kind: String = "cmd") -> Bool {
            automationIsCommandOutput(
                AutomationHistoryEntry(["at": 1, "result": "completed", "output": "ok"].merging(fields) { $1 }),
                runKind: kind)
        }
        XCTAssertTrue(shown([:]))
        XCTAssertFalse(shown([:], "prompt"))
        XCTAssertFalse(shown(["session": "s"]))
        XCTAssertFalse(shown(["result": "skipped-overlap"]))
        XCTAssertFalse(shown(["result": "error", "output": "Couldn't start"]))
        XCTAssertTrue(shown(["result": "error", "output": "a\nb"]))
    }
}

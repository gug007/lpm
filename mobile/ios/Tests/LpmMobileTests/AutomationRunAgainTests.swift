import XCTest
@testable import LpmMobile

/// What a finished run's page offers, and where the projects list shows one at work.
final class AutomationRunAgainTests: XCTestCase {
    private func job(_ fields: [String: Any] = [:]) -> AutomationJob {
        let base: [String: Any] = [
            "id": "triage", "project": "web", "label": "Triage", "valid": true, "enabled": true,
            "schedule": ["mode": "calendar", "atMinutes": 540],
        ]
        return AutomationJob(base.merging(fields) { $1 })
    }

    private func threads(_ entries: [[String: Any]]) -> [AutomationThread] {
        automationThreads(entries.map(AutomationHistoryEntry.init))
    }

    func testOnlyTheNewestRunThatWentWrongIsOfferedAgain() {
        let failed = threads([["at": 1, "result": "error"], ["at": 2, "result": "timed-out"]])
        XCTAssertTrue(automationOffersRunAgain(failed, failed[1]))
        XCTAssertFalse(automationOffersRunAgain(failed, failed[0]))
        for run: [String: Any] in [["at": 1, "result": "canceled"], ["at": 1, "result": "completed", "verified": false]] {
            let one = threads([run])
            XCTAssertTrue(automationOffersRunAgain(one, one[0]))
        }
        let done = threads([["at": 1, "result": "completed"]])
        XCTAssertFalse(automationOffersRunAgain(done, done[0]))
    }

    func testARunTurnedAwayOrAnAnswersCommandIsntANewerRun() {
        let runs = threads([["at": 1, "result": "error"], ["at": 2, "result": "skipped-pending-copy"],
                            ["at": 3, "result": "completed", "onAnswer": true]])
        XCTAssertTrue(automationOffersRunAgain(runs, runs[0]))
    }

    func testRunAgainSaysWhatHoldsIt() {
        XCTAssertNil(automationRunAgainBlocked(job(), "web"))
        XCTAssertEqual(automationRunAgainBlocked(job(["enabled": false]), "web"), "Turn it on to run it")
        XCTAssertEqual(automationRunAgainBlocked(job(["valid": false]), "web"), "Fix its settings first")
        let asked: [String: Any] = ["id": "q", "askedAt": 1, "status": "open", "project": "web",
                                    "questions": [["id": "1", "text": "Ship it?"]]]
        XCTAssertEqual(automationRunAgainBlocked(job(["asks": [asked]]), "web"), "Answer or skip its question first")
        XCTAssertNil(automationRunAgainBlocked(job(["asks": [asked], "targets": ["web", "api"]]), "api"))
        XCTAssertEqual(automationRunAgainBlocked(job(["running": true]), "web"), "It's already running")
    }

    func testAHistoryEntrySaysWhatStartedItAndWhereItGoesOn() {
        let entry = AutomationHistoryEntry(["at": 1, "startedBy": "CI failed on main", "terminalIn": "web"])
        XCTAssertEqual(entry.startedBy, "CI failed on main")
        XCTAssertEqual(entry.terminalIn, "web")
        XCTAssertEqual(AutomationHistoryEntry(["at": 1]).startedBy, "")
    }

    func testAutomationsAtWorkSitUnderTheirProjectNeedsYouFirst() {
        let asked: [String: Any] = ["id": "q", "askedAt": 50, "status": "open", "project": "web", "at": 40,
                                    "questions": [["id": "1", "text": "Ship it?"]]]
        let lines = automationsAtWork([
            job(["id": "late", "running": true, "liveRuns": [["project": "web", "since": 20]]]),
            job(["id": "early", "running": true, "liveRuns": [["project": "web", "since": 10, "stopping": true]]]),
            job(["id": "asks", "asks": [asked]]),
            job(["id": "idle"]),
        ], listed: ["web"])
        XCTAssertEqual(lines["web"]?.map(\.jobId), ["asks", "early", "late"])
        XCTAssertEqual(lines["web"]?.map(\.since), [50, 10, 20])
        XCTAssertEqual(lines["web"]?.map(\.stateLabel), ["Waiting for your answer", "Stopping…", "Running"])
        XCTAssertEqual(lines.count, 1)
    }

    func testARunInACopyShowsUnderTheCopyOnceItsListed() {
        let copying = job(["running": true, "liveRuns": [["project": "web", "since": 1, "runningIn": "web-2"]]])
        XCTAssertEqual(Array(automationsAtWork([copying], listed: ["web", "web-2"]).keys), ["web-2"])
        XCTAssertEqual(automationsAtWork([copying], listed: ["web", "web-2"])["web-2"]?.first?.project, "web")
        XCTAssertEqual(Array(automationsAtWork([copying], listed: ["web"]).keys), ["web"])
    }

    func testAStandaloneRunHasNoProjectToSitUnder() {
        let alone = job(["project": "", "standalone": true, "running": true, "liveRuns": [["project": "", "since": 1]]])
        XCTAssertTrue(automationsAtWork([alone], listed: ["web"]).isEmpty)
    }

    func testWhatIsNewIsCountedByProject() {
        let shared = job(["targets": ["web", "api"], "unread": 3,
                          "unreadIn": [["project": "api", "count": 3]]])
        XCTAssertEqual(shared.unreadIn, ["api": 3])
        XCTAssertNil(job(["unread": 1]).unreadIn)
    }
}

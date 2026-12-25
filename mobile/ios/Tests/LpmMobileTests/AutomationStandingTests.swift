import XCTest
@testable import LpmMobile

/// What an automation's row says, where the list puts it and which filter keeps it.
final class AutomationStandingTests: XCTestCase {
    private func job(_ fields: [String: Any] = [:]) -> AutomationJob {
        let base: [String: Any] = [
            "id": "triage", "project": "web", "valid": true, "enabled": true,
            "schedule": ["mode": "calendar", "atMinutes": 540], "nextFireAt": 4_102_444_800,
        ]
        return AutomationJob(base.merging(fields) { $1 })
    }

    private func ask(_ fields: [String: Any] = [:]) -> [String: Any] {
        ["id": "q", "askedAt": 1, "status": "open", "questions": [["id": "1", "text": "Ship it?"]]]
            .merging(fields) { $1 }
    }

    private let checksFailed: [String: Any] = [
        "lastResult": "completed", "lastVerified": false, "lastVerifyCommand": "pnpm test",
        "lastNote": "Updated **zod** to 4.2 for #431",
    ]

    func testASetupThatCantRunComesFirstThenAQuestionThenTheLastRun() {
        XCTAssertEqual(automationStanding(job(["valid": false, "ask": ask(), "lastResult": "error"])), .cantRun)
        XCTAssertEqual(automationStanding(job(["ask": ask(), "lastResult": "error"])), .needsYou)
        XCTAssertEqual(automationStanding(job(checksFailed)), .checksFailed)
        XCTAssertEqual(automationStanding(job(["lastResult": "timed-out"])), .failed)
        XCTAssertNil(automationStanding(job(["lastResult": "completed", "lastVerified": true])))
        XCTAssertNil(automationStanding(job(["lastResult": "error", "running": true])))
        XCTAssertNil(automationStanding(job(["lastResult": "error", "enabled": false])))
    }

    func testAnOlderMacsFinishedRunIsAGoodOne() {
        let old = job(["lastResult": "completed", "lastNote": "ok"])
        XCTAssertNil(automationStanding(old))
        XCTAssertNil(AutomationRowChip(old))
        XCTAssertEqual(automationLastRunLabel(old), "Done")
    }

    func testChecksFailedNamesTheCheckAndOffersRetry() {
        let failed = job(checksFailed)
        let chip = AutomationRowChip(failed)
        XCTAssertEqual(chip?.label, "Checks failed")
        XCTAssertEqual(chip?.text, "pnpm test failed after the run · Updated zod to 4.2 for #431")
        XCTAssertEqual(AutomationRowAction(failed), .retry)
        XCTAssertEqual(automationLastRunLabel(failed), "Checks failed")
        let unnamed = job(["lastResult": "completed", "lastVerified": false])
        XCTAssertEqual(AutomationRowChip(unnamed)?.text, "The check failed after the run")
        XCTAssertNil(AutomationRowChip(job(checksFailed.merging(["enabled": false]) { $1 })))
    }

    func testALongCheckKeepsBothItsEnds() {
        let cut = automationMiddleCut("pnpm --filter storefront exec vitest run --coverage checkout", max: 48)
        XCTAssertEqual(cut, "pnpm --filter storefr…st run --coverage checkout")
        XCTAssertEqual(cut.count, 48)
        XCTAssertEqual(automationMiddleCut("pnpm test", max: 48), "pnpm test")
    }

    func testOneThatCantRunOffersFix() {
        let broken = job(["valid": false, "enabled": false, "error": "No action \"audit\"."])
        XCTAssertEqual(AutomationRowChip(broken)?.label, "Can't run")
        XCTAssertEqual(AutomationRowAction(broken), .fix)
        XCTAssertEqual(AutomationRowAction(job(["ask": ask()])), .answer)
    }

    func testQuestionsThenBrokenSetupsLeadAndFailedCountsBoth() {
        let list = AutomationListSnapshot([
            job(["id": "unread", "lastRunAt": 900, "unread": 2]),
            job(["id": "failed", "lastRunAt": 800, "lastResult": "error"]),
            job(["id": "checks", "lastRunAt": 700].merging(checksFailed) { $1 }),
            job(["id": "broken", "valid": false]),
            job(["id": "waiting", "lastRunAt": 100, "ask": ask()]),
        ], picked: .all)
        XCTAssertEqual(list.sorted.map(\.id), ["waiting", "broken", "unread", "failed", "checks"])
        XCTAssertEqual(list.listedPressing.map(\.id), ["waiting", "broken"])
        XCTAssertEqual(list.listedUnread.map(\.id), ["unread"])
        XCTAssertEqual(list.listedRead.map(\.id), ["failed", "checks"])
        XCTAssertEqual(list.waitingCount, 1)
        XCTAssertEqual(list.failedCount, 3)
    }

    func testAQuestionHoldsTheRunsOfTheProjectItWasAskedIn() {
        XCTAssertTrue(automationOnHold(job(["ask": ask()])))
        XCTAssertFalse(automationOnHold(job(["asks": [ask(["key": "chat-1"])]])))
        XCTAssertFalse(automationOnHold(job(["ask": ask(), "enabled": false])))
        XCTAssertFalse(automationOnHold(job(["ask": ask(), "schedule": ["mode": "manual"]])))
        let shared: [String: Any] = ["targets": ["web", "api"], "asks": [ask(["project": "web"])]]
        XCTAssertFalse(automationOnHold(job(shared)))
        XCTAssertTrue(automationOnHold(job(shared), project: "web"))
        XCTAssertFalse(automationOnHold(job(shared), project: "api"))
        XCTAssertTrue(automationOnHold(job(shared.merging(["archivedTargets": ["api"]]) { $1 })))
    }

    private func copy(_ project: String) -> [String: Any] {
        ["project": project, "copy": "\(project)-2", "copyName": "\(project)-2"]
    }

    func testTheLastRunsCopyHoldsItsProjectToo() {
        let shared: [String: Any] = ["targets": ["web", "api"], "holds": [copy("web")]]
        XCTAssertNil(automationRowHold(job(shared)))
        XCTAssertNil(automationRowHold(job(shared), project: "api"))
        XCTAssertEqual(automationRowHold(job(shared), project: "web"),
                       "On hold until you remove web-2, the last run's copy")
        let both = job(["targets": ["web", "api"], "holds": [copy("web"), copy("api")]])
        XCTAssertTrue(automationOnHold(both))
        XCTAssertEqual(automationHoldLabel(both), "On hold")
        XCTAssertEqual(automationRowHold(both), "On hold until you remove the 2 copies its last runs left")
        let mixed = job(["targets": ["web", "api"], "holds": [copy("web")], "asks": [ask(["project": "api"])]])
        XCTAssertTrue(automationOnHold(mixed))
        XCTAssertEqual(automationRowHold(mixed), "On hold until you answer")
        XCTAssertEqual(automationHoldLabel(mixed, project: "web"), "On hold")
    }

    func testAHoldGivesWayToARunAndGoesWithItsCopy() {
        XCTAssertNil(automationRowHold(job(["holds": [copy("web")], "running": true])))
        XCTAssertNil(automationRowHold(job(["holds": [copy("web")], "enabled": false])))
        XCTAssertNil(automationRowHold(job(["holds": [], "lastResult": "skipped-pending-copy"])))
        let manual = job(["holds": [copy("web")], "schedule": ["mode": "manual"]])
        XCTAssertFalse(automationOnHold(manual))
        XCTAssertEqual(automationRowHold(manual), "On hold until you remove web-2, the last run's copy")
    }
}

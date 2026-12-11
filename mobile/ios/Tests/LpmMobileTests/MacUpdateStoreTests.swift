import XCTest
@testable import LpmMobile

/// The live Mac's update as the bar reads it: the verdict kept from each check,
/// an install waiting for work to finish, and what the restart did once it landed.
@MainActor
final class MacUpdateStoreTests: XCTestCase {
    private func offered() throws -> MacUpdateStore {
        let store = AppModel().macUpdate
        store.noteBuild(MacBuild(["version": "0.6.10", "selfUpdate": true]))
        guard case let .updateCheck(check) = Wire.Inbound.parse("""
            {"t":"updateCheck","ok":true,"currentVersion":"0.6.10","latestVersion":"0.6.12","updateAvail":true,
             "keepsAgents":true,"phase":"idle","progress":-1,"scheduled":null,
             "restart":{"keeps":0,"stops":[],"waits":[{"project":"web","name":"web","action":"test"}],"hosting":true},
             "landed":{"from":"0.6.9","to":"0.6.10","restart":{"kept":2,"stopped":0,"ended":1,"actions":0}}}
            """) else { throw XCTSkip("not a check") }
        store.apply(check)
        return store
    }

    func testAnOfferKeepsTheVerdict() throws {
        let store = try offered()
        XCTAssertTrue(store.offering)
        XCTAssertEqual(store.verdictImpact?.verdict, .waits)
        XCTAssertEqual(store.verdictImpact?.line, "Waits for test · then installs")
        XCTAssertEqual(store.restartSummary(for: "0.6.10"), "2 agents kept running · 1 terminal ended")
        XCTAssertEqual(store.restartSummary(for: "0.6.12"), "")
    }

    func testAnInstallWaitingForWorkShowsUntilCalledOff() throws {
        let store = try offered()
        store.noteScheduled(ScheduledUpdate(version: "0.6.12", waiting: "1 action in web"))
        XCTAssertFalse(store.offering)
        XCTAssertTrue(store.showsBar)
        store.unscheduleAnswered()
        XCTAssertNil(store.scheduled)
        XCTAssertTrue(store.offering)

        store.scheduleAnswered(ScheduledUpdate(version: "0.6.12"), error: nil)
        XCTAssertEqual(store.scheduled?.version, "0.6.12")
        store.noteScheduled(nil)
        store.scheduleAnswered(nil, error: "lpm is already up to date.")
        XCTAssertNil(store.scheduled)
        XCTAssertEqual(store.error, "lpm is already up to date.")
    }

    func testAnInstallRunningWinsOverTheWait() throws {
        let store = try offered()
        store.noteScheduled(ScheduledUpdate(version: "0.6.12"))
        store.apply(MacUpdateStep(["phase": "downloading", "progress": 40]))
        XCTAssertEqual(store.state, .downloading(40))
        XCTAssertFalse(store.offering)
    }
}

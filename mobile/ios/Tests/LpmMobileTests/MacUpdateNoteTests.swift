import XCTest
@testable import LpmMobile

/// "Updated to lpm X" under the projects list: it goes away by itself only after
/// an update this phone watched that stopped nothing, and never comes back once
/// it's closed.
@MainActor
final class MacUpdateNoteTests: XCTestCase {
    private let quiet = ["kept": 2]
    private let stopping = ["kept": 1, "stopped": 1]

    override func setUp() async throws { forget() }
    override func tearDown() async throws { forget() }

    private func forget() {
        for key in ["macUpdate.seen.", "macUpdate.note.", "macUpdate.dismissed."] {
            UserDefaults.standard.removeObject(forKey: key)
        }
    }

    private func check(on version: String, from: String? = nil, _ restart: [String: Int]? = nil,
                       newer: String? = nil) -> MacUpdateCheck {
        var o: [String: Any] = ["ok": true, "currentVersion": version, "latestVersion": newer ?? version,
                                "updateAvail": newer != nil, "phase": "idle", "progress": -1]
        if let from {
            var landed: [String: Any] = ["from": from, "to": version]
            if let restart { landed["restart"] = restart }
            o["landed"] = landed
        }
        return MacUpdateCheck(o)
    }

    /// The Mac answering a phone that connects, or comes back.
    private func connect(_ store: MacUpdateStore, _ check: MacUpdateCheck) {
        store.noteBuild(MacBuild(["version": check.currentVersion ?? "", "selfUpdate": true]))
        store.apply(check)
    }

    /// An install followed on this phone from 0.6.10 until the Mac is back on 0.6.12.
    private func followed(_ model: AppModel) -> MacUpdateStore {
        let store = model.macUpdate
        connect(store, check(on: "0.6.10", newer: "0.6.12"))
        store.apply(MacUpdateStep(["phase": "installing"]))
        store.handleConnectionReset()
        store.noteBuild(MacBuild(["version": "0.6.12", "selfUpdate": true]))
        return store
    }

    func testAnUpdateWatchedHereThatStoppedNothingIsNotKept() {
        let model = AppModel()
        let store = followed(model)
        XCTAssertEqual(store.updatedTo, "0.6.12")
        store.apply(check(on: "0.6.12", from: "0.6.10", quiet))
        XCTAssertNil(store.note)
        XCTAssertEqual(store.restartSummary(for: "0.6.12"), "2 agents kept running")

        let next = AppModel().macUpdate
        connect(next, check(on: "0.6.12", from: "0.6.10", quiet))
        XCTAssertFalse(next.showsBar)
    }

    func testOneThatStoppedWorkStaysUntilClosed() {
        let model = AppModel()
        let store = followed(model)
        store.apply(check(on: "0.6.12", from: "0.6.10", stopping))
        XCTAssertEqual(store.note?.to, "0.6.12")

        let relaunched = AppModel().macUpdate
        relaunched.noteBuild(MacBuild(["version": "0.6.12", "selfUpdate": true]))
        XCTAssertEqual(relaunched.updatedTo, "0.6.12")
        XCTAssertEqual(relaunched.restartSummary(for: "0.6.12"), "1 agent kept running · 1 agent stopped mid-task")

        store.dismiss()
        XCTAssertNil(store.updatedTo)
        store.apply(check(on: "0.6.12", from: "0.6.10", stopping))
        XCTAssertNil(store.updatedTo, "a later check on the same connection")
        connect(store, check(on: "0.6.12", from: "0.6.10", stopping))
        XCTAssertNil(store.updatedTo, "a reconnect")
        XCTAssertFalse(store.showsBar)
    }

    func testOneNobodyWatchedStaysEvenIfItStoppedNothing() {
        connect(AppModel().macUpdate, check(on: "0.6.10"))
        let store = AppModel().macUpdate
        connect(store, check(on: "0.6.12", from: "0.6.10"))
        XCTAssertNil(store.state)
        XCTAssertEqual(store.updatedTo, "0.6.12")
        XCTAssertTrue(store.showsBar)
    }

    func testOneThatLandsWhileTheAppIsAwayStays() {
        let model = AppModel()
        connect(model.macUpdate, check(on: "0.6.10", newer: "0.6.12"))
        model.setInForeground(false)
        model.macUpdate.apply(MacUpdateStep(["phase": "installing"]))
        connect(model.macUpdate, check(on: "0.6.12", from: "0.6.10", quiet))
        XCTAssertEqual(model.macUpdate.note?.to, "0.6.12")
    }

    func testAPhoneNewToTheMacIsNotToldOfAnUpdateBeforeIt() {
        let store = AppModel().macUpdate
        connect(store, check(on: "0.6.12", from: "0.6.10", stopping))
        XCTAssertNil(store.updatedTo)
    }

    func testAMacThatDoesNotSayLooksAsBefore() {
        connect(AppModel().macUpdate, check(on: "0.6.10"))
        let store = AppModel().macUpdate
        connect(store, check(on: "0.6.12"))
        XCTAssertNil(store.updatedTo)
        XCTAssertFalse(store.showsBar)
    }

    func testTwoUnreadUpdatesAreToldAsOne() {
        connect(AppModel().macUpdate, check(on: "0.6.10"))
        connect(AppModel().macUpdate, check(on: "0.6.11", from: "0.6.10", ["kept": 3, "stopped": 1]))
        let store = AppModel().macUpdate
        connect(store, check(on: "0.6.12", from: "0.6.11", ["kept": 2, "stopped": 1, "actions": 1]))
        XCTAssertEqual(store.note?.from, "0.6.10")
        XCTAssertEqual(store.restartSummary(for: "0.6.12"),
                       "2 agents kept running · 2 agents stopped mid-task · 1 action stopped")
    }

    func testClosingTheNoteLeavesANewerReleaseOnOffer() {
        connect(AppModel().macUpdate, check(on: "0.6.10"))
        let store = AppModel().macUpdate
        connect(store, check(on: "0.6.12", from: "0.6.10", newer: "0.6.13"))
        XCTAssertEqual(store.updatedTo, "0.6.12")
        store.dismiss()
        XCTAssertNil(store.dismissed)
        XCTAssertTrue(store.offering)
        XCTAssertTrue(store.showsBar)
    }

    func testWhatsNewOpensThatRelease() {
        XCTAssertEqual(LandedUpdate.releasePage("2.17.0-beta.3")?.absoluteString,
                       "https://github.com/gug007/lpm/releases/tag/v2.17.0-beta.3")
    }
}

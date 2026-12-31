import XCTest
@testable import LpmMobile

/// Another computer that isn't answering: why, the step that may bring it back,
/// and the projects last seen on it.
@MainActor
final class AwayComputersTests: XCTestCase {
    private var defaults: UserDefaults!
    private let suite = "AwayComputersTests"
    private let source = "studio"

    override func setUp() async throws {
        defaults = UserDefaults(suiteName: suite)
        defaults.removePersistentDomain(forName: suite)
    }

    override func tearDown() async throws { defaults.removePersistentDomain(forName: suite) }

    private func machine(_ state: String, projects: [String]? = nil, trouble: [String: Any]? = nil) -> RemoteMachine {
        var o: [String: Any] = ["slug": "mini", "name": "Mac mini", "state": state]
        o["projects"] = projects?.map { ["name": $0, "label": $0.uppercased(), "running": true] as [String: Any] }
        o["trouble"] = trouble
        return RemoteMachine(o)
    }

    private let asleep: [String: Any] = ["text": "Not responding", "tone": "error", "step": "wake"]

    func testTroubleIsReadAsTheMacSaysIt() {
        XCTAssertEqual(machine("offline", trouble: asleep).trouble,
                       MachineTrouble(text: "Not responding", isProblem: true, step: .wake))
        XCTAssertEqual(machine("ready", trouble: ["text": "Slow", "tone": "pending"]).trouble,
                       MachineTrouble(text: "Slow", isProblem: false))
        XCTAssertNil(machine("offline", trouble: ["text": "Odd", "tone": "error", "step": "later"]).trouble?.step)
    }

    func testAnOlderMacsOfflineMachineStaysOutOfTheList() {
        XCTAssertFalse(machine("offline").isListed)
        XCTAssertTrue(machine("offline", trouble: asleep).isListed)
        XCTAssertTrue(machine("ready").isListed)
    }

    func testWhatCanOnlyBeFixedOnTheMacSaysWhere() {
        XCTAssertEqual(MachineTrouble(text: "No longer authorized", step: .pairAgain).line(mac: "Studio"),
                       "No longer authorized. Pair it again in lpm on Studio.")
        XCTAssertEqual(MachineTrouble(text: "Identity changed", step: .settings).line(mac: "Studio"),
                       "Identity changed. Check it in lpm on Studio.")
        XCTAssertEqual(MachineTrouble(text: "Not responding", step: .wake).line(mac: "Studio"), "Not responding")
    }

    func testAFailedWakeSaysWhatToCheckOnThatSystem() {
        let failed: [String: Any] = ["text": "Didn't wake", "tone": "error", "step": "wake"]
        func note(_ platform: String, _ trouble: [String: Any]) -> String? {
            let m = RemoteMachine(["slug": "mini", "name": "Mac mini", "platform": platform, "state": "offline",
                                   "trouble": trouble])
            return MachineSection(machine: m, rows: [], record: nil, pending: nil, throughMac: false,
                                  trouble: m.trouble).wakeNote
        }
        XCTAssertEqual(note("macos", failed),
                       "It may be shut down or running on battery, or Wake for network access may be off in its Battery or Energy settings.")
        XCTAssertEqual(note("linux", failed),
                       "It may be shut down or running on battery, or its network card may not be set to wake it.")
        XCTAssertNil(note("macos", asleep))
        XCTAssertNil(note("macos", ["text": "Waking it…", "tone": "pending"]))
    }

    func testThisPhonesOwnConnectionFailsInTheSameWords() {
        XCTAssertEqual(MachineTrouble(failure: LpmClient.offlineHint, wakes: true).step, .wake)
        XCTAssertEqual(MachineTrouble(failure: LpmClient.offlineHint, wakes: false),
                       MachineTrouble(text: "Not responding", step: .reconnect))
        XCTAssertEqual(MachineTrouble(failure: LpmClient.refusedError, wakes: true),
                       MachineTrouble(text: "lpm isn't answering", step: .reconnect))
        XCTAssertEqual(MachineTrouble(failure: LpmClient.revokedError, wakes: true),
                       MachineTrouble(text: "No longer authorized", step: .pairAgain))
    }

    func testProjectsAreKeptByNameWhileTheirComputerIsAway() {
        let away = AwayComputers(defaults: defaults)
        let on = machine("ready", projects: ["home-lab", "web"])
        away.listed([on], before: [], source: source)
        away.listed([machine("offline", trouble: asleep)], before: [on], source: source)

        let kept = AwayComputers(defaults: defaults).seen["studio/mini"]
        XCTAssertEqual(kept?.projects.map(\.label), ["HOME-LAB", "WEB"])
        XCTAssertEqual(kept?.projects.first?.project.running, false)
    }

    func testAComputerThatLeftTheListIsForgotten() {
        let away = AwayComputers(defaults: defaults)
        let on = machine("ready", projects: ["web"])
        away.listed([on], before: [], source: source)
        away.saw([], on: "another/mini")
        away.listed([], before: [on], source: source)
        XCTAssertEqual(Array(away.seen.keys), ["another/mini"])
    }

    func testLastSeenIsWhenItWentAway() {
        let away = AwayComputers(defaults: defaults)
        let web = [Project(["name": "web"])]
        let start = Date(timeIntervalSince1970: 1_000_000)
        away.saw(web, on: "a", at: start)
        away.saw(web, on: "a", at: start + 60)
        XCTAssertEqual(away.seen["a"]?.at, start, "an unchanged list isn't written on every push")
        away.left("a", at: start + 90)
        XCTAssertEqual(away.seen["a"]?.at, start + 90)
    }

    func testTheDemoMacsMachineIsNeverWrittenDown() {
        let away = AwayComputers(defaults: defaults)
        away.listed([machine("ready", projects: ["web"])], before: [], source: DemoServer.serverId)
        XCTAssertFalse(away.seen.isEmpty)
        XCTAssertTrue(AwayComputers(defaults: defaults).seen.isEmpty)
    }

    func testAPressedStepShowsUntilTheMacSaysHowItWent() {
        let away = AwayComputers(defaults: defaults)
        away.start(.waking, on: "mini")
        XCTAssertTrue(away.isTrying(.waking, on: "mini"))
        away.listed([machine("offline", trouble: asleep)], before: [], source: source)
        XCTAssertNil(away.trying["mini"])
    }

    func testTheDemosMacMiniIsListedAwayAndWakeIsTried() async throws {
        let model = AppModel()
        model.enterDemo()
        defer { model.exitDemo() }
        try await until { model.listedMachineSections.first?.isAway == true }
        let mini = try XCTUnwrap(model.listedMachineSections.first)
        XCTAssertEqual(mini.rows.map(\.project.name), ["photo-sorter", "home-lab"])
        XCTAssertFalse(mini.canOpen)
        XCTAssertNil(model.beginVisit(mini, project: "home-lab"))
        XCTAssertNotNil(mini.lastSeen)
        XCTAssertEqual(mini.step, .wake)
        XCTAssertEqual(model.shownMachineCount, 1)

        model.take(.wake, on: mini)
        XCTAssertEqual(model.listedMachineSections.first?.trouble, .waking)
        try await until { model.listedMachineSections.first?.trouble == .didntWake }

        model.machineImporter.update([machine("offline")], source: DemoServer.serverId, macs: model.macs)
        XCTAssertTrue(model.listedMachineSections.isEmpty)
    }

    private func until(_ met: () -> Bool) async throws {
        for _ in 0..<200 where !met() { try await Task.sleep(nanoseconds: 50_000_000) }
        XCTAssertTrue(met())
    }
}

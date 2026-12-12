import XCTest
@testable import LpmMobile

/// Whether now is a good time to update the Mac: what the phone reads from it,
/// and the verdict, offer and review it says, word for word as the desktop does.
final class MacUpdateVerdictTests: XCTestCase {
    private func stop(_ name: String, agents: Int = 0, terminals: Int = 0) -> RestartImpact.Stop {
        .init(project: name, name: name, agents: agents, terminals: terminals)
    }

    private func wait(_ action: String, in project: String = "web") -> RestartImpact.Wait {
        .init(project: project, name: project, action: action)
    }

    private func check(_ json: String) -> MacUpdateCheck? {
        guard case let .updateCheck(check) = Wire.Inbound.parse(json) else { return nil }
        return check
    }

    func testReadsWhatTheRestartWouldDo() throws {
        let check = try XCTUnwrap(check("""
            {"t":"updateCheck","ok":true,"currentVersion":"0.6.10","latestVersion":"0.6.12","updateAvail":true,
             "keepsAgents":true,"phase":"idle","progress":-1,
             "restart":{"keeps":2,"stops":[{"project":"api","name":"API","agents":1,"terminals":2}],
                        "waits":[{"project":"web","name":"Web","action":"test"}],"hosting":false},
             "scheduled":{"version":"0.6.12","stable":true,"waiting":"1 agent in api"},
             "landed":{"from":"0.6.9","to":"0.6.10","restart":{"kept":3,"stopped":1,"ended":0,"actions":2}}}
            """))
        let restart = try XCTUnwrap(check.restart)
        XCTAssertEqual(restart.keeps, 2)
        XCTAssertEqual(restart.stops, [.init(project: "api", name: "API", agents: 1, terminals: 2)])
        XCTAssertEqual(restart.waits, [.init(project: "web", name: "Web", action: "test")])
        XCTAssertFalse(restart.hosting)
        XCTAssertEqual(check.scheduled, ScheduledUpdate(version: "0.6.12", waiting: "1 agent in api"))
        XCTAssertEqual(check.landed?.to, "0.6.10")
        XCTAssertEqual(check.landed?.restart, .init(kept: 3, stopped: 1, ended: 0, actions: 2))
    }

    func testAnOlderMacSaysNothingOfIt() throws {
        let check = try XCTUnwrap(check(#"{"t":"updateCheck","ok":true,"keepsAgents":true,"scheduled":null}"#))
        XCTAssertNil(check.restart)
        XCTAssertNil(check.scheduled)
        XCTAssertNil(check.landed)
        XCTAssertTrue(check.keepsAgents)
        XCTAssertEqual(RestartImpact(["keeps": 1])?.hosting, true)
    }

    func testReadsTheScheduleFrames() {
        guard case let .updateScheduled(pushed) = Wire.Inbound.parse(
            #"{"t":"updateScheduled","scheduled":{"version":"0.6.12","stable":false,"waiting":""}}"#
        ) else { return XCTFail() }
        XCTAssertEqual(pushed, ScheduledUpdate(version: "0.6.12", stable: false))
        guard case let .updateScheduled(none) = Wire.Inbound.parse(#"{"t":"updateScheduled","scheduled":null}"#)
        else { return XCTFail() }
        XCTAssertNil(none)
        guard case let .updateSchedule(scheduled, error) = Wire.Inbound.parse(
            #"{"t":"updateSchedule","ok":true,"scheduled":{"version":"0.6.12","stable":true,"waiting":"1 action in web"}}"#
        ) else { return XCTFail() }
        XCTAssertEqual(scheduled?.waiting, "1 action in web")
        XCTAssertNil(error)
        guard case let .updateSchedule(_, refused) = Wire.Inbound.parse(
            #"{"t":"updateSchedule","ok":false,"error":"Already up to date"}"#
        ) else { return XCTFail() }
        XCTAssertEqual(refused, "Already up to date")
        guard case let .updateUnschedule(cancelled) = Wire.Inbound.parse(
            #"{"t":"updateUnschedule","ok":true,"cancelled":true}"#
        ) else { return XCTFail() }
        XCTAssertTrue(cancelled)
    }

    func testSendsTheScheduleVerbs() {
        XCTAssertEqual(Wire.updateSchedule(), #"{"t":"updateSchedule"}"#)
        XCTAssertEqual(Wire.updateUnschedule(), #"{"t":"updateUnschedule"}"#)
    }

    func testTheWorstComesFirst() {
        XCTAssertEqual(RestartImpact().verdict, .calm)
        XCTAssertEqual(RestartImpact(keeps: 2).verdict, .safe)
        XCTAssertEqual(RestartImpact(keeps: 2, waits: [wait("test")]).verdict, .waits)
        XCTAssertEqual(RestartImpact(stops: [stop("api", terminals: 1)], waits: [wait("test")]).verdict, .stops)
        XCTAssertEqual(UpdateVerdict.stops.action, "Review")
        XCTAssertEqual(UpdateVerdict.waits.action, "Update After")
        XCTAssertEqual(UpdateVerdict.safe.action, "Update")
        XCTAssertEqual(UpdateVerdict.calm.action, "Update")
    }

    func testTheOfferSaysWhetherNowIsAGoodTime() {
        XCTAssertEqual(RestartImpact().line, "")
        XCTAssertEqual(RestartImpact(keeps: 1).line, "Safe now · 1 agent keeps running")
        XCTAssertEqual(RestartImpact(keeps: 3).line, "Safe now · 3 agents keep running")
        XCTAssertEqual(RestartImpact(waits: [wait("Run Tests")]).line, "Waits for Run Tests · then installs")
        XCTAssertEqual(RestartImpact(waits: [wait("a"), wait("b")]).line, "Waits for 2 actions · then installs")
        XCTAssertEqual(RestartImpact(stops: [stop("api", agents: 1)]).line, "1 agent would stop · api")
        XCTAssertEqual(RestartImpact(stops: [stop("api", agents: 1, terminals: 1)]).line,
                       "1 agent and 1 terminal would stop · api")
        XCTAssertEqual(RestartImpact(stops: [stop("api", agents: 2), stop("web", agents: 1)]).line,
                       "3 agents would stop · 2 projects")
        XCTAssertEqual(RestartImpact(stops: [stop("api", terminals: 2)]).line, "2 terminals would stop · api")
    }

    func testOnlyWorkThatFinishesCanBeWaitedFor() {
        XCTAssertFalse(RestartImpact(stops: [stop("api", terminals: 2)]).canWait)
        XCTAssertTrue(RestartImpact(stops: [stop("api", agents: 1, terminals: 2)]).canWait)
        XCTAssertTrue(RestartImpact(waits: [wait("test")]).canWait)
    }

    func testTheReviewSaysWhatWouldStop() {
        let impact = RestartImpact(keeps: 1, stops: [stop("api", agents: 1, terminals: 1), stop("web", terminals: 2)])
        XCTAssertEqual(impact.reviewTitle, "Updating now stops 1 agent and 3 terminals")
        XCTAssertEqual(impact.reviewMessage(mac: "Studio"), """
            lpm restarts on Studio, and these terminals don't keep running through it: \
            api (1 agent, 1 terminal) and web (2 terminals). Agents there stop mid-task, and other programs end. \
            They were opened before “Keep agents running when lpm quits” was on; new terminals keep running.

            1 agent keeps running through the restart, and so do services.
            """)

        var off = RestartImpact(stops: [stop("api", agents: 2)], waits: [wait("Run Tests")])
        off.hosting = false
        XCTAssertEqual(off.reviewMessage(mac: "Studio"), """
            lpm restarts on Studio, and these terminals don't keep running through it: api (2 agents). \
            Agents there stop mid-task, and other programs end. \
            “Keep agents running when lpm quits” is off in Settings › Agents on Studio.

            Run Tests runs inside lpm, so the restart stops it.

            Services keep running through the restart.
            """)
    }

    func testTheReviewSaysWhichActionsStop() {
        let one = RestartImpact(keeps: 3, waits: [wait("Run Tests")])
        XCTAssertEqual(one.reviewTitle, "Run Tests is still running")
        XCTAssertEqual(one.reviewMessage(mac: "Studio"), """
            Run Tests runs inside lpm, so the restart stops it.

            3 agents keep running through the restart, and so do services.
            """)

        let two = RestartImpact(waits: [wait("Run Tests"), wait("Build")])
        XCTAssertEqual(two.reviewTitle, "2 actions are still running")
        XCTAssertTrue(two.reviewMessage(mac: "Studio")
            .hasPrefix("Run Tests and Build run inside lpm, so the restart stops them."))

        let copies = RestartImpact(waits: [wait("Run Tests", in: "web"), wait("Run Tests", in: "web-2")])
        XCTAssertTrue(copies.reviewMessage(mac: "Studio")
            .hasPrefix("Run Tests in web and Run Tests in web-2 run inside lpm"))
    }

    func testAnActionReadsAsItsButtonName() {
        let projects = [Project(["name": "web", "actions": [
            ["name": "test", "label": "Run Tests"],
            ["name": "ship", "children": [["name": "release", "label": "Release · v2.4.1 · 3d ago", "emoji": "🚀"]]],
        ]])]
        let impact = RestartImpact(waits: [wait("test"), wait("release"), wait("lint"), wait("test", in: "api")])
        XCTAssertEqual(impact.labeled(projects).waits.map(\.action), ["Run Tests", "🚀 Release", "lint", "test"])
    }

    func testAWaitingInstallSaysWhatItWaitsFor() {
        XCTAssertEqual(ScheduledUpdate(version: "0.6.12", waiting: "1 agent in api").waitingLine,
                       "Waiting for 1 agent in api")
        XCTAssertEqual(ScheduledUpdate(version: "0.6.12").waitingLine, "Starting soon")
    }

    func testTheUpdateSaysWhatTheRestartDid() {
        XCTAssertEqual(LandedUpdate.Outcome().summary, "")
        XCTAssertEqual(LandedUpdate.Outcome(kept: 3, stopped: 1, ended: 1, actions: 2).summary,
                       "3 agents kept running · 1 agent stopped mid-task · 1 terminal ended · 2 actions stopped")
        XCTAssertEqual(LandedUpdate.Outcome(kept: 1, ended: 2).summary, "1 agent kept running · 2 terminals ended")
    }
}

import XCTest
@testable import LpmMobile

final class StartRefusalsTests: XCTestCase {
    private func project(running: [String]) -> Project {
        Project(["name": "app", "running": !running.isEmpty,
                 "allServices": [["name": "web"], ["name": "worker"]],
                 "services": running.map { ["name": $0] }])
    }

    func testARefusalStaysUntilTheServiceRuns() {
        let refusals = StartRefusals()
        refusals.toggling("app", "worker", desired: true)
        let answered = refusals.toggleAnswered(project: "app", service: "worker", error: "worker needs KEY.")
        XCTAssertEqual(answered?.service, "worker")
        XCTAssertEqual(refusals.reason("app", "worker"), "worker needs KEY.")
        refusals.projectsChanged([project(running: ["web"])])
        XCTAssertEqual(refusals.reason("app", "worker"), "worker needs KEY.")
        refusals.projectsChanged([project(running: ["web", "worker"])])
        XCTAssertNil(refusals.reason("app", "worker"))
    }

    func testTryingAgainTakesItBack() {
        let refusals = StartRefusals()
        for again in [{ refusals.toggling("app", "worker", desired: true) }, { refusals.starting("app") }] {
            refusals.toggling("app", "worker", desired: true)
            _ = refusals.toggleAnswered(project: "app", service: "worker", error: "no")
            XCTAssertNotNil(refusals.reason("app", "worker"))
            again()
            XCTAssertNil(refusals.reason("app", "worker"))
        }
    }

    func testAnAnswerThatNamesNothingIsForTheOldestToggle() {
        let refusals = StartRefusals()
        refusals.toggling("app", "web", desired: true)
        refusals.toggling("app", "worker", desired: true)
        XCTAssertNil(refusals.toggleAnswered(project: nil, service: nil, error: nil).flatMap { refusals.reason("app", $0.service) })
        _ = refusals.toggleAnswered(project: nil, service: nil, error: "taken")
        XCTAssertNil(refusals.reason("app", "web"))
        XCTAssertEqual(refusals.reason("app", "worker"), "taken")
        XCTAssertNil(refusals.toggleAnswered(project: nil, service: nil, error: "late"))
    }

    func testARefusedStopLeavesNothingUnderTheService() {
        let refusals = StartRefusals()
        refusals.toggling("app", "web", desired: false)
        XCTAssertEqual(refusals.toggleAnswered(project: "app", service: "web", error: "no")?.desired, false)
        XCTAssertNil(refusals.reason("app", "web"))
    }

    func testARestartIsOverWithItsAnswer() {
        let refusals = StartRefusals()
        refusals.restarting("app", "web", running: true)
        refusals.restarting("app", "worker", running: false)
        XCTAssertTrue(refusals.isRestarting("app", "web"))
        XCTAssertFalse(refusals.isRestarting("app", "worker"), "one that ended is back once it's listed running")
        XCTAssertEqual(refusals.restartAnswered(project: "app", service: "web").map(\.service), ["web"])
        XCTAssertFalse(refusals.isRestarting("app", "web"))
        XCTAssertEqual(refusals.restartAnswered(project: nil, service: nil).map(\.service), ["worker"],
                       "an older Mac names nothing")
        XCTAssertTrue(refusals.restartAnswered(project: nil, service: nil).isEmpty)
    }

    @MainActor func testARefusedRestartIsToldWhereItCanBeSeen() {
        let model = AppModel()
        model.projects = [project(running: ["web"])]
        for service in ["web", "worker"] {
            model.pendingServiceToggle["app", default: [:]][service] = true
            model.startRefusals.restarting("app", service, running: service == "web")
            model.serviceRestarted(project: "app", service: service, error: "\(service) needs KEY.")
            XCTAssertNil(model.pendingServiceToggle["app"]?[service])
        }
        XCTAssertEqual(model.actionError, "web needs KEY.")
        XCTAssertNil(model.startRefusals.reason("app", "web"))
        XCTAssertEqual(model.startRefusals.reason("app", "worker"), "worker needs KEY.")
    }

    func testTheRepliesAreRead() {
        guard case .toggleReply(let project, let service, let error) = Wire.Inbound.parse(
            #"{"t":"toggleService","ok":false,"error":"worker needs KEY.","name":"app","service":"worker"}"#)
        else { return XCTFail("not a toggle reply") }
        XCTAssertEqual([project, service, error], ["app", "worker", "worker needs KEY."])
        guard case .startReply(let name, let why) = Wire.Inbound.parse(#"{"t":"start","ok":true}"#)
        else { return XCTFail("not a start reply") }
        XCTAssertNil(name)
        XCTAssertNil(why)
    }
}

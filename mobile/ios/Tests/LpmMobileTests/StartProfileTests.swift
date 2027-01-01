import XCTest
@testable import LpmMobile

final class StartProfileTests: XCTestCase {
    private func project(running: Bool = false, active: String = "", last: String? = nil,
                         profiles: [String] = ["api", "web"]) -> Project {
        var o: [String: Any] = ["name": "shop", "running": running, "activeProfile": active,
                                "profiles": profiles.map { ["name": $0, "services": [$0]] }]
        o["lastProfile"] = last
        return Project(o)
    }

    func testStartRunsADeclaredProfileOrEveryService() {
        let both = ["default", "web"]
        XCTAssertEqual(project(profiles: both).runProfile, "default")
        XCTAssertEqual(project(last: "web", profiles: both).runProfile, "web")
        XCTAssertNil(project().runProfile)
        XCTAssertNil(project(last: "gone", profiles: both).runProfile)
    }

    func testStartsTheProfileInUseElseTheLastOne() {
        XCTAssertEqual(project(running: true, active: "api", last: "web").startProfile, "api")
        XCTAssertEqual(project(last: "web").startProfile, "web")
        XCTAssertEqual(project().startProfile, "")
    }

    func testStartIsNamedAfterADeclaredProfileWhileStopped() {
        XCTAssertEqual(project(last: "web").startLabelProfile, "web")
        XCTAssertNil(project(last: "default").startLabelProfile)
        XCTAssertNil(project(running: true, active: "web", last: "web").startLabelProfile)
        XCTAssertNil(project().startLabelProfile)
    }

    func testEveryServiceIsAChoiceWithoutADefaultProfile() {
        XCTAssertTrue(project().offersEveryService)
        XCTAssertFalse(project(profiles: ["default", "web"]).offersEveryService)
        XCTAssertFalse(project(profiles: []).offersEveryService)
    }
}

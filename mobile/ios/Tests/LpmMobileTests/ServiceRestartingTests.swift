import XCTest
@testable import LpmMobile

final class ServiceRestartingTests: XCTestCase {
    private func service(_ extra: [String: Any]) -> Service {
        Service(["name": "web", "cmd": "npm start", "port": 3000].merging(extra) { $1 })
    }

    private func project(_ services: [[String: Any]]) -> Project {
        Project(["name": "app", "running": true, "services": services])
    }

    func testARestartingServiceSaysWhichTryInPlaceOfItsExit() {
        let s = service(["exited": true, "exitCode": 1, "restart": true,
                         "restarting": ["at": 1, "wait": 4, "try": 2, "of": 5]])
        XCTAssertEqual(s.endedText, "Starting again, try 2 of 5")
        XCTAssertEqual(s.restart, true)
    }

    func testOneTheMacGaveUpOnSaysSo() {
        let s = service(["exited": true, "exitCode": 1, "gaveUpAfter": 5])
        XCTAssertEqual(s.endedText, "exited with code 1, started again 5 times")
    }

    func testAnOlderMacSaysNothingAboutRestarting() {
        XCTAssertNil(service([:]).restart)
    }

    func testAProjectIsUpWhileItsOnlyServiceComesBack() {
        let coming: [String: Any] = ["name": "web", "exited": true, "exitCode": 1,
                                     "restarting": ["try": 1, "of": 5]]
        let p = project([coming])
        XCTAssertTrue(p.isUp)
        XCTAssertNil(p.crashSummary)
        XCTAssertEqual(p.restartingSummary, "Starting again: web")

        let down = project([["name": "web", "exited": true, "exitCode": 1, "gaveUpAfter": 5]])
        XCTAssertFalse(down.isUp)
        XCTAssertEqual(down.crashSummary, "web exited with code 1")
        XCTAssertNil(down.restartingSummary)
    }
}

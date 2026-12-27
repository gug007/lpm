import XCTest
@testable import LpmMobile

/// What is said after a running service was saved.
final class StaleServiceTests: XCTestCase {
    private let before: [String: Any] = ["cmd": "npm run dev", "port": 3000, "env": ["A": "1"]]

    private func project(_ services: String) throws -> Project {
        let json = #"{"name": "shop", "running": true, "services": \#(services), "allServices": \#(services)}"#
        return Project(try XCTUnwrap(JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any]))
    }

    private func stale(_ change: [String: Any], as name: String = "web",
                       services: String = #"[{"name": "web", "cmd": "npm run dev"}]"#) throws -> StaleService? {
        StaleService("web", savedAs: name, before: before, after: before.merging(change) { $1 }, in: try project(services))
    }

    func testOffersARestartWhenTheProcessWouldDiffer() throws {
        for change in [["cmd": "npm start"], ["cwd": "apps/web"], ["port": 3001], ["env": ["A": "2"]]] as [[String: Any]] {
            let stale = try XCTUnwrap(stale(change), "\(change)")
            XCTAssertTrue(stale.canRestart)
            XCTAssertEqual(stale.message, "web still runs with its old settings.")
        }
    }

    func testARenamedOneNeedsTheProjectStartedAgain() throws {
        let stale = try XCTUnwrap(stale(["cmd": "npm start"], as: "site"))
        XCTAssertFalse(stale.canRestart)
        XCTAssertEqual(stale.message, "web still runs with its old settings. Stop and start the project to run site.")
    }

    func testSaysNothingWhenNothingItRunsWithChanged() throws {
        XCTAssertNil(try stale(["portConflict": "free", "dependsOn": ["db"], "restart": "on-crash"]))
        XCTAssertNil(try stale(["cmd": "npm start"], services: #"[{"name": "web", "exited": true}]"#))
        XCTAssertNil(try stale(["cmd": "npm start"], services: "[]"))
        XCTAssertNil(try stale(["cmd": "npm start"], services: #"[{"name": "web", "cmd": "mac", "configCmd": "npm run dev"}]"#))
    }
}

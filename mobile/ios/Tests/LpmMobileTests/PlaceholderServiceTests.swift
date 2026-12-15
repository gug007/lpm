import XCTest
@testable import LpmMobile

final class PlaceholderServiceTests: XCTestCase {
    private func placeholder(_ services: [String: Any]...) -> String? {
        Project(["name": "notes", "allServices": services]).placeholderService?.name
    }

    func testItIsTheOnlyServiceAndRunsNothingAnywhere() {
        let dev: [String: Any] = ["name": "dev", "cmd": "echo 'configure me'"]
        XCTAssertEqual(placeholder(dev), "dev")
        XCTAssertNil(placeholder(dev, ["name": "web", "cmd": "npm run dev"]))
        XCTAssertNil(placeholder(["name": "dev", "cmd": "npm run dev", "configCmd": "echo 'configure me'",
                                  "cmdMacos": "npm run dev"]))
        XCTAssertNil(placeholder(dev.merging(["cmdLinux": "npm run dev"]) { $1 }))
    }
}

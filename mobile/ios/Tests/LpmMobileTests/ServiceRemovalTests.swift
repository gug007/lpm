import XCTest
@testable import LpmMobile

/// The question before a service is deleted: what stops, and which profiles change.
final class ServiceRemovalTests: XCTestCase {
    private func project() throws -> Project {
        let json = """
            {"name": "shop", "running": true, "services": [{"name": "web"}],
             "profiles": [{"name": "full", "services": ["web", "api"]},
                          {"name": "frontend", "services": ["web"]},
                          {"name": "backend", "services": ["api"]}]}
            """
        return Project(try XCTUnwrap(JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any]))
    }

    func testARunningServiceStopsFirst() throws {
        let removal = ServiceRemoval("web", in: try project(), macStops: true)
        XCTAssertEqual(removal.title, "Stop and delete web?")
        XCTAssertEqual(removal.button, "Stop and Delete")
        XCTAssertEqual(removal.message, "web is running. This stops it and removes it from this project's config. "
            + "The full profile will start without it. The frontend profile will have no services left.")
    }

    func testAStoppedOneAndAnOlderMacOnlyDelete() throws {
        XCTAssertEqual(ServiceRemoval("api", in: try project(), macStops: true).title, "Delete api?")
        XCTAssertFalse(ServiceRemoval("web", in: try project(), macStops: false).running)
    }
}

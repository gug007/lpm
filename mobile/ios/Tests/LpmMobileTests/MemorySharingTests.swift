import XCTest
@testable import LpmMobile

final class MemorySharingTests: XCTestCase {
    private func project(_ name: String, of parent: String = "", label: String = "") -> Project {
        Project(["name": name, "parentName": parent, "label": label.isEmpty ? name : label])
    }

    private func copies(_ total: Int) -> [Project] {
        [project("saas-app")] + (1...total).map { project("saas-app-\($0)", of: "saas-app") }
    }

    func testAProjectWithoutCopiesSharesItWithNobody() {
        let projects = [project("saas-app"), project("api"), project("api-1", of: "api")]
        XCTAssertNil(MemorySharing.note(for: "saas-app", in: projects))
        XCTAssertEqual(MemorySharing.message("Gone.", deletingFrom: "saas-app", in: projects), "Gone.")
    }

    func testWhoElseLosesItIsNamedAsOnTheDesktop() {
        let named = copies(1) + [project("saas-app-x", of: "saas-app", label: "try-css-vars")]
        XCTAssertEqual(MemorySharing.message("Gone.", deletingFrom: "saas-app-1", in: named),
                       "Gone.\n\nsaas-app and try-css-vars share this memory, so it goes from them too.")
        XCTAssertEqual(MemorySharing.note(for: "saas-app-1", in: copies(1)),
                       "saas-app shares this memory, so it goes from there too.")
        XCTAssertEqual(MemorySharing.note(for: "saas-app-1", in: copies(5)),
                       "saas-app and its 4 other copies share this memory, so it goes from them too.")
        XCTAssertEqual(MemorySharing.note(for: "saas-app", in: copies(3)),
                       "saas-app's 3 copies share this memory, so it goes from them too.")
    }
}

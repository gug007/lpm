import XCTest
@testable import LpmMobile

@MainActor
final class KnownTabsTests: XCTestCase {
    func testANewTabWaitsForTheOnesAlreadyOpenToBeKnown() {
        let model = AppModel()
        model.demoMode = true
        var started = 0
        model.withKnownTabs("shop") { started += 1 }
        XCTAssertEqual(started, 0)
        XCTAssertTrue(model.creatingTerminals.contains("shop"))
        model.terminals["shop"] = []
        model.tabsArrived("shop")
        XCTAssertEqual(started, 1)
        XCTAssertFalse(model.creatingTerminals.contains("shop"))
        model.tabsArrived("shop")
        XCTAssertEqual(started, 1)
        model.withKnownTabs("shop") { started += 1 }
        XCTAssertEqual(started, 2, "known already")
    }
}

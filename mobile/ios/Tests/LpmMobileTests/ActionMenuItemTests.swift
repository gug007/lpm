import XCTest
@testable import LpmMobile

/// A menu item without a command, which a save would drop.
final class ActionMenuItemTests: XCTestCase {
    func testANamedItemNeedsACommand() {
        XCTAssertFalse(ChildDraft().lacksCommand)
        XCTAssertFalse(ChildDraft(label: "Staging", cmd: "./deploy").lacksCommand)
        XCTAssertFalse(ChildDraft(cmd: "./deploy").lacksCommand)
        let open = ChildDraft(label: " Staging ", cmd: " ")
        XCTAssertTrue(open.lacksCommand)
        XCTAssertEqual(open.missingCommand, "Say what Staging runs, or remove it")
        XCTAssertEqual(ChildDraft(label: "Page", fileOnly: true).missingCommand,
                       "Edit what Page opens in the configuration file, or remove it")
    }
}

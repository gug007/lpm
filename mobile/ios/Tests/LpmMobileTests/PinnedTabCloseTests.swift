import XCTest
@testable import LpmMobile

/// The Mac doesn't close a pinned tab, so the phone mustn't offer to.
final class PinnedTabCloseTests: XCTestCase {
    func testOnlyATabThatIsntPinnedCanBeClosed() {
        XCTAssertTrue(TerminalInfo(["id": "shop-1", "project": "shop"]).closable)
        XCTAssertTrue(TerminalInfo(["id": "shop-1", "project": "shop", "pinned": false]).closable)
        XCTAssertFalse(TerminalInfo(["id": "shop-1", "project": "shop", "pinned": true]).closable)
    }
}

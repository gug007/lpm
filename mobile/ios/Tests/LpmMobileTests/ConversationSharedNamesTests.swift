import XCTest
@testable import LpmMobile

/// The desktop's sharedNames.test.ts.
final class ConversationSharedNamesTests: XCTestCase {
    private func tool(_ id: String, _ what: String, _ path: String) -> ConversationItem {
        ConversationItem(["id": id, "kind": "tool", "what": what, "verb": "Edited", "state": "done", "path": path])!
    }

    private func shared(_ items: [ConversationItem]) -> [String] {
        markSharedNames(items).filter { $0.tool?.sharesName == true }.map(\.id)
    }

    func testMarksTheEditsOfFilesThatShareAName() {
        XCTAssertEqual(shared([tool("a", "edit", "/w/blog/page.tsx"), tool("b", "edit", "/w/layout.tsx"),
                               tool("c", "edit", "/w/shop/page.tsx")]), ["a", "c"])
    }

    func testLeavesOneFileEditedTwiceAndReadsAlone() {
        XCTAssertEqual(shared([tool("a", "edit", "/w/blog/page.tsx"), tool("b", "edit", "/w/blog/page.tsx"),
                               tool("c", "read", "/w/shop/page.tsx")]), [])
    }
}

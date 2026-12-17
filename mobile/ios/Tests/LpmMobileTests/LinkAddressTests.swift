import XCTest
@testable import LpmMobile

final class LinkAddressTests: XCTestCase {
    func testAnAddressKeepsTheBracketsItOpened() {
        for whole in ["https://en.wikipedia.org/wiki/Mercury_(planet)", "http://localhost:3000/items/[id]"] {
            XCTAssertEqual(LinkAddress.of(whole), whole)
        }
    }

    func testWhatClosesTheWordsAroundItIsLeftOut() {
        XCTAssertEqual(LinkAddress.of("https://lpm.cx)."), "https://lpm.cx")
        XCTAssertEqual(LinkAddress.of("https://en.wikipedia.org/wiki/Mercury_(planet))."),
                       "https://en.wikipedia.org/wiki/Mercury_(planet)")
        XCTAssertEqual(LinkAddress.of("https://lpm.cx**"), "https://lpm.cx")
    }
}

import XCTest
@testable import LpmMobile

final class PastedTextTests: XCTestCase {
    func testOnlyMoreThanALetterAtOnceIsPasted() {
        XCTAssertEqual(pastedText(from: "", to: "A=1"), "A=1")
        XCTAssertEqual(pastedText(from: "AB", to: "AxyB"), "xy")
        // Pasted over the text that was there.
        XCTAssertEqual(pastedText(from: "a long address", to: "git"), "git")
        XCTAssertNil(pastedText(from: "AB", to: "ABC"))
        XCTAssertNil(pastedText(from: "ABC", to: "A"))
        XCTAssertNil(pastedText(from: "ABC", to: "X"))
        XCTAssertNil(pastedText(from: "ABC", to: "ABC"))
    }
}

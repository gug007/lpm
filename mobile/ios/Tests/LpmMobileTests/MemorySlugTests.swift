import XCTest
@testable import LpmMobile

final class MemorySlugTests: XCTestCase {
    func testAccentedLettersBecomePlainOnes() {
        XCTAssertEqual(Wire.slugify("Über Café"), "uber-cafe")
        XCTAssertEqual(Wire.slugify("Cafe\u{301}"), "cafe")
        XCTAssertEqual(Wire.slugify("Smørrebrød Straße"), "smorrebrod-strasse")
        XCTAssertEqual(Wire.slugify("Żółć ×2"), "zolc-2")
        XCTAssertEqual(Wire.slugify("  Auth Refactor — v2!! "), "auth-refactor-v2")
        XCTAssertEqual(Wire.slugify("リリース計画"), "")
    }
}

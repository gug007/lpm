import SwiftUI
import XCTest
@testable import LpmMobile

/// A run's output, its colors drawn rather than printed as codes.
final class AnsiTextTests: XCTestCase {
    private func plain(_ text: String) -> String { String(AnsiText.attributed(text).characters) }

    func testNoCodesAreLeftInTheText() {
        XCTAssertEqual(plain("\u{1B}[2K\u{1B}[31m2 failed\u{1B}[0m, 3 passed\r\nDone"), "2 failed, 3 passed\nDone")
        XCTAssertEqual(plain("\u{1B}]0;title\u{07}ok \u{1B}[38;5;208mwarm\u{1B}[m"), "ok warm")
        XCTAssertEqual(plain("plain [31m text"), "plain [31m text")
    }

    func testAColorEndsWhereItIsReset() {
        let out = AnsiText.attributed("a \u{1B}[1;32mpass\u{1B}[0m b\n\u{1B}[31mred\nnext")
        let colors = out.runs.map { (String(out[$0.range].characters), $0.foregroundColor) }
        XCTAssertEqual(colors.first { $0.0 == "pass" }?.1, .green)
        XCTAssertEqual(colors.first { $0.0 == "red" }?.1, .red)
        XCTAssertNil(colors.first { $0.0.contains("next") }?.1)
        XCTAssertNil(colors.first { $0.0.hasPrefix("a") }?.1)
    }
}

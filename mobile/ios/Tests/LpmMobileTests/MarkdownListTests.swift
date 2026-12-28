import XCTest
@testable import LpmMobile

/// The Android app's MarkdownBlockTest has the same cases.
final class MarkdownListTests: XCTestCase {
    private func blocks(_ source: String) -> [String] {
        MarkdownBlock.parse(source, labels: true).map { block in
            guard case .listItem(let marker, let depth) = block.kind else { return block.text }
            return "\(depth)\(marker) \(block.text)"
        }
    }

    func testAnIndentedLineGoesOnWithItsItem() {
        XCTAssertEqual(blocks("1. **Add tests**\n   Cover the parser\n   and the empty case.\n2. Docs\n   - One\n     more"),
                       ["01. **Add tests**\nCover the parser\nand the empty case.", "02. Docs", "1• One\nmore"])
        XCTAssertEqual(blocks("- One\nTwo"), ["0• One", "Two"])
    }

    func testAnIndentedParagraphBelowABlankLineGoesOnWithItsItem() {
        XCTAssertEqual(blocks("1. One\n\n   Note: more.\n\n   Still.\n2. Two\n\n  Short of it.\n\nAfter."),
                       ["01. One\n\nNote: more.\n\nStill.", "02. Two", "Short of it.", "After."])
        XCTAssertEqual(blocks("- One\n  - In it\n\n  Of the first."), ["0• One", "1• In it", "Of the first."])
    }

    func testATableUnderAnItemIsStillATable() {
        let blocks = MarkdownBlock.parse("- Pages\n  | A | B |\n  |---|---|\n  | 1 | 2 |")
        XCTAssertEqual(blocks.count, 2)
        XCTAssertEqual(blocks[0].text, "Pages")
        guard case .table = blocks[1].kind else { return XCTFail("not a table: \(blocks[1].kind)") }
    }
}

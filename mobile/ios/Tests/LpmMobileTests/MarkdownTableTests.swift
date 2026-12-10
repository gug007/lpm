import XCTest
@testable import LpmMobile

/// Pipe tables, quotes and task lists, as the desktop's chat draws them.
final class MarkdownTableTests: XCTestCase {
    private let reply = """
    Here's a quick look:

    | Product | Size | Price |
    |:--------|:----:|------:|
    | House Blend | 12 oz | $14.99 |
    | Espresso \\| Roast | 2 lb |

    > **Tip:** Grind right before you brew.
    > Keep them sealed.

    - [x] Order beans
    - [ ] Grind beans
    - Brew
    """

    func testAPipeTableIsATableWithItsAlignsAndRowsTheHeadersWidth() throws {
        let blocks = MarkdownBlock.parse(reply, labels: true)
        guard case .table(let table) = blocks[1].kind else { return XCTFail("not a table: \(blocks[1].kind)") }
        XCTAssertEqual(table.header, ["Product", "Size", "Price"])
        XCTAssertEqual(table.aligns, [.leading, .center, .trailing])
        XCTAssertEqual(table.rows, [["House Blend", "12 oz", "$14.99"], ["Espresso | Roast", "2 lb", ""]])
        XCTAssertEqual(blocks[1].text.components(separatedBy: "\n").count, 4)
    }

    func testAQuoteKeepsItsLinesWithoutTheirMarkers() {
        let blocks = MarkdownBlock.parse(reply, labels: true)
        guard case .quote = blocks[2].kind else { return XCTFail("not a quote: \(blocks[2].kind)") }
        XCTAssertEqual(blocks[2].text, "**Tip:** Grind right before you brew.\nKeep them sealed.")
    }

    func testATaskListsItemsAreTickedOrOpen() {
        let items = MarkdownBlock.parse(reply).compactMap { block -> String? in
            guard case .listItem(let marker, _) = block.kind else { return nil }
            return "\(MarkdownBlock.task(marker).map { $0 ? "done" : "open" } ?? marker) \(block.text)"
        }
        XCTAssertEqual(items, ["done Order beans", "open Grind beans", "• Brew"])
    }

    func testRowsWithoutADelimiterRowStayAParagraph() {
        let blocks = MarkdownBlock.parse("| a | b |\n| c | d |")
        XCTAssertEqual(blocks.count, 1)
        guard case .paragraph = blocks[0].kind else { return XCTFail("not a paragraph") }
    }

    func testATableEndsAtALineWithoutCells() {
        let blocks = MarkdownBlock.parse("| a |\n|---|\n| 1 |\nAfter it.")
        XCTAssertEqual(blocks.count, 2)
        XCTAssertEqual(blocks[1].text, "After it.")
    }

    func testPlainTextKeepsTheCellsApartByTabs() {
        XCTAssertEqual(MarkdownText.plainText("| a | b |\n|---|---|\n| 1 | 2 |"), "a\tb\n1\t2")
    }
}

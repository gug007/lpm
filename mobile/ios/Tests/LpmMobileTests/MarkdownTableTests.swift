import SwiftUI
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
        XCTAssertEqual(MarkdownText.plainText("| Test | Result |\n|---|---|\n| **Login** | `passed` |"),
                       "Test\tResult\nLogin\tpassed")
    }

    private func table(_ markdown: String) throws -> MarkdownTable {
        try XCTUnwrap(MarkdownBlock.parse(markdown).lazy.compactMap { block -> MarkdownTable? in
            guard case .table(let table) = block.kind else { return nil }
            return table
        }.first)
    }

    /// The desktop's conversation/tableCopy.test.ts.
    func testCopiesTheMarkdownItWasWrittenAs() throws {
        let written = "| Page | Visits |\n|---|--:|\n| `/docs` | **18,420** |"
        XCTAssertEqual(try table("Four pages:\n\n\(written)\n\nDone.").markdown, written)
        XCTAssertEqual(try table("- Pages\n\n  | A | B |\n  |---|---|\n    | 1 | 2 |  ").markdown,
                       "| A | B |\n|---|---|\n| 1 | 2 |")
    }

    func testCopiesOneValueACellForASpreadsheet() throws {
        XCTAssertEqual(try table("| Page | Share |\n|---|---|\n| `a < b` | **31%** |").html,
                       "<table><tr><th>Page</th><th>Share</th></tr><tr><td>a &lt; b</td><td>31%</td></tr></table>")
    }

    @MainActor
    func testALongCellWrapsAndItsRowGrowsToHoldIt() throws {
        let short = try tableHeight("01 Fits its content")
        let long = try tableHeight(Array(repeating: "01 Fits its content · 02 Steps first", count: 5).joined(separator: " · "))
        XCTAssertGreaterThan(long, short * 2)
    }

    @MainActor
    private func tableHeight(_ cell: String) throws -> CGFloat {
        let markdown = "| Row | Variants |\n|---|---|\n| Layout & structure | \(cell) |"
        let table = try XCTUnwrap(MarkdownBlock.parse(markdown).lazy.compactMap { block -> MarkdownTable? in
            guard case .table(let table) = block.kind else { return nil }
            return table
        }.first)
        return UIHostingController(rootView: MarkdownTableView(table: table))
            .sizeThatFits(in: CGSize(width: 390, height: CGFloat.infinity)).height
    }
}

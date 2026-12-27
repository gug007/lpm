import XCTest
@testable import LpmMobile

/// Hide Whitespace: lines that only moved sideways show as unchanged.
final class DiffWhitespaceTests: XCTestCase {
    private let reindented = """
    diff --git a/a.ts b/a.ts
    --- a/a.ts
    +++ b/a.ts
    @@ -1,4 +1,5 @@
     if (paid) {
    -ship()
    -bill()
    +  ship()
    +  log()
    +  bill()
     }
    @@ -20,3 +21,3 @@ function done() {
     a
    -b
    +\tb
     c
    @@ -40,2 +41,2 @@
    -old
    +new
     z
    """

    private func shown(_ diff: String?) -> [String] {
        diff.map { ParsedDiff($0, ext: "").lines.filter { $0.kind != .hunk }.map { $0.kind.marker + $0.text } } ?? []
    }

    func testOnlyRealChangesStay() throws {
        let quiet = try XCTUnwrap(DiffWhitespace.hidden(reindented))
        XCTAssertEqual(shown(quiet), [" if (paid) {", "   ship()", "+  log()", "   bill()", " }", "-old", "+new", " z"])
        let parsed = ParsedDiff(quiet, ext: "")
        XCTAssertEqual((parsed.addedCount, parsed.removedCount).0, 2)
        // The hunk that's gone is part of the gap between its neighbors.
        XCTAssertEqual(parsed.lines.filter { $0.kind == .hunk }.compactMap(\.gap),
                       [DiffGap(place: .above, count: 0, start: 1), DiffGap(place: .between, count: 35, start: 5)])
        XCTAssertEqual(parsed.lines.last?.oldNumber, 41)
        XCTAssertEqual(parsed.lines.last?.newNumber, 42)
    }

    func testADiffWithoutThemIsLeftAlone() {
        XCTAssertNil(DiffWhitespace.hidden("@@ -1,2 +1,2 @@\n-a\n+b\n c"))
        XCTAssertNil(DiffWhitespace.hidden("@@ -0,0 +1,2 @@\n+a\n+ a"))
        XCTAssertNil(DiffWhitespace.hidden(""))
    }

    func testOneWithNothingElseHasNoLines() throws {
        let quiet = try XCTUnwrap(DiffWhitespace.hidden("@@ -1,2 +1,2 @@\n-a\n+ a\n c"))
        XCTAssertTrue(ParsedDiff(quiet, ext: "").blocks.isEmpty)
    }

    func testAHunkOpenedAroundStays() throws {
        let quiet = try XCTUnwrap(DiffWhitespace.hidden(reindented, opened: [18...21]))
        XCTAssertEqual(ParsedDiff(quiet, ext: "").lines.filter { $0.kind == .hunk }.count, 3)
    }
}

import XCTest
@testable import LpmMobile

/// The numbers a note on a pull request's line is sent with.
final class DiffLinesTests: XCTestCase {
    private func numbers(_ diff: String) -> [String] {
        ParsedDiff.parse(diff).filter { $0.kind != .hunk }
            .map { "\($0.oldNumber.map(String.init) ?? "-")|\($0.newNumber.map(String.init) ?? "-")|\($0.text)" }
    }

    func testTheFirstChangedLineIsWhereAFileOpens() {
        let at = { (lines: [String]) in ParsedDiff.firstChangedLine(lines.joined(separator: "\n")) }
        XCTAssertEqual(at(["@@ -79,4 +79,4 @@", " a", " b", "-old", "+new", " c"]), 81)
        XCTAssertEqual(at(["@@ -79,2 +79,3 @@", " a", " b", "+new"]), 81)
        XCTAssertEqual(at(["@@ -5,2 +5,3 @@", " a", "+b", " c", "@@ -90,1 +91,1 @@", "-x", "+y"]), 6)
        XCTAssertEqual(at(["@@ -0,0 +1,2 @@", "+a", "+b"]), 0)
        XCTAssertEqual(at(["@@", "-a", "+b"]), 0)
        XCTAssertEqual(at([""]), 0)
    }

    /// A removed SQL or Lua comment reads `--- …`, and an added `++ …` reads `+++ …`.
    func testCodeThatLooksLikeAFileHeaderKeepsItsLine() {
        XCTAssertEqual(
            numbers("@@ -4,4 +4,4 @@\n begin\n--- old comment\n+++ counter\n commit\n end"),
            ["4|4|begin", "5|-|-- old comment", "-|5|++ counter", "6|6|commit", "7|7|end"])
    }

    func testFileHeadersBetweenHunksAreLeftOut() {
        let two = "--- a/a.sql\n+++ b/a.sql\n@@ -1 +1 @@\n-a\n+b\n--- a/c.sql\n+++ b/c.sql\n@@ -8 +9 @@\n-c\n+d"
        XCTAssertEqual(numbers(two), ["1|-|a", "-|1|b", "8|-|c", "-|9|d"])
        XCTAssertEqual(numbers("diff --git a/x b/x\nindex 1..2 100644\n" + two), numbers(two))
    }

    func testAPromptKeepsCodeThatLooksLikeAFileHeader() {
        XCTAssertEqual(ParsedDiff.promptDiff("--- a/a.sql\n+++ b/a.sql\n@@ -1,2 +1 @@\n--- old comment\n a\n\\ No newline at end of file"),
                       "@@ -1,2 +1 @@\n--- old comment\n a")
    }
}

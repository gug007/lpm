import XCTest
@testable import LpmMobile

/// The desktop's conversation/diffFold.test.ts and the diffRows it reads.
final class ConversationDiffFoldTests: XCTestCase {
    /// Each entry as the desktop's test names it: "hunk", a line's text, or "⋯n".
    private func folded(_ lines: [String]) -> [String] {
        ConversationDiffFold.fold(ConversationDiffRow.parse(lines.joined(separator: "\n"))).map { entry in
            switch entry {
            case .fold(_, let lines): return "⋯\(lines.count)"
            case .row(let line):
                switch line.row {
                case .hunk: return "hunk"
                case .note(let text): return text
                case .code(_, let text, _, _): return text
                }
            }
        }
    }

    func testFoldsUnchangedLinesAwayFromAnyChange() {
        XCTAssertEqual(folded(["@@ -1,9 +1,9 @@", " a", " b", "-c", "+C", " d", " e", " f", " g", "-h", "+H", " i"]),
                       ["hunk", "a", "b", "c", "C", "d", "⋯2", "g", "h", "H", "i"])
    }

    func testLeavesFewerUnchangedLinesThanAFoldIsWorth() {
        XCTAssertEqual(folded(["@@ -1,4 +1,4 @@", "-a", "+A", " b", " c", "-d", "+D"]),
                       ["hunk", "a", "A", "b", "c", "d", "D"])
    }

    func testFoldsAHunksEdgesUpToTheLineBesideAChange() {
        XCTAssertEqual(folded(["@@ -1,7 +1,7 @@", " a", " b", " c", "-d", "+D", " e", " f", " g"]),
                       ["hunk", "⋯2", "c", "d", "D", "e", "⋯2"])
    }

    func testNumbersBothSidesAndLabelsHunks() {
        let rows = ConversationDiffRow.parse("diff --git a/x b/x\n@@ -36,3 +36,3 @@ export function Form\n a\n-b\n\\ No newline at end of file\n+B\n c\nwarning: CRLF")
        XCTAssertEqual(rows, [
            .hunk(line: 36, section: "export function Form"),
            .code(.ctx, text: "a", old: 36, new: 36),
            .code(.del, text: "b", old: 37, new: nil),
            .code(.add, text: "B", old: nil, new: 37),
            .code(.ctx, text: "c", old: 38, new: 38),
            .note("warning: CRLF"),
        ])
        XCTAssertEqual(ConversationDiffRow.hunkLabel(line: 36, section: "export function Form"),
                       "⋯ line 36 · export function Form")
        XCTAssertEqual(ConversationDiffRow.hunkLabel(line: 1, section: ""), "⋯ line 1")
    }

    func testMarksTheWordsThatChangedWithinALine() {
        let spans = ConversationDiffFold.changedSpans("title: API Keys", "title: Authentication")
        XCTAssertEqual(spans?.removed, 7..<15)
        XCTAssertEqual(spans?.added, 7..<21)
        XCTAssertNil(ConversationDiffFold.changedSpans("foo", "bar"))
        XCTAssertNil(ConversationDiffFold.changedSpans("same line", "same line"))
    }

    func testPairsEachRemovedLineWithTheOneAddedInItsPlace() {
        let rows = ConversationDiffRow.parse(["@@ -1,2 +1,2 @@", "-let a = 1;", "-let b = 2;", "+let a = 3;", "+const b = 2;"]
            .joined(separator: "\n"))
        let words = ConversationDiffFold.wordChanges(rows)
        XCTAssertEqual(words.keys.sorted(), [1, 2, 3, 4])
        XCTAssertEqual(words[1], 8..<9)
        XCTAssertEqual(words[3], 8..<9)
    }
}

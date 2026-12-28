import XCTest
@testable import LpmMobile

/// Output and diffs cut to an end (the desktop's conversation/cutPart.test.ts), what asks
/// for the whole, and which diffs offer Wrap (components/codeWrap.test.ts).
final class CutPartTests: XCTestCase {
    private func part(_ text: String, earlier: Int = 0, later: Int = 0) -> ConversationPart {
        ConversationPart(["label": "Output", "style": "code", "text": text, "earlier": earlier, "later": later])
    }

    func testReadsWithoutTheMarkWhereItWasCut() {
        XCTAssertEqual(part("…\nb\nc…", earlier: 4).held, "b\nc…")
        XCTAssertEqual(part("…tail", earlier: 4).held, "tail")
        XCTAssertEqual(part("+a\n+b\n…", later: 4).held, "+a\n+b")
        XCTAssertEqual(part("…whole…").held, "…whole…")
    }

    func testSaysHowMuchIsMissingAndWhereFrom() {
        XCTAssertEqual(part("…", earlier: 28900).missing, "28,900 earlier characters aren't shown")
        XCTAssertEqual(part("…", later: 1).missing, "1 more character isn't shown")
        XCTAssertNil(part("a").missing)
    }

    func testCopyCommandTakesWhatTheStepRan() {
        let ran = ConversationPart(label: "Command", style: .code, text: "cd app && npm test")
        XCTAssertEqual([ran, part("ok")].command, ran)
        XCTAssertNil([part("ok")].command)
    }

    func testAsksForTheWholeOnlyWhenAskedTo() throws {
        func frame(_ whole: Bool) throws -> [String: Any] {
            let text = Wire.conversationDetail(id: "t", project: "api", item: "e", whole: whole, reqId: "r")
            return try XCTUnwrap(JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any])
        }
        XCTAssertEqual(try frame(true)["whole"] as? Bool, true)
        XCTAssertNil(try frame(false)["whole"])
    }

    func testOffersWrapForADiffByItsCodeNotItsSignsOrHunks() {
        func line(_ length: Int) -> String { String(repeating: "x", count: length) }
        XCTAssertFalse(MarkdownCodeInfo.diffOffersWrap("@@ -1 +1 @@ \(line(60))\n-a\n+\(line(40))\n \(line(40))"))
        XCTAssertTrue(MarkdownCodeInfo.diffOffersWrap("@@ -1 +1 @@\n-a\n+\(line(41))"))
    }
}

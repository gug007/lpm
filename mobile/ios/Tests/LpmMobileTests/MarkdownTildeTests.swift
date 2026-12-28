import XCTest
@testable import LpmMobile

final class MarkdownTildeTests: XCTestCase {
    private func words(_ text: String) -> String { String(MarkdownInline.render(text).characters) }

    private func crossedOut(_ text: String) -> [String] {
        let shown = MarkdownInline.render(text)
        return shown.runs.filter { $0.inlinePresentationIntent?.contains(.strikethrough) == true }
            .map { String(shown[$0.range].characters) }
    }

    func testALoneTildeStaysAsWritten() {
        for said in ["It takes 5~10 min and uses 20~30 MB.", "빌드는 2~3분, 테스트는 4~5분 걸립니다.",
                     "約1~2日、テストは3~4日です。", "Copy ~/a to ~/b"] {
            XCTAssertEqual(words(said), said)
            XCTAssertEqual(crossedOut(said), [])
            XCTAssertEqual(MarkdownProse.plain(said), said)
            XCTAssertEqual(MarkdownFollowUps.plain(said), said)
        }
    }

    func testTwoTildesStillCrossOut() {
        XCTAssertEqual(words("Was ~~5~10 min~~, now `a ~ b` and 2~3 or \\~4"), "Was 5~10 min, now a ~ b and 2~3 or ~4")
        XCTAssertEqual(crossedOut("Was ~~5~10 min~~, now 2~3 and 4~5").joined(), "5~10 min")
    }

    func testAnAddressKeepsItsTilde() {
        let shown = MarkdownInline.render("[Notes](https://a.co/~ann) and https://a.co/~bob, 1~2")
        XCTAssertEqual(shown.runs.compactMap { $0.link?.absoluteString }, ["https://a.co/~ann", "https://a.co/~bob"])
        XCTAssertEqual(words("https://a.co/~bob, 1~2"), "https://a.co/~bob, 1~2")
    }
}

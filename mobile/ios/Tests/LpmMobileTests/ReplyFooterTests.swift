import XCTest
@testable import LpmMobile

/// The desktop's conversation/replyFooter.test.ts.
final class ReplyFooterTests: XCTestCase {
    func testShowsEverythingButTokensAndCostByDefault() {
        let footer = ReplyFooter()
        XCTAssertEqual(ReplyFooterItem.allCases.filter { !footer.shows($0) }, [.tokens, .cost])
        XCTAssertTrue(footer.isDefault)
        XCTAssertEqual(footer.raw, "")
    }

    func testKeepsOnlyKnownItemsThatDifferFromTheirDefault() {
        let footer = ReplyFooter(raw: #"{"copy":true,"tokens":true,"time":false,"share":false}"#)
        XCTAssertEqual(footer.raw, #"{"time":false,"tokens":true}"#)
        XCTAssertTrue(ReplyFooter(raw: "not json").isDefault)
    }

    func testDropsAChoiceTurnedBackToItsDefault() {
        let off = ReplyFooter().with(.model, shown: false)
        XCTAssertFalse(off.shows(.model))
        XCTAssertEqual(off.raw, #"{"model":false}"#)
        XCTAssertTrue(off.with(.model, shown: true).isDefault)
    }

    func testTagsEachDetailWithItsItem() {
        let meta = ConversationReplyMeta(turn: ConversationTurnStats(["model": "claude-opus-5-5", "effort": "xhigh"]), at: nil)
        XCTAssertEqual(meta.tagged(provider: "claude").map(\.item), [.model, .effort])
    }
}

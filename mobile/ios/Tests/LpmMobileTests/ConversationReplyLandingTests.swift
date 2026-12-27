import XCTest
@testable import LpmMobile

/// Which reply lands on its first line as its turn ends (the desktop's
/// useConversationScroll.test.tsx); whether it does is the reader's place in the list.
@MainActor
final class ConversationReplyLandingTests: XCTestCase {
    func testLandsTheReplyThatEndsATurn() {
        let landing = ConversationReplyLanding()
        XCTAssertNil(landing.read(last: "w1", reply: nil, live: true, loaded: true))
        XCTAssertNil(landing.read(last: "a1", reply: "a1", live: true, loaded: true), "still being written")
        XCTAssertEqual(landing.read(last: "a1", reply: "a1", live: false, loaded: true), "a1")
        XCTAssertEqual(landing.read(last: "a1", reply: "a1", live: false, loaded: true), "a1", "once: it doesn't change")
        XCTAssertEqual(landing.read(last: "p2", reply: nil, live: true, loaded: true), "a1")
        XCTAssertEqual(landing.read(last: "a2", reply: "a2", live: false, loaded: true), "a2")
    }

    func testOpensAFinishedChatAtItsEnd() {
        let landing = ConversationReplyLanding()
        XCTAssertNil(landing.read(last: nil, reply: nil, live: false, loaded: false))
        XCTAssertNil(landing.read(last: "a1", reply: "a1", live: false, loaded: true))
        XCTAssertNil(landing.read(last: "a1", reply: "a1", live: false, loaded: true))
    }

    func testLandsNothingForATurnThatEndsWithoutAReply() {
        let landing = ConversationReplyLanding()
        XCTAssertNil(landing.read(last: "w1", reply: nil, live: true, loaded: true))
        XCTAssertNil(landing.read(last: "n1", reply: nil, live: false, loaded: true))
    }
}

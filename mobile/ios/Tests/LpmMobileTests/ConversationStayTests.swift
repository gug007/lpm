import XCTest
@testable import LpmMobile

final class ConversationStayTests: XCTestCase {
    private func prompt(stay: Bool, failed: Bool = false) -> PendingPrompt {
        PendingPrompt(text: "go", queued: false, stay: stay, failed: failed)
    }

    func testAPromptSentWithoutScrollingKeepsTheTurnGoingOnOpenAndSaysItWent() {
        var stay = ConversationStay()
        let sent = prompt(stay: true)
        stay.read([], [sent], live: "p")
        XCTAssertTrue(stay.on)
        XCTAssertEqual(stay.turns, ["p"])
        XCTAssertEqual(stay.note([sent]), .sent)
        stay.told()
        XCTAssertNil(stay.note([sent]))
        XCTAssertTrue(stay.on)
        stay.end()
        XCTAssertEqual(stay, ConversationStay())
    }

    func testOneThatNeverReachedTheAgentSaysSoUntilItIsPutAway() {
        var stay = ConversationStay()
        let lost = prompt(stay: true, failed: true)
        stay.read([], [lost], live: nil)
        XCTAssertEqual(stay.note([lost]), .failed)
        stay.told()
        XCTAssertEqual(stay.note([lost]), .failed)
        XCTAssertNil(stay.note([]))
        XCTAssertNil(stay.note([prompt(stay: false, failed: true)]))
    }

    func testOnlyANewPromptSentThatWayCounts() {
        var stay = ConversationStay()
        let kept = prompt(stay: true)
        stay.read([], [prompt(stay: false)], live: "p")
        stay.read([kept, prompt(stay: true)], [kept], live: "p")
        XCTAssertEqual(stay, ConversationStay())
    }
}

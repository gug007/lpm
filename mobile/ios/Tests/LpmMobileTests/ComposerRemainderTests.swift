import XCTest
@testable import LpmMobile

/// The desktop's composerRemainder.test.ts, and the message box that keeps what's left.
@MainActor
final class ComposerRemainderTests: XCTestCase {
    func testNothingIsLeftOfWhatWasSent() {
        XCTAssertEqual(unsentRemainder(sent: "fix the layout", now: "fix the layout"), "")
        XCTAssertEqual(unsentRemainder(sent: "fix the layout ", now: "fix the layout"), "")
        XCTAssertEqual(unsentRemainder(sent: "fix the layout", now: ""), "")
    }

    func testWhatWasWrittenAfterItStays() {
        XCTAssertEqual(unsentRemainder(sent: "fix this ", now: "fix this Then the header"), "Then the header")
        XCTAssertEqual(unsentRemainder(sent: "fix this", now: "fix this\nand that\n  too"), "and that\n  too")
        XCTAssertEqual(unsentRemainder(sent: "", now: "a new one"), "a new one")
    }

    func testAMessageChangedElsewhereStaysWhole() {
        XCTAssertEqual(unsentRemainder(sent: "fix the layout", now: "fix the old layout"), "fix the old layout")
    }

    func testTheMessageBoxKeepsWhatWasTypedMeanwhile() {
        let store = ComposerStore(termId: "t", project: "p", label: "Claude", model: AppModel())
        store.text = "Make it green"
        let sent = SentDraft(store.activeTab)
        store.text = "Make it green Then round the corners"
        store.afterSend(sent)
        XCTAssertEqual(store.text, "Then round the corners")
        store.afterSend(SentDraft(store.activeTab))
        XCTAssertEqual(store.text, "")
    }

    func testALetterTypedBeforeTheFieldRedrawsBringsNothingBack() {
        let store = ComposerStore(termId: "t", project: "p", label: "Claude", model: AppModel())
        let field = store.textBinding
        field.wrappedValue = "Make it green"
        let sent = SentDraft(store.activeTab)
        field.wrappedValue = "Make it green Th"
        store.afterSend(sent)
        field.wrappedValue = "Make it green The"
        XCTAssertEqual(store.text, "The")
        field.wrappedValue = "Then"
        XCTAssertEqual(store.text, "Then")
        field.wrappedValue = "Make it green Then"
        XCTAssertEqual(store.text, "Make it green Then", "the field has caught up, so this was typed")
    }

    func testASentTabLeftBehindCloses() {
        let store = ComposerStore(termId: "t", project: "p", label: "Claude", model: AppModel())
        store.text = "Make it green"
        let sent = SentDraft(store.activeTab)
        store.newTab()
        store.text = "Another prompt"
        store.afterSend(sent)
        XCTAssertEqual(store.tabs.count, 1)
        XCTAssertEqual(store.text, "Another prompt")
    }
}

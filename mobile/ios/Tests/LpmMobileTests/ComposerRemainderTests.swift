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

    func testWordsTypedWhileASkillIsWorkedOutStay() {
        let store = ComposerStore(termId: "t", project: "p", label: "Claude", model: AppModel())
        store.text = "/fix-ticket ABC-1"
        let run = SentDraft(store.activeTab)
        store.text = "/fix-ticket ABC-1 then run the tests"
        var sent = ""
        store.workedOut(run, as: "Fix ticket ABC-1") {
            sent = store.text
            store.afterSend()
        }
        XCTAssertEqual(sent, "Fix ticket ABC-1")
        XCTAssertEqual(store.text, "then run the tests")
    }

    func testWordsTypedStayAfterAPromptThatDidNotGo() {
        let store = ComposerStore(termId: "t", project: "p", label: "Claude", model: AppModel())
        store.text = "/fix-ticket"
        let run = SentDraft(store.activeTab)
        store.text = "/fix-ticket and run the tests"
        store.workedOut(run, as: "Fix ticket {{ticket}}") {}
        XCTAssertEqual(store.text, "Fix ticket {{ticket}} and run the tests")
    }

    func testASkillWorkedOutGoesFromItsOwnTab() {
        let store = ComposerStore(termId: "t", project: "p", label: "Claude", model: AppModel())
        store.text = "/fix-ticket ABC-1"
        let run = SentDraft(store.activeTab)
        store.newTab()
        store.text = "Another prompt"
        store.workedOut(run, as: "Fix ticket ABC-1") { store.afterSend() }
        XCTAssertEqual(store.tabs.map(\.text), ["Another prompt"])
    }
}

import XCTest
@testable import LpmMobile

/// Undo of a closed prompt, and what the message box says about paths and answers.
@MainActor
final class ComposerClosedTests: XCTestCase {
    private func store() -> ComposerStore {
        ComposerStore(termId: "t", project: "p", label: "Claude", model: AppModel())
    }

    func testAClosedPromptComesBackInItsPlaceWithWhatItHeld() throws {
        let store = store()
        store.text = "a"
        let file = Attachment(kind: .file, filename: "log.txt", mime: "text/plain", thumbnail: nil)
        store.tabs[0].attachments = [file]
        store.newTab()
        store.text = "b"
        let toast = try XCTUnwrap(store.closePrompt(0))
        XCTAssertEqual(toast.text, "Prompt closed")
        XCTAssertEqual(toast.detail, "“a”")
        XCTAssertEqual(store.tabs.map(\.text), ["b"])
        store.updateAttachment(file.id) { $0.status = .uploaded("/tmp/log.txt") }
        store.reopenPrompt(try XCTUnwrap(toast.reopens))
        store.forgetClosed(except: nil)
        XCTAssertEqual(store.tabs.map(\.text), ["a", "b"])
        XCTAssertEqual(store.activeIndex, 0)
        XCTAssertEqual(store.attachments.map(\.macPath), ["/tmp/log.txt"])
    }

    func testAnEmptyPromptClosesWithoutAWord() {
        let store = store()
        store.newTab()
        XCTAssertNil(store.closePrompt(0))
        XCTAssertEqual(store.tabs.count, 1)
    }

    func testAPathRowNamesTheFileBeforeItsFolder() {
        XCTAssertEqual(MentionPathName.parts("app/checkout/card.tsx").name, "card.tsx")
        XCTAssertEqual(MentionPathName.parts("app/checkout/card.tsx").folder, "app/checkout")
        XCTAssertEqual(MentionPathName.parts("src/ui/").name, "ui/")
        XCTAssertEqual(MentionPathName.parts("README.md").folder, "")
    }

    func testAnAnswerRowSaysWhatItAnsweredNotItsHeading() {
        XCTAssertEqual(AnswerPreview.of("## Summary\n\n- **Fixed** the [cart](a.ts)\n- Ran `npm test`"),
                       "Fixed the cart Ran npm test")
        XCTAssertEqual(AnswerPreview.of("**Done**\n\nThe tests pass."), "The tests pass.")
        XCTAssertEqual(AnswerPreview.of("# Only a heading"), "Only a heading")
    }
}

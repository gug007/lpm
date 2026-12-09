import XCTest
@testable import LpmMobile

/// The desktop's src/conversation/pinnedPrompt.test.ts and ConversationPinnedPrompt.test.tsx.
final class ConversationPinnedPromptTests: XCTestCase {
    private func prompt(_ id: String) -> ConversationRow {
        .item(ConversationItem(["id": id, "kind": "prompt", "text": "Ask \(id)"])!)
    }

    private func reply(_ id: String) -> ConversationRow {
        .item(ConversationItem(["id": id, "kind": "text", "text": "Said \(id)"])!)
    }

    private lazy var rows = [prompt("p1"), reply("r1"), reply("r2"), prompt("p2"), reply("r3")]

    func testPinsNothingWhileTheTopRowIsTheFirstOrAPrompt() {
        XCTAssertNil(ConversationPinnedPrompt.prompt(rows, top: nil))
        XCTAssertNil(ConversationPinnedPrompt.prompt(rows, top: "p1"))
        // Going back to a pinned prompt brings it to the top: the one before doesn't pin.
        XCTAssertNil(ConversationPinnedPrompt.prompt(rows, top: "p2"))
    }

    func testPinsThePromptOfTheTurnAtTheTop() {
        XCTAssertEqual(ConversationPinnedPrompt.prompt(rows, top: "r2")?.text, "Ask p1")
        XCTAssertEqual(ConversationPinnedPrompt.prompt(rows, top: "r3")?.row, "p2")
        XCTAssertNil(ConversationPinnedPrompt.prompt(rows, top: "gone"))
    }

    func testSaysAPromptsOwnWordsOnOneLine() {
        XCTAssertEqual(ConversationPinnedPrompt.said("> The handler throws\n\nFix it and\nadd a test"),
                       "Fix it and add a test")
        XCTAssertEqual(ConversationPinnedPrompt.said("> Only a quote"), "> Only a quote")
    }
}

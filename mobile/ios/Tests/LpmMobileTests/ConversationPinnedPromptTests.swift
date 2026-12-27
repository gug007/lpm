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

    private func line(_ top: String?, always: Bool = false, passed: Bool = false) -> ConversationPromptLine? {
        ConversationPromptLine.of(rows, top: top, always: always, passed: passed)
    }

    func testShowsNothingWhileTheFirstPromptIsTheTopRow() {
        XCTAssertNil(line(nil))
        XCTAssertNil(line("p1"))
        XCTAssertNil(line("gone"))
        XCTAssertNil(ConversationPromptLine.of([reply("r1")], top: "r1", always: true))
    }

    func testShowsThePromptOfTheTurnAtTheTopAlsoOnceItsBroughtThere() {
        XCTAssertEqual(line("r2")?.prompt.text, "Ask p1")
        XCTAssertEqual(line("p2")?.prompt.row, "p2")
        XCTAssertEqual(line("r3")?.prompt.row, "p2")
    }

    func testIsThereFromTheStartWithPinsToHold() {
        XCTAssertEqual(line(nil, always: true)?.prompt.row, "p1")
        XCTAssertEqual(line("p1", always: true)?.prompt.row, "p1")
        XCTAssertNil(line("p1", always: true)?.before)
    }

    func testStepsPastAFirstPromptWithOnlyItsDayOverIt() {
        XCTAssertEqual(line(nil, always: true)?.after, "p2")
        let dated = [ConversationRow.day(Date(), first: "p1")] + rows
        XCTAssertEqual(ConversationPromptLine.of(dated, top: dated[0].id, always: true)?.after, "p2")
        XCTAssertEqual(ConversationPromptLine.of([reply("r0")] + rows, top: "r0", always: true)?.after, "p1")
    }

    func testStepsBackToTheTurnsOwnPromptFirstThenToTheOneBefore() {
        XCTAssertEqual(line("r3")?.before, "p2")
        XCTAssertEqual(line("p2")?.before, "p1")
        XCTAssertEqual(line("p2", passed: true)?.before, "p2")
    }

    func testStepsOnToTheNextPromptUntilTheLastOne() {
        XCTAssertEqual(line("r1")?.after, "p2")
        XCTAssertNil(line("r3")?.after)
        XCTAssertEqual(line("r3")?.several, true)
        XCTAssertEqual(ConversationPromptLine.of([prompt("p1"), reply("r1")], top: "r1")?.several, false)
    }

    func testSaysAPromptsOwnWordsOnOneLine() {
        XCTAssertEqual(ConversationPinnedPrompt.said("> The handler throws\n\nFix it and\nadd a test"),
                       "Fix it and add a test")
        XCTAssertEqual(ConversationPinnedPrompt.said("> Only a quote"), "> Only a quote")
        XCTAssertEqual(ConversationPinnedPrompt.said("[Image #1] like\nthis"), "like this")
        XCTAssertEqual(ConversationPinnedPrompt.said("[Image #1] [Image #2]"), "Image")
    }

    func testListsEveryPromptInItsOrder() {
        XCTAssertEqual(ConversationPromptLine.all(rows).map(\.row), ["p1", "p2"])
        XCTAssertEqual(ConversationPromptLine.all([reply("r1")]), [])
    }

    /// The desktop's conversation/promptLabel.test.ts.
    func testFindsThePromptsThatHoldEveryWordTypedInTheirOrder() {
        let prompts = ["Fix the Queue", "Add a test for the queue", "Ship it"]
            .map { ConversationPromptLine.Prompt(row: $0, text: $0, at: nil) }
        func found(_ query: String) -> [String] { ConversationPromptLine.having(query, in: prompts).map(\.text) }
        XCTAssertEqual(found("queue"), ["Fix the Queue", "Add a test for the queue"])
        XCTAssertEqual(found("queue  test"), ["Add a test for the queue"])
        XCTAssertEqual(found(" ").count, 3)
        XCTAssertEqual(found("nothing"), [])
    }
}

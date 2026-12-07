import XCTest
@testable import LpmMobile

/// The desktop's conversation/stepLines.test.ts.
final class ConversationStepLinesTests: XCTestCase {
    private func item(_ id: String, _ what: String = "run") -> ConversationItem {
        ConversationItem(["id": id, "kind": "tool", "what": what, "state": "done",
                          "verb": what == "think" ? "Thought for 24s" : "Ran"])!
    }

    private func tool(_ id: String, _ what: String = "run") -> ConversationStep { .tool(item(id, what)) }

    private func commands(_ id: String) -> ConversationStep { .commands([item("\(id)a"), item("\(id)b")]) }

    private func shape(_ steps: [ConversationStep]) -> [[String?]] {
        stepLines(steps).map { [$0.step.id, $0.thought?.id] }
    }

    func testPutsAThoughtOnTheLineOfTheStepItLedTo() {
        XCTAssertEqual(shape([tool("t", "think"), commands("c")]), [["commands:ca", "t"]])
    }

    func testPutsAThoughtThatEndsTheRunOnTheStepBeforeIt() {
        XCTAssertEqual(shape([tool("r"), tool("t", "think")]), [["r", "t"]])
    }

    func testKeepsAThoughtWithWordsOnItsOwnLineForItsFirstSentence() {
        let worded = ConversationItem(["id": "t", "kind": "tool", "what": "think", "state": "done",
                                       "verb": "Thought for 24s", "thinking": "Check the queue first."])!
        XCTAssertEqual(shape([.tool(worded), commands("c")]), [["t", nil], ["commands:ca", nil]])
    }

    func testKeepsAThoughtAloneOnItsLineWhenTheresNoStepToJoin() {
        XCTAssertEqual(shape([tool("t", "think")]), [["t", nil]])
    }

    func testGivesAStepOneThoughtAtMost() {
        XCTAssertEqual(shape([tool("a", "think"), tool("r"), tool("b", "think")]), [["r", "a"], ["b", nil]])
        XCTAssertEqual(shape([tool("a", "think"), tool("b", "think"), tool("r")]), [["a", nil], ["r", "b"]])
    }

    func testLeavesStepsWithoutThoughtsAsTheyAre() {
        XCTAssertEqual(shape([tool("r"), commands("c")]), [["r", nil], ["commands:ca", nil]])
    }

    func testReadsTheTimeOffAThoughtsVerb() {
        XCTAssertEqual(thoughtTime("Thought for 24s"), "24s")
        XCTAssertEqual(thoughtTime("Thought for 2m 6s"), "2m 6s")
        XCTAssertNil(thoughtTime("Thought"))
    }

    private let words = ConversationRow.item(ConversationItem(["id": "w", "kind": "text", "text": "Checking the build."])!)
    private var steps: ConversationRow { .steps([tool("r")]) }

    func testKeepsStepsRightUnderTheWordsThatCalledThemInTheCompactChatOnly() {
        XCTAssertTrue(hugsWords(words, steps))
        XCTAssertEqual(spaceAbove(words, steps, compact: true), 2)
        XCTAssertEqual(spaceAbove(words, steps, compact: false), conversationRowGap)
    }

    func testKeepsStepsUnderAReplyCloseToo() {
        guard case .item(let text) = words else { return XCTFail() }
        XCTAssertEqual(spaceAbove(.reply(text, lead: []), steps, compact: true), 2)
    }

    func testLeavesMoreRoomAboveThePromptThatStartsTheNextTurn() {
        let prompt = ConversationRow.item(ConversationItem(["id": "p", "kind": "prompt", "text": "Ship it"])!)
        XCTAssertEqual(spaceAbove(words, prompt, compact: false), 28)
        XCTAssertEqual(spaceAbove(words, prompt, compact: true), 28)
        XCTAssertEqual(spaceAbove(.day(Date(), first: "p"), prompt, compact: false), conversationRowGap)
        XCTAssertEqual(spaceAbove(nil, prompt, compact: false), conversationRowGap)
    }

    func testSpacesEverythingElseAsBefore() {
        XCTAssertFalse(hugsWords(steps, words))
        XCTAssertEqual(spaceAbove(steps, words, compact: true), conversationRowGap)
        XCTAssertEqual(spaceAbove(nil, steps, compact: true), conversationRowGap)
        XCTAssertEqual(conversationRowGap, 14)
    }
}

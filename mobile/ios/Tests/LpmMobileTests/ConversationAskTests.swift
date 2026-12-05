import XCTest
@testable import LpmMobile

/// The desktop's src/conversation/ask.test.ts, on the phone's ask.
final class ConversationAskTests: XCTestCase {
    private func tool(_ id: String, state: String = "running", what: String = "edit",
                      verb: String = "Editing") -> ConversationItem {
        ConversationItem(["id": id, "kind": "tool", "what": what, "verb": verb, "subject": "deploy.yml",
                          "state": state])!
    }

    private func prompt(_ id: String) -> ConversationItem {
        ConversationItem(["id": id, "kind": "prompt", "text": id])!
    }

    func testTheWaitingStepIsTheLiveTurnsNewestRunningCall() {
        let items = [prompt("p"), tool("a"), tool("b", state: "done"), tool("c"), tool("d", state: "done")]
        XCTAssertEqual(ConversationAsk.waitingStep(items)?.id, "c")
        XCTAssertNil(ConversationAsk.waitingStep([tool("a"), prompt("p"), tool("b", state: "done")]))
    }

    func testTheCardsStepIsNoneForTheAgentsOwnQuestion() {
        let asking = tool("q", what: "other", verb: "Asking")
        XCTAssertEqual(ConversationAsk.askedStep([prompt("p"), tool("a")])?.id, "a")
        XCTAssertNil(ConversationAsk.askedStep([prompt("p"), tool("a", state: "done"), asking]))
    }

    func testTheTitleNamesWhatTheStepWantsAndItsTarget() {
        XCTAssertEqual(ConversationAsk.title(agent: "Claude", tool: tool("a").tool), "Claude wants to edit deploy.yml")
        XCTAssertEqual(ConversationAsk.title(agent: "Codex", tool: tool("a", what: "run", verb: "Running").tool),
                       "Codex wants to run a command")
        XCTAssertNil(ConversationAsk.title(agent: "Claude", tool: tool("a", what: "other", verb: "Asking").tool))
        XCTAssertNil(ConversationAsk.title(agent: "Claude", tool: nil))
    }

    func testCountsADiffsAddedAndRemovedLines() {
        let parts = [ConversationPart(["label": "File", "style": "code", "text": "a.ts"]),
                     ConversationPart(["style": "diff", "text": "@@ -3,1 +3,2 @@\n-a\n+b\n+c"])]
        let counts = ConversationAsk.counts(parts)
        XCTAssertEqual(counts?.added, 2)
        XCTAssertEqual(counts?.removed, 1)
        XCTAssertNil(ConversationAsk.counts([]))
    }

    private func option(_ label: String, typed: Bool = false) -> AgentDialogOption {
        AgentDialogOption(key: "1", label: label, description: "", typed: typed)
    }

    func testTheAgentsRecommendationComesOffTheLabel() {
        let picked = ConversationAsk.optionText(option("Yes, hide it elsewhere (Recommended)"))
        XCTAssertEqual(picked.label, "Yes, hide it elsewhere")
        XCTAssertTrue(picked.recommended)
        XCTAssertFalse(ConversationAsk.optionText(option("Show it everywhere")).recommended)
        let bare = ConversationAsk.optionText(option("(Recommended)"))
        XCTAssertEqual(bare.label, "(Recommended)")
        XCTAssertFalse(bare.recommended)
    }

    func testTheCLIsFreeTextOptionReadsAsAChoice() {
        XCTAssertEqual(ConversationAsk.optionText(option("Type something.", typed: true)).label, "Something else")
        XCTAssertEqual(ConversationAsk.optionText(option("Chat about this", typed: true)).label, "Chat about this")
        XCTAssertEqual(ConversationAsk.optionText(option("Type something.")).label, "Type something.")
    }

    func testAPickManyQuestionCarriesItsBoxesAndSubmit() {
        let dialog = AgentDialog([
            "id": "0123456789abcdef", "question": "Which colors do you like?",
            "options": [["key": "1", "label": "Red", "checked": false],
                        ["key": "2", "label": "Green", "checked": true],
                        ["key": "3", "label": "Type something", "typed": true, "checked": false],
                        ["key": "4", "label": "Chat about this", "typed": true]],
            "submit": ["key": "\t", "label": "Submit"],
        ])!
        XCTAssertEqual(dialog.options.map(\.checked), [false, true, false, nil])
        XCTAssertEqual(dialog.options.map(\.toggles), [true, true, false, false])
        XCTAssertEqual(dialog.submit?.label, "Submit")
        XCTAssertEqual(dialog.submit?.key, "\t")
        let older = AgentDialog(["id": "0123456789abcdef", "options": [["key": "1"], ["key": "2"]]])!
        XCTAssertNil(older.submit)
        XCTAssertFalse(older.options.contains(where: \.toggles))
    }
}

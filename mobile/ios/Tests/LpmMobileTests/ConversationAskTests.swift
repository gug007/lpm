import XCTest
@testable import LpmMobile

/// The desktop's src/conversation/ask.test.ts, on the phone's ask.
final class ConversationAskTests: XCTestCase {
    private func tool(_ id: String, state: String = "running", what: String = "edit", verb: String = "Editing",
                      subject: String = "deploy.yml", with more: [String: Any] = [:]) -> ConversationItem {
        ConversationItem(["id": id, "kind": "tool", "what": what, "verb": verb, "subject": subject,
                          "state": state].merging(more) { $1 })!
    }

    private func run(_ id: String, _ command: String, words: String? = nil) -> ConversationItem {
        tool(id, what: "run", verb: "Running", subject: words ?? command, with: ["command": command])
    }

    private func asks(_ question: String, _ details: String..., notice: Bool = false) -> AgentDialog {
        AgentDialog(id: "d", question: question, details: details, options: [], notice: notice)
    }

    private func prompt(_ id: String) -> ConversationItem {
        ConversationItem(["id": id, "kind": "prompt", "text": id])!
    }

    func testTheWaitingStepIsTheLiveTurnsNewestRunningCall() {
        let items = [prompt("p"), tool("a"), tool("b", state: "done"), tool("c"), tool("d", state: "done")]
        XCTAssertEqual(ConversationAsk.waitingStep(items)?.id, "c")
        XCTAssertNil(ConversationAsk.waitingStep([tool("a"), prompt("p"), tool("b", state: "done")]))
    }

    func testTheQuestionTheAgentWaitsOnIsNoStepUntilItsAnswered() {
        let question = tool("q", what: "other", verb: "Asking", subject: "Which one?")
        XCTAssertEqual(ConversationAsk.withoutQuestion([prompt("p"), tool("a"), question]).map(\.id), ["p", "a"])
        let past = [prompt("p"), question, prompt("n"), tool("r", state: "done", what: "other", verb: "Asked")]
        XCTAssertEqual(ConversationAsk.withoutQuestion(past), past)
    }

    func testTheCardsStepIsTheCallTheQuestionNamesOfSeveralAtOnce() {
        let steps = ConversationAsk.askedSteps([prompt("p"), run("a", "rm -rf build-a", words: "Remove build a"),
                                                run("b", "rm -rf build-b", words: "Remove build b")])
        XCTAssertEqual(steps.map(\.id), ["a", "b"])
        let asked = { ConversationAsk.stepAsked(steps, self.asks("Do you want to proceed?", $0))?.id }
        XCTAssertEqual(asked("rm -rf build-a"), "a")
        XCTAssertEqual(asked("rm -rf build-b"), "b")
        XCTAssertNil(asked("Tool use"))
    }

    func testFindsACommandTheScreenWrappedAndAFileByItsName() {
        let long = "npm run build -- --filter=" + String(repeating: "x", count: 80)
        XCTAssertEqual(ConversationAsk.stepAsked([run("a", "echo one"), run("b", long)],
                                                 asks("Do you want to proceed?", String(long.prefix(50)),
                                                      String(long.dropFirst(50))))?.id, "b")
        let edits = [tool("e", subject: "cart", with: ["path": "/repo/src/cart.js"]),
                     tool("f", subject: "readme", with: ["path": "/repo/README.md"])]
        XCTAssertEqual(ConversationAsk.stepAsked(edits, asks("Do you want to make this edit to cart.js?"))?.id, "e")
    }

    func testTheCardsStepIsTheOnlyCallRunningWhenTheQuestionNamesNone() {
        let mcp = tool("m", what: "other", verb: "Using", subject: "ask_color")
        let ask = asks("Do you want to proceed?", "asker — Ask Color Tool: (MCP)")
        XCTAssertEqual(ConversationAsk.stepAsked([mcp], ask)?.id, "m")
        XCTAssertNil(ConversationAsk.stepAsked([mcp, run("a", "echo one")], ask))
        XCTAssertNil(ConversationAsk.stepAsked([mcp], asks("Auto mode is off", notice: true)))
    }

    func testTheCardsStepIsNoneForWhatAHelperAsksWhateverTheAgentItselfIsRunning() {
        let create = asks("Do you want to create prices.js?", "Create file · from the general-purpose agent", "src/prices.js")
        XCTAssertNil(ConversationAsk.stepAsked([run("a", "sleep 45")], create))
        let build = asks("Do you want to proceed?", "Bash command · from the code-reviewer agent", "npm run build -- --all")
        XCTAssertNil(ConversationAsk.stepAsked([run("b", "npm run build")], build))
    }

    func testTheCardsStepIsNeverACommandOrAFileTheQuestionDoesntName() {
        XCTAssertNil(ConversationAsk.stepAsked([run("a", "sleep 45")], asks("Do you want to create prices.js?")))
        XCTAssertNil(ConversationAsk.stepAsked([run("a", "sleep 45")], asks("Do you want to proceed?", "Tool use", "save_note")))
        let search = tool("s", what: "read", verb: "Searching", subject: "total")
        let edit = tool("e", subject: "cart.js", with: ["path": "/repo/src/cart.js"])
        let change = asks("Do you want to make this edit to cart.js?", "Edit file", "src/cart.js", "1 +  return total;")
        XCTAssertEqual(ConversationAsk.stepAsked([search, edit], change)?.id, "e")
        XCTAssertNil(ConversationAsk.stepAsked([search], change))
    }

    func testTheCardsStepIsTheClosestOfSeveralAlikeNotTheFirst() {
        let pages = [tool("a", what: "read", verb: "Fetching", subject: "https://example.com/docs"),
                     tool("b", what: "read", verb: "Fetching", subject: "https://example.com/docs/private")]
        let asked = { ConversationAsk.stepAsked(pages, self.asks("Do you want to allow Claude to fetch this content?", $0))?.id }
        XCTAssertEqual(asked("url: https://example.com/docs/private"), "b")
        XCTAssertEqual(asked("url: https://example.com/docs"), "a")
        let start = "cd /repo/packages/" + String(repeating: "storefront-", count: 6) + " && npm run "
        XCTAssertEqual(ConversationAsk.stepAsked([run("a", start + "lint"), run("b", start + "publish")],
                                                 asks("Do you want to proceed?", start + "publish"))?.id, "b")
    }

    func testKnowsALongCommandByItsEndOnceItsStartIsFoldedAway() {
        let long = "node -e \"" + String(repeating: "console.log(1);", count: 20) + "\" && npm run publish -- --tag=" + String(repeating: "x", count: 50)
        var folded = asks("Do you want to proceed?", String(long.suffix(90)))
        folded.folded = 12
        XCTAssertEqual(ConversationAsk.stepAsked([run("a", long)], folded)?.id, "a")
    }

    func testTheCardsStepIsNoneForTheAgentsOwnQuestionOrASubagent() {
        let asking = tool("q", what: "other", verb: "Asking", subject: "Which date format?")
        XCTAssertNil(ConversationAsk.stepAsked(ConversationAsk.askedSteps([prompt("p"), asking]),
                                               asks("Which date format?")))
        let sent = tool("s", what: "other", verb: "Running agent", with: ["agent": [String: Any]()])
        XCTAssertTrue(ConversationAsk.askedSteps([tool("z"), prompt("p"), sent]).isEmpty)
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

    @MainActor
    func testVoiceOverReadsWhatAnAnswerMeans() {
        let red = AgentDialogOption(key: "1", label: "Red (Recommended)", description: "Bold and loud", typed: false,
                                    selected: true)
        let row = AgentAskOption(option: red, meaning: "Bold and loud", hint: "") {}
        XCTAssertEqual(row.spoken(recommended: true), "Bold and loud, Recommended, Highlighted")
    }
}

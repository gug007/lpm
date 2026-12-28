import XCTest
@testable import LpmMobile

/// A text box answered in the message box (AskAnswer.swift): the card hands the
/// answer over only while a message box is on screen, the answer ends when the
/// question changes or the box goes, and what the box says and starts from.
@MainActor
final class ConversationAskComposerTests: XCTestCase {
    private let terminal = "t1"

    private func read(_ id: String = "0123456789abcdef", terminal: String? = nil,
                      options: [[String: Any]]? = nil) -> AgentDialogRead {
        let options = options ?? [["key": "1", "label": "Berlin"],
                                  ["key": "2", "label": "Type something.", "typed": true, "input": true,
                                   "text": "Lisbon"]]
        return AgentDialogRead(["project": "web", "terminalId": terminal ?? self.terminal, "key": "claude_code_t1",
                                "ts": 42, "dialog": ["id": id, "question": "Which city first?", "options": options]])
    }

    private func box(text: String? = "", checked: Bool? = nil, approves: Bool = false) -> AgentDialogOption {
        var option = AgentDialogOption(key: "2", label: "Type something.", description: "", typed: true, input: true,
                                       text: text, approves: approves)
        option.checked = checked
        return option
    }

    func testTheCardHandsOverATextBoxOnlyWhileAMessageBoxIsThere() {
        let answers = AskAnswerStore()
        let shown = read()
        let other = shown.dialog!.options[1]
        XCTAssertFalse(answers.start(other, of: shown, agent: "Claude"))
        XCTAssertNil(answers.targets[terminal])

        answers.composerAppeared(terminal)
        XCTAssertTrue(answers.hasComposer(terminal))
        XCTAssertFalse(answers.start(shown.dialog!.options[0], of: shown, agent: "Claude"), "only a text box")
        XCTAssertNil(answers.targets[terminal])
        XCTAssertTrue(answers.start(other, of: shown, agent: "Claude"))
        XCTAssertEqual(answers.targets[terminal]?.option.key, "2")
        XCTAssertEqual(answers.writing(shown.dialog!, in: terminal), "2")
        XCTAssertNil(answers.writing(read("fedcba9876543210").dialog!, in: terminal), "another question")
        XCTAssertNil(answers.targets["t2"])

        answers.clear(terminal)
        XCTAssertNil(answers.targets[terminal])
        XCTAssertNil(answers.writing(shown.dialog!, in: terminal))
    }

    func testTheAnswerEndsWhenItsMessageBoxGoes() {
        let answers = AskAnswerStore()
        let shown = read()
        answers.composerAppeared(terminal)
        answers.composerAppeared(terminal)
        XCTAssertTrue(answers.start(shown.dialog!.options[1], of: shown, agent: "Claude"))
        answers.composerGone(terminal)
        XCTAssertNotNil(answers.targets[terminal], "another message box for the tab is still there")
        answers.composerGone(terminal)
        XCTAssertNil(answers.targets[terminal])
        XCTAssertFalse(answers.hasComposer(terminal))
        XCTAssertFalse(answers.start(shown.dialog!.options[1], of: shown, agent: "Claude"))
    }

    func testTheAnswerEndsWhenTheQuestionOnScreenChanges() {
        let answers = AskAnswerStore()
        let shown = read()
        answers.composerAppeared(terminal)
        XCTAssertTrue(answers.start(shown.dialog!.options[1], of: shown, agent: "Claude"))

        answers.apply(read())
        XCTAssertNotNil(answers.targets[terminal], "the same question read again")
        answers.apply(read("fedcba9876543210", terminal: "t2"))
        XCTAssertNotNil(answers.targets[terminal], "another tab's question")
        answers.apply(read("fedcba9876543210"))
        XCTAssertNil(answers.targets[terminal])

        XCTAssertTrue(answers.start(shown.dialog!.options[1], of: shown, agent: "Claude"))
        answers.apply(AgentDialogRead(["project": "web", "terminalId": terminal, "dialog": NSNull()]))
        XCTAssertNil(answers.targets[terminal], "the question left the screen")
    }

    func testTheDialogStoreEndsTheAnswerOnANewRead() {
        let store = AgentDialogStore()
        let shown = read()
        store.answers.composerAppeared(terminal)
        XCTAssertTrue(store.answers.start(shown.dialog!.options[1], of: shown, agent: "Claude"))
        store.apply(shown)
        XCTAssertNotNil(store.answers.targets[terminal])
        store.apply(read("fedcba9876543210"))
        XCTAssertNil(store.answers.targets[terminal])
    }

    func testWhatTheBannerAndTheMessageBoxSay() {
        let answer = AskAnswerTarget(read: read(), option: box(), agent: "Claude")
        XCTAssertEqual(answer.label, "Your answer")
        XCTAssertEqual(answer.placeholder, "Type your own answer…")
        XCTAssertEqual(answer.about, "Which city first?")
        XCTAssertFalse(answer.plan)

        let own = AskAnswerTarget(read: read(), option: box(checked: false), agent: "Claude")
        XCTAssertEqual(own.label, "Your own choice")
        XCTAssertEqual(own.placeholder, "Add your own choice…")

        let plan = AskAnswerTarget(read: read(), option: box(approves: true), agent: "Codex")
        XCTAssertTrue(plan.plan)
        XCTAssertEqual(plan.label, "What to change")
        XCTAssertEqual(plan.placeholder, "Tell Codex what to change…")
        XCTAssertEqual(AskAnswerTarget(read: read(), option: box(approves: true), agent: "").placeholder,
                       "Tell the agent what to change…")
    }

    func testABannerForAQuestionDrawnWithoutOneNamesItsLastLine() {
        func about(_ question: String, _ details: [String]) -> String {
            let read = AgentDialogRead(["project": "web", "terminalId": terminal, "key": "claude_code_t1", "ts": 42,
                                        "dialog": ["id": "0123456789abcdef", "question": question, "details": details,
                                                   "options": [["key": "1", "label": "Red"],
                                                               ["key": "2", "label": "Blue"]]]])
            return AskAnswerTarget(read: read, option: box(), agent: "Claude").about
        }
        XCTAssertEqual(about("  Which color?  ", ["Pick a color"]), "Which color?")
        XCTAssertEqual(about("", ["The palette", "  Pick a color  ", "   "]), "Pick a color")
        XCTAssertEqual(about(" ", ["", "  "]), "")
        XCTAssertEqual(about("", []), "")
    }

    func testTheMessageBoxStartsFromTheBoxsTextWhenNothingIsWritten() {
        let held = AskAnswerTarget(read: read(), option: box(text: "Lisbon"), agent: "Claude")
        XCTAssertEqual(held.prefill(draft: ""), "Lisbon")
        XCTAssertEqual(held.prefill(draft: " \n "), "Lisbon")
        XCTAssertNil(held.prefill(draft: "Porto"), "what's written stays")
        XCTAssertNil(held.prefill(draft: "", attachments: 1), "a picture is something written")
        XCTAssertNil(AskAnswerTarget(read: read(), option: box(text: ""), agent: "Claude").prefill(draft: ""))
        XCTAssertNil(AskAnswerTarget(read: read(), option: box(text: nil), agent: "Claude").prefill(draft: ""))
    }

    // MARK: sending

    private func waitUntil(_ condition: @MainActor () -> Bool, seconds: Double = 5) async {
        let end = Date().addingTimeInterval(seconds)
        while !condition(), Date() < end {
            try? await Task.sleep(nanoseconds: 50_000_000)
        }
    }

    func testAnAnswerTheMacRefusesIsPutAwayWithItsText() async {
        let model = AppModel()
        model.enterDemo()
        let store = model.agentDialogs
        let demo = "demo-storefront-claude"
        let shown = read("demo-cart-badge", terminal: demo,
                         options: [["key": "1", "label": "Yes"],
                                   ["key": "3", "label": "Type something.", "typed": true, "input": true, "text": ""]])
        store.answers.composerAppeared(demo)
        XCTAssertTrue(store.answers.start(shown.dialog!.options[1], of: shown, agent: "Claude"))
        let target = store.answers.targets[demo]!

        var told: [String] = []
        var sent = false
        store.answer(target, text: "Make it a pill", approve: false) { sent = true } failed: { told.append($0) }
        XCTAssertEqual(told, [AskAnswerStore.changed], "an answer that can't go yet")
        XCTAssertNil(store.answers.targets[demo])

        await waitUntil { store.inputAvailable }
        XCTAssertTrue(store.answers.start(shown.dialog!.options[1], of: shown, agent: "Claude"))
        told = []
        store.answer(target, text: "Make it a pill", approve: false) { sent = true } failed: { told.append($0) }
        XCTAssertEqual(store.picking[demo], "3")
        store.answer(target, text: "Again", approve: false) { sent = true } failed: { told.append($0) }
        XCTAssertTrue(told.isEmpty, "a second send waits on the first")
        await waitUntil { !told.isEmpty }
        XCTAssertEqual(told, ["This prompt was already answered."], "the Mac's own reason")
        XCTAssertFalse(sent)
        XCTAssertNil(store.answers.targets[demo])
    }
}

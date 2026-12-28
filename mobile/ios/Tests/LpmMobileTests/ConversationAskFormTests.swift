import XCTest
@testable import LpmMobile

/// Claude Code's question form in the ask card (PROTOCOL.md, A question form),
/// and Demo Mode's form.
final class ConversationAskFormTests: XCTestCase {
    private func dialog(_ extra: [String: Any]) -> AgentDialog {
        var o: [String: Any] = ["id": "0123456789abcdef", "question": "Which layout?",
                                "options": [["key": "1", "label": "Grid", "chosen": true],
                                            ["key": "2", "label": "List", "selected": true]]]
        o.merge(extra) { $1 }
        return AgentDialog(o)!
    }

    private func tabs(current: Int) -> [[String: Any]] {
        ["Layout", "Color", "Submit"].enumerated().map { i, label in
            ["label": label, "done": i != 1, "current": i == current]
        }
    }

    func testAFormCarriesItsTabsPreviewNoteAndTheAnswerGiven() {
        let form = dialog(["tabs": tabs(current: 0), "preview": ["┌──┐", "│Hi│"], "note": "keep it small"])
        XCTAssertEqual(form.tabs, [AgentDialogTab(label: "Layout", done: true, current: true),
                                   AgentDialogTab(label: "Color", done: false, current: false),
                                   AgentDialogTab(label: "Submit", done: true, current: false)])
        XCTAssertEqual(form.preview, ["┌──┐", "│Hi│"])
        XCTAssertEqual(form.note, "keep it small")
        XCTAssertEqual(form.options.map(\.chosen), [true, false])
        XCTAssertEqual(form.options.map(\.selected), [false, true])
        XCTAssertEqual(dialog(["note": ""]).note, "")
    }

    func testAnOlderMacsDialogHasNoForm() {
        let plain = AgentDialog(["id": "0123456789abcdef", "options": [["key": "1"], ["key": "2"]]])!
        XCTAssertNil(plain.tabs)
        XCTAssertNil(plain.preview)
        XCTAssertNil(plain.note)
        XCTAssertFalse(plain.options.contains(where: \.chosen))
        XCTAssertFalse(plain.options.contains(where: \.selected))
    }

    func testAQuestionSaysHowMuchOfItsStartIsCutOff() {
        XCTAssertEqual(dialog(["folded": 6]).folded, 6)
        XCTAssertEqual(dialog([:]).folded, 0)
        XCTAssertEqual(dialog(["folded": 6]).cutOff, "The start is cut off: 6 more lines above.")
        XCTAssertEqual(dialog(["folded": 1]).cutOff, "The start is cut off: 1 more line above.")
        XCTAssertNil(dialog([:]).cutOff)
    }

    func testAQuestionSaysHowManyOfItsAnswersAreInTheTerminal() {
        XCTAssertEqual(dialog(["unlisted": 3]).cutOff, "3 more answers are in the terminal.")
        XCTAssertEqual(dialog(["unlisted": 1, "folded": 2]).cutOff,
                       "The start is cut off: 2 more lines above. 1 more answer is in the terminal.")
    }

    func testAQuestionWithOneAnswerInViewStillShows() {
        let one: [String: Any] = ["id": "0123456789abcdef", "options": [["key": "4", "label": "Later"]]]
        XCTAssertNil(AgentDialog(one))
        let cut = AgentDialog(one.merging(["unlisted": 3]) { $1 })
        XCTAssertEqual(cut?.options.map(\.key), ["4"])
        XCTAssertEqual(cut?.unlisted, 3)
    }

    func testOnlyAPickOnTheReviewStepEndsAForm() {
        let option = AgentDialogOption(key: "1", label: "Grid", description: "", typed: false)
        let box = AgentDialogOption(key: "1", label: "Red", description: "", typed: false, checked: false)
        XCTAssertTrue(dialog([:]).ends(option))
        XCTAssertFalse(dialog([:]).ends(box))
        XCTAssertFalse(dialog(["tabs": tabs(current: 0)]).ends(option))
        XCTAssertTrue(dialog(["tabs": tabs(current: 2)]).ends(option))
        XCTAssertFalse(dialog(["tabs": tabs(current: -1)]).ends(option))
    }

    private func frame(_ action: AgentDialogFormAction) -> [String: Any] {
        let read = AgentDialogRead(["project": "web", "terminalId": "t1", "key": "claude_code_t1", "ts": 42,
                                    "dialog": ["id": "0123456789abcdef", "options": [["key": "1"], ["key": "2"]]]])
        let text = Wire.actOnAgentDialog(read, form: action, reqId: "r1")
        return try! JSONSerialization.jsonObject(with: Data(text.utf8)) as! [String: Any]
    }

    func testAFormActionNamesTheReportAndTheDialogItWasDoneOn() {
        let o = frame(.tab(2))
        XCTAssertEqual(o["t"] as? String, "answerAgent")
        XCTAssertEqual(o["action"] as? String, "form")
        XCTAssertEqual(o["project"] as? String, "web")
        XCTAssertEqual(o["terminalId"] as? String, "t1")
        XCTAssertEqual(o["key"] as? String, "claude_code_t1")
        XCTAssertEqual(o["ts"] as? Int, 42)
        XCTAssertEqual(o["dialog"] as? String, "0123456789abcdef")
        XCTAssertEqual(o["reqId"] as? String, "r1")
        XCTAssertEqual(o["form"] as? [String: AnyHashable], ["kind": "tab", "to": 2])
        XCTAssertEqual(frame(.step(-1))["form"] as? [String: AnyHashable], ["kind": "step", "by": -1])
        XCTAssertEqual(frame(.move(1))["form"] as? [String: AnyHashable], ["kind": "move", "by": 1])
        XCTAssertEqual(frame(.note("short"))["form"] as? [String: AnyHashable], ["kind": "note", "text": "short"])
        XCTAssertEqual(frame(.cancel)["form"] as? [String: AnyHashable], ["kind": "cancel"])
    }

    func testTheDemoFormsFirstQuestionHasAPreviewAndANote() {
        let form = DemoAskForm()
        let shown = form.dialog
        XCTAssertEqual(shown.tabs?.map(\.label), ["Badge", "Placement", "Motion", "Submit"])
        XCTAssertEqual(shown.tabs?.map(\.current), [true, false, false, false])
        XCTAssertEqual(shown.tabs?.map(\.done), [false, false, false, true])
        XCTAssertEqual(shown.note, "")
        XCTAssertEqual(shown.preview?.count, 5)
        XCTAssertFalse(shown.ends(shown.options[0]))
    }

    func testTheDemoFormMovesItsHighlightAndNoteWithoutANewId() {
        var form = DemoAskForm()
        let before = form.dialog
        XCTAssertEqual(before.options.map(\.selected), [true, false, false])
        XCTAssertEqual(form.act(["kind": "move", "by": 1]), .moved)
        XCTAssertNotEqual(form.dialog.preview, before.preview)
        XCTAssertEqual(form.dialog.options.map(\.selected), [false, true, false])
        XCTAssertEqual(form.act(["kind": "move", "by": -5]), .moved)
        XCTAssertEqual(form.dialog.preview, before.preview)
        XCTAssertEqual(form.dialog.options.map(\.selected), [true, false, false])
        XCTAssertEqual(form.act(["kind": "note", "text": "  match the\nheader  "]), .moved)
        XCTAssertEqual(form.dialog.note, "match the header")
        XCTAssertEqual(form.dialog.id, before.id)
    }

    func testTheDemoFormAnswersMovesOnAndGoesBack() {
        var form = DemoAskForm()
        let first = form.dialog.id
        XCTAssertEqual(form.pick("2"), .moved)
        XCTAssertNotEqual(form.dialog.id, first)
        XCTAssertEqual(form.dialog.tabs?.map(\.current), [false, true, false, false])
        XCTAssertNil(form.dialog.preview)
        XCTAssertNil(form.dialog.note)
        XCTAssertEqual(form.act(["kind": "tab", "to": 0]), .moved)
        XCTAssertEqual(form.dialog.options.map(\.chosen), [false, true, false])
        XCTAssertEqual(form.dialog.options.map(\.selected), [false, true, false])
        XCTAssertEqual(form.dialog.tabs?.first?.done, true)
        XCTAssertEqual(form.act(["kind": "step", "by": 1]), .moved)
        XCTAssertEqual(form.dialog.question, DemoAskForm.questions[1].text)
        XCTAssertEqual(form.act(["kind": "tab", "to": 9]), .refused("That question isn't one the form has."))
        XCTAssertEqual(form.pick("7"), .refused("That choice isn't one the question offers."))
    }

    func testTheDemoFormsReviewListsTheAnswersThenSubmitsOrCancels() {
        var form = DemoAskForm()
        XCTAssertEqual(form.pick("2"), .moved)
        XCTAssertEqual(form.pick("1"), .moved)
        XCTAssertEqual(form.pick("1"), .moved)
        let review = form.dialog
        XCTAssertEqual(review.question, "Review your answers")
        XCTAssertEqual(review.details.first, "\(DemoAskForm.questions[0].text) → Step dots")
        XCTAssertEqual(review.details.count, 3)
        XCTAssertEqual(review.options.map(\.label), ["Submit answers", "Cancel"])
        XCTAssertTrue(review.ends(review.options[0]))
        XCTAssertEqual(review.options.map(\.selected), [true, false])
        var moving = form
        XCTAssertEqual(moving.act(["kind": "move", "by": 1]), .moved)
        XCTAssertEqual(moving.dialog.options.map(\.selected), [false, true])
        var cancelling = form
        XCTAssertEqual(cancelling.pick("2"), .cancelled)
        XCTAssertEqual(form.pick("1"), .submitted)
        XCTAssertTrue(form.summary.contains("**Step dots**"))
        var fresh = DemoAskForm()
        XCTAssertEqual(fresh.act(["kind": "cancel"]), .cancelled)
    }
}

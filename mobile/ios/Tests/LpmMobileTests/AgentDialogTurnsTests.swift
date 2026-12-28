import XCTest
@testable import LpmMobile

/// Which question an answer still goes to once its card is drawn again: boxes ticked and other
/// questions of the form answered meanwhile leave it the same one. The desktop's agentDialogTurns.test.ts.
final class AgentDialogTurnsTests: XCTestCase {
    private func raw(_ id: String, ticked: Set<String> = [], ownTicked: Bool = false,
                       tab: Int = 0, done: Set<Int> = [], question: String = "Which pages?") -> [String: Any] {
        let boxes = [("1", "Login"), ("2", "Search")]
            .map { ["key": $0.0, "label": $0.1, "checked": ticked.contains($0.0)] as [String: Any] }
        let box: [String: Any] = ["key": "3", "label": "Type something", "typed": true, "input": true,
                                  "text": "", "checked": ownTicked]
        let tabs = ["Pages", "Color", "Submit"].enumerated()
            .map { ["label": $1, "done": done.contains($0), "current": $0 == tab] as [String: Any] }
        return ["id": id, "question": question, "options": boxes + [box],
                "submit": ["key": "\t", "label": "Next"], "tabs": tabs]
    }

    private func pages(_ id: String, ticked: Set<String> = [], ownTicked: Bool = false, tab: Int = 0,
                       done: Set<Int> = [], question: String = "Which pages?") -> AgentDialog {
        AgentDialog(raw(id, ticked: ticked, ownTicked: ownTicked, tab: tab, done: done, question: question))!
    }

    private func read(_ dialog: [String: Any]) -> AgentDialogRead {
        AgentDialogRead(["project": "shop", "terminalId": "t", "key": "k", "ts": 7, "dialog": dialog])
    }

    func testTicksAndAnsweredQuestionsLeaveItTheSameQuestion() {
        let shown = pages("a"), own = shown.options[2]
        XCTAssertTrue(pages("b", ticked: ["1"]).stillAnswers(shown, own))
        XCTAssertTrue(pages("c", done: [1]).stillAnswers(shown, own))
        XCTAssertFalse(pages("d", ownTicked: true).stillAnswers(shown, own), "its own box was changed in the terminal")
        XCTAssertFalse(pages("e", ticked: ["1"], tab: 1).stillAnswers(shown, own), "another tab")
        XCTAssertFalse(pages("f", ticked: ["1"], question: "Which color?").stillAnswers(shown, own))
        XCTAssertFalse(pages("g").stillAnswers(shown, own), "named anew with nothing ticked: something else changed")
    }

    func testKnowsAnotherQuestionOfTheSameForm() {
        XCTAssertTrue(pages("a").sameForm(as: pages("b", tab: 1, question: "Which color?")))
        let alone = AgentDialog(["id": "x", "question": "Which color?",
                                 "options": [["key": "1", "label": "Red"], ["key": "2", "label": "Teal"]]])!
        XCTAssertFalse(alone.sameForm(as: alone))
    }

    @MainActor
    func testAnAnswerStaysWithItsQuestionWhileAnotherOfTheFormShows() {
        let answers = AskAnswerStore(), shown = read(raw("a"))
        answers.composerAppeared("t")
        XCTAssertTrue(answers.start(shown.dialog!.options[2], of: shown, agent: "Claude"))
        answers.apply(read(raw("b", tab: 1, question: "Which color?")))
        XCTAssertEqual(answers.targets["t"]?.dialogId, "a", "looking at another question keeps it")
        XCTAssertNil(answers.writing(pages("b", tab: 1, question: "Which color?"), in: "t"))
        answers.apply(read(raw("c", ticked: ["1"])))
        XCTAssertEqual(answers.targets["t"]?.dialogId, "c", "a box ticked: it follows its question")
        answers.apply(read(["id": "z", "question": "Run it?",
                            "options": [["key": "1", "label": "Yes"], ["key": "2", "label": "No"]]]))
        XCTAssertNil(answers.targets["t"])
    }

    func testOnlyAQuestionOfItsOwnIsCancelledFromTheCard() {
        func dialog(_ options: [[String: Any]]) -> AgentDialog {
            AgentDialog(["id": "d", "question": "Which color?", "options": options])!
        }
        let own: [String: Any] = ["key": "2", "label": "Type something.", "typed": true, "input": true, "text": ""]
        XCTAssertTrue(dialog([["key": "1", "label": "Red"], own]).asksQuestion)
        XCTAssertFalse(dialog([["key": "1", "label": "Yes", "amends": true], ["key": "2", "label": "No"]]).asksQuestion)
        XCTAssertFalse(dialog([["key": "1", "label": "Yes"], own.merging(["approves": true]) { $1 }]).asksQuestion)
    }
}

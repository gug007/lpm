import XCTest
@testable import LpmMobile

/// A message sent while the agent waits for a yes or no, which place a question has among
/// several, and the question a plan waits on.
@MainActor
final class AskChoiceTests: XCTestCase {
    private func read(_ id: String, terminal: String = "t", place: String? = nil,
                      question: String = "Do you want to proceed?") -> AgentDialogRead {
        var dialog: [String: Any] = ["id": id, "question": question, "options": [
            ["key": "1", "label": "Yes", "amends": true, "selected": true],
            ["key": "2", "label": "Yes, and don't ask again"],
            ["key": "3", "label": "No", "amends": true],
        ]]
        if let place { dialog["place"] = place }
        return AgentDialogRead(["project": "api", "terminalId": terminal, "key": "claude_code_\(terminal)", "ts": 1,
                                "dialog": dialog])
    }

    func testOffersTheYesAndTheNoThatTakeANote() throws {
        let read = read("d1")
        let boxes = try XCTUnwrap(read.dialog).amendBoxes(agent: "Claude")
        let choice = AskChoice(read: read, boxes: boxes, agent: "Claude")
        XCTAssertEqual(choice.what, "Claude waits for a yes or no")
        XCTAssertEqual(choice.boxes.map(AskChoice.label), ["Send with Yes", "Send with No"])
        XCTAssertEqual(choice.boxes.map(\.key), ["1", "3"])
    }

    func testStandsOnlyWhileItsQuestionDoes() {
        let choice = AskChoice(read: read("d1"), boxes: [], agent: "Claude")
        XCTAssertTrue(choice.asks(read("d1")))
        XCTAssertFalse(choice.asks(read("d2")))
        XCTAssertFalse(choice.asks(read("d1", terminal: "u")))
        XCTAssertFalse(choice.asks(nil))
    }

    func testSaysWhichOfSeveralItIs() {
        XCTAssertEqual(read("d", place: "1 of 3").dialog?.place, "1 of 3")
        XCTAssertNil(read("d", place: "").dialog?.place)
        XCTAssertNil(read("d").dialog?.place)
    }

    func testKnowsTheQuestionAPlanWaitsOn() {
        func asks(_ question: String, approves: Bool = false) -> Bool {
            AgentDialog(id: "d", question: question, details: [],
                        options: [AgentDialogOption(key: "1", label: "Yes", description: "", typed: approves,
                                                    input: approves, approves: approves)]).asksAboutPlan
        }
        XCTAssertTrue(asks("Claude has written up a plan and is ready to execute. Would you like to proceed?"))
        XCTAssertTrue(asks("What now?", approves: true))
        XCTAssertFalse(asks("Do you want to proceed?"))
    }
}

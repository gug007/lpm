import UserNotifications
import XCTest
@testable import LpmMobile

/// A question's notification: its choices as the Mac sends them, and the buttons
/// that answer them (PROTOCOL.md, Answering from a notification).
final class AgentAlertChoicesTests: XCTestCase {
    private let payload: [String: Any] = [
        "id": "0123456789abcdef",
        "question": "Which database should the sync job use?",
        "details": ["The job runs every five minutes.", ""],
        "choices": [
            ["key": "1", "label": "Postgres", "description": "The main app database"],
            ["key": "2", "label": "SQLite"],
            ["key": "", "label": "No key"],
        ],
        "inputKey": "3",
        "input": "Type something.",
    ]

    func testReadsTheQuestionItsChoicesAndItsTextBox() throws {
        let choices = try XCTUnwrap(AgentAlertChoices(payload: payload))
        XCTAssertEqual(choices.choices.map(\.key), ["1", "2"])
        XCTAssertEqual(choices.details, ["The job runs every five minutes."])
        XCTAssertEqual(choices.inputKey, "3")
        XCTAssertEqual(choices.headline(terminal: "Claude"), "Claude — Which database should the sync job use?")
        XCTAssertEqual(choices.body,
                       "The job runs every five minutes.\nPostgres: The main app database\nSQLite")
        XCTAssertEqual(choices.inputTitle, "Type something…")
    }

    func testAPermissionPromptsDialogIsNotAQuestion() {
        XCTAssertNil(AgentAlertChoices(payload: ["id": "0123456789abcdef", "allowKey": "1", "allow": "Yes"]))
        XCTAssertNil(AgentAlertChoices(payload: ["id": "0123456789abcdef", "choices": [[String: Any]]()]))
        XCTAssertNil(AgentAlertChoices(payload: nil))
    }

    func testEachChoiceIsAButtonAndTheTextBoxTakesWords() throws {
        let choices = try XCTUnwrap(AgentAlertChoices(payload: payload))
        let category = try XCTUnwrap(choices.category(offering: ["pick", "input"]))
        XCTAssertEqual(category.identifier, "lpm.agent.alert.0123456789abcdef")
        XCTAssertEqual(category.actions.map(\.title), ["Postgres", "SQLite", "Type something…"])
        XCTAssertEqual(category.actions.map(\.identifier),
                       ["lpm.answer.pick.1", "lpm.answer.pick.2", "lpm.answer.input.3"])
        XCTAssertTrue(category.actions.last is UNTextInputNotificationAction)
        XCTAssertTrue(category.actions.allSatisfy { $0.options.contains(.authenticationRequired) })

        XCTAssertEqual(choices.category(offering: ["pick"])?.actions.count, 2)
        XCTAssertNil(choices.category(offering: []))
    }

    func testAButtonNamesItsAnswerAndTheChoiceItPicks() {
        XCTAssertEqual(AgentAnswerAction(identifier: "lpm.answer.pick.2"), .pick)
        XCTAssertEqual(AgentAnswerAction.option(in: "lpm.answer.pick.2"), "2")
        XCTAssertEqual(AgentAnswerAction(identifier: "lpm.answer.input.3"), .input)
        XCTAssertEqual(AgentAnswerAction.option(in: "lpm.answer.input.3"), "3")
        XCTAssertEqual(AgentAnswerAction(identifier: "lpm.answer.allow"), .allow)
        XCTAssertNil(AgentAnswerAction.option(in: "lpm.answer.allow"))
        XCTAssertNil(AgentAnswerAction.option(in: "lpm.answer.pick."))
        XCTAssertNil(AgentAnswerAction(identifier: "lpm.open.tab"))
    }

    func testAQuestionsActionsNeedNoFixedCategory() {
        XCTAssertNil(AgentAnswerAction.category(for: ["pick", "input"]))
        XCTAssertEqual(AgentAnswerAction.category(for: ["allow", "deny"]), AgentAnswerAction.permissionCategory)
    }

    func testTheDialogIdTravelsInTheNotification() throws {
        let choices = try XCTUnwrap(AgentAlertChoices(payload: payload))
        var info: [AnyHashable: Any] = [:]
        choices.carry(into: &info)
        XCTAssertEqual(AgentAlertChoices.dialogId(in: info), "0123456789abcdef")
        XCTAssertNil(AgentAlertDialog(userInfo: info), "no Allow without the choice it picks")
    }
}

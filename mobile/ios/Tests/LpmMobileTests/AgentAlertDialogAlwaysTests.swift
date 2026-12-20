import XCTest
@testable import LpmMobile

/// A permission prompt whose yes can also stop the question coming back: "Don't
/// ask again" shows wherever Allow does, last, and answers that choice of that
/// dialog (PROTOCOL.md, Answering from a notification).
final class AgentAlertDialogAlwaysTests: XCTestCase {
    private let payload: [String: Any] = [
        "id": "0123456789abcdef",
        "question": "Would you like to run the following command?",
        "details": ["$ npm test"],
        "allow": "Yes, proceed",
        "allowKey": "1",
        "inputKey": "3",
        "input": "Tell Codex",
        "always": ["key": "2", "label": "Don't ask again for commands that start with `npm test`"],
    ]

    func testDontAskAgainComesLast() throws {
        let dialog = try XCTUnwrap(AgentAlertDialog(payload: payload))
        let category = try XCTUnwrap(dialog.category(offering: ["allow", "deny", "input"]))
        XCTAssertEqual(category.actions.map(\.identifier),
                       ["lpm.answer.input.3", "lpm.answer.allow", "lpm.answer.deny", "lpm.answer.always.2"])
        XCTAssertEqual(category.actions.last?.title, "Don't ask again for commands that start with `npm test`")
        XCTAssertTrue(category.actions.allSatisfy { $0.options.contains(.authenticationRequired) })
    }

    func testDontAskAgainAloneMakesTheAlertItsOwnSet() throws {
        var plain = payload
        plain["inputKey"] = nil
        let dialog = try XCTUnwrap(AgentAlertDialog(payload: plain))
        let category = try XCTUnwrap(dialog.category(offering: ["allow", "deny"]))
        XCTAssertEqual(category.actions.map(\.identifier),
                       ["lpm.answer.allow", "lpm.answer.deny", "lpm.answer.always.2"])
        XCTAssertNil(dialog.category(offering: ["reply"]))
    }

    func testThePressAnswersTheShownDialogsChoice() throws {
        let dialog = try XCTUnwrap(AgentAlertDialog(payload: payload))
        var info: [AnyHashable: Any] = ["project": "web", "terminalId": "t1", "statusKey": "codex_t1", "ts": 7]
        dialog.carry(into: &info)
        let always = try XCTUnwrap(AgentAnswer(userInfo: info, action: "lpm.answer.always.2", text: nil))
        XCTAssertEqual(always.action, .always)
        XCTAssertEqual(always.dialog, "0123456789abcdef")
        XCTAssertEqual(always.option, "2")
        let allow = try XCTUnwrap(AgentAnswer(userInfo: info, action: "lpm.answer.allow", text: nil))
        XCTAssertEqual(allow.option, "1")

        XCTAssertNil(AgentAnswer(userInfo: info, action: "lpm.answer.always", text: nil))
    }

    func testTheLiveActivityAndTheWidgetOfferItToo() throws {
        let data = try JSONSerialization.data(withJSONObject: payload)
        let decoded = try JSONDecoder().decode(AgentAlertDialog.self, from: data)
        XCTAssertEqual(decoded.always?.key, "2")

        let ask = try XCTUnwrap(AgentWidgetAsk(push: ["status": "Waiting", "ts": 7,
                                                      "actions": ["allow", "deny"], "dialog": payload]))
        XCTAssertEqual(ask.options.map(\.action), [.allow, .deny, .always])
        XCTAssertEqual(ask.options.last?.key, "2")
        XCTAssertEqual(ask.watchButtons.map(\.id), ["lpm.answer.allow", "lpm.answer.deny", "lpm.answer.always.2"])
    }
}

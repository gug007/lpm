import UserNotifications
import XCTest
@testable import LpmMobile

/// A permission prompt whose no takes words: "Tell Claude…" goes first, so a
/// Watch's Double Tap opens the text field instead of allowing (PROTOCOL.md,
/// Answering from a notification).
final class AgentAlertDialogTellTests: XCTestCase {
    private let payload: [String: Any] = [
        "id": "0123456789abcdef",
        "question": "Do you want to proceed?",
        "details": ["Bash command", "rm -rf build"],
        "allow": "Yes",
        "allowKey": "1",
        "inputKey": "2",
        "input": "Tell Claude",
    ]

    func testTellComesBeforeAllowAndDeny() throws {
        let dialog = try XCTUnwrap(AgentAlertDialog(payload: payload))
        let category = try XCTUnwrap(dialog.category(offering: ["allow", "deny", "input"]))
        XCTAssertEqual(category.identifier, "lpm.agent.alert.0123456789abcdef")
        XCTAssertEqual(category.actions.map(\.title), ["Tell Claude…", "Allow", "Deny"])
        XCTAssertEqual(category.actions.map(\.identifier),
                       ["lpm.answer.input.2", "lpm.answer.allow", "lpm.answer.deny"])
        XCTAssertTrue(category.actions.first is UNTextInputNotificationAction)
        XCTAssertTrue(category.actions.allSatisfy { $0.options.contains(.authenticationRequired) })
        XCTAssertTrue(category.actions.last?.options.contains(.destructive) ?? false)
    }

    func testWithoutAWrittenNoTheFixedSetShows() throws {
        var plain = payload
        plain["inputKey"] = nil
        let dialog = try XCTUnwrap(AgentAlertDialog(payload: plain))
        XCTAssertNil(dialog.category(offering: ["allow", "deny", "input"]))
        XCTAssertNil(try XCTUnwrap(AgentAlertDialog(payload: payload)).category(offering: ["allow", "deny"]))
        XCTAssertEqual(AgentAnswerAction.category(for: ["allow", "deny", "input"]),
                       AgentAnswerAction.permissionCategory)
    }

    func testTheWordsGoToTheShownDialogsNo() throws {
        let dialog = try XCTUnwrap(AgentAlertDialog(payload: payload))
        var info: [AnyHashable: Any] = [:]
        dialog.carry(into: &info)
        XCTAssertEqual(AgentAlertChoices.dialogId(in: info), "0123456789abcdef")
        XCTAssertEqual(AgentAnswerAction.option(in: "lpm.answer.input.2"), "2")
    }
}

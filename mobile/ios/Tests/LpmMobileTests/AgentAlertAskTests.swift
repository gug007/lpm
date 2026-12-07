import UserNotifications
import XCTest
@testable import LpmMobile

/// An automation's question on its notification: buttons that answer it, and
/// what each press sends (PROTOCOL.md, Answering an automation's question from
/// a notification).
final class AgentAlertAskTests: XCTestCase {
    private func ask(_ fields: [String: Any]) -> AgentAlertAsk? {
        AgentAlertAsk(payload: ["id": "a1b2c3d4e5f6", "question": "q1",
                                "text": "Which branch should the release go out from?"]
            .merging(fields) { $1 })
    }

    private func info(_ ask: AgentAlertAsk) -> [AnyHashable: Any] {
        var info: [AnyHashable: Any] = [:]
        ask.carry(into: &info)
        return info
    }

    func testAYesOrNoNamesItsTwoAnswers() throws {
        let confirm = try XCTUnwrap(ask(["type": "confirm", "yes": "Ship it"]))
        let category = try XCTUnwrap(confirm.category(offering: ["answerJob"]))
        XCTAssertEqual(category.identifier, "lpm.agent.alert.ask.a1b2c3d4e5f6")
        XCTAssertEqual(category.actions.map(\.title), ["Ship it", "No"])
        XCTAssertTrue(category.actions.allSatisfy { $0.options.contains(.authenticationRequired) })
        let yes = try XCTUnwrap(AgentAlertAsk.answer(userInfo: info(confirm), action: "lpm.ask.yes", text: nil))
        XCTAssertEqual(yes.askId, "a1b2c3d4e5f6")
        XCTAssertEqual(yes.answers["q1"] as? Bool, true)
        XCTAssertEqual(AgentAlertAsk.answer(userInfo: info(confirm), action: "lpm.ask.no", text: nil)?
            .answers["q1"] as? Bool, false)
    }

    func testEachOptionIsAButtonAndSomethingElseTakesWords() throws {
        let choice = try XCTUnwrap(ask(["type": "choice", "options": ["main", "release/2.4"], "other": true]))
        let category = try XCTUnwrap(choice.category(offering: ["answerJob"]))
        XCTAssertEqual(category.actions.map(\.title), ["main", "release/2.4", "Something else…"])
        XCTAssertTrue(category.actions.last is UNTextInputNotificationAction)
        let pick = try XCTUnwrap(AgentAlertAsk.answer(userInfo: info(choice), action: "lpm.ask.pick.1", text: nil))
        XCTAssertEqual(pick.answers["q1"] as? [String], ["release/2.4"])
        let own = try XCTUnwrap(AgentAlertAsk.answer(userInfo: info(choice), action: "lpm.ask.text", text: " hotfix "))
        XCTAssertEqual(own.answers["q1"] as? [String], ["hotfix"])
        XCTAssertNil(AgentAlertAsk.answer(userInfo: info(choice), action: "lpm.ask.pick.2", text: nil))
        XCTAssertNil(AgentAlertAsk.answer(userInfo: info(choice), action: "lpm.ask.yes", text: nil))
    }

    func testWordsAnswerAQuestionOfWords() throws {
        let words = try XCTUnwrap(ask(["type": "text"]))
        XCTAssertEqual(words.category(offering: ["answerJob"])?.actions.map(\.title), ["Write an answer…"])
        let written = try XCTUnwrap(AgentAlertAsk.answer(userInfo: info(words), action: "lpm.ask.text", text: "Fixes login"))
        XCTAssertEqual(written.answers["q1"] as? String, "Fixes login")
        XCTAssertNil(AgentAlertAsk.answer(userInfo: info(words), action: "lpm.ask.text", text: "  "))
    }

    func testWithoutItsActionOrAShapeItKnowsItShowsNoButtons() {
        XCTAssertNil(ask(["type": "confirm"])?.category(offering: []))
        XCTAssertNil(ask(["type": "choice"]))
        XCTAssertNil(ask(["type": "multi"]))
        XCTAssertTrue(AgentAlertAsk.isAnswer("lpm.ask.pick.0"))
        XCTAssertFalse(AgentAlertAsk.isAnswer("lpm.answer.allow"))
    }
}

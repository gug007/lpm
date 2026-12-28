import XCTest
@testable import LpmMobile

/// What the large Agents widget asks and how its answers go (PROTOCOL.md, Answering
/// from a notification). Android's AgentWidgetAskTest.
final class AgentWidgetAskTests: XCTestCase {
    private func push(_ actions: [String], _ dialog: [String: Any], status: String = "Waiting") -> [String: Any] {
        ["status": status, "ts": 7, "actions": actions, "dialog": dialog]
    }

    private let choices: [String: Any] = [
        "id": "d1", "question": "Which database?", "details": ["Runs every five minutes."],
        "choices": [["key": "1", "label": "Postgres"], ["key": "2", "label": "SQLite"]],
        "inputKey": "3", "input": "Type something.",
    ]
    private let permission: [String: Any] = [
        "id": "d2", "question": "Run this command?", "details": ["rm -rf build"], "allow": "Yes", "allowKey": "1",
    ]

    private func item(_ ask: AgentWidgetAsk?, answered: Bool? = nil) -> AgentWidgetItem {
        AgentWidgetItem(macId: "mac", row: AgentWidgetRow(project: "shop", key: "claude_code_s1", terminalId: "t",
                                                          title: "Cart", state: .needsYou, since: 7, ask: ask,
                                                          answered: answered))
    }

    func testAQuestionsPushOffersItsChoices() throws {
        let ask = try XCTUnwrap(AgentWidgetAsk(push: push(["pick", "input"], choices)))
        XCTAssertEqual(ask.question, "Which database?")
        XCTAssertEqual(ask.details, "Runs every five minutes.")
        XCTAssertEqual(ask.options.map(\.label), ["Postgres", "SQLite"])
        XCTAssertEqual(ask.options.map(\.action), [.pick, .pick])
        XCTAssertTrue(ask.written)
        XCTAssertEqual(ask.ts, 7)
    }

    func testAPermissionPromptsPushOffersAllowAndDeny() throws {
        let ask = try XCTUnwrap(AgentWidgetAsk(push: push(["allow", "deny"], permission)))
        XCTAssertEqual(ask.options.map(\.label), ["Allow", "Deny"])
        XCTAssertEqual(ask.details, "rm -rf build")
        XCTAssertFalse(ask.written)
    }

    func testAnAlertWithNoButtonsAsksNothing() {
        XCTAssertNil(AgentWidgetAsk(push: push([], permission)))
        XCTAssertNil(AgentWidgetAsk(push: push(["pick"], permission)))
        XCTAssertNil(AgentWidgetAsk(push: push(["reply"], choices, status: "Done")))
    }

    private func read(_ dialog: [String: Any]) -> AgentDialogRead {
        AgentDialogRead(["project": "shop", "terminalId": "t", "key": "claude_code_s1", "ts": 7, "dialog": dialog])
    }

    func testADialogReadOffTheTerminalOffersItsPlainOptions() throws {
        let ask = try XCTUnwrap(AgentWidgetAsk(read: read([
            "id": "d3", "question": "Update the badge?",
            "options": [["key": "1", "label": "Yes"], ["key": "2", "label": "Not now"],
                        ["key": "3", "label": "Type something.", "typed": true, "input": true]],
        ])))
        XCTAssertEqual(ask.options.map(\.key), ["1", "2"])
        XCTAssertTrue(ask.written)
    }

    func testLinesTheDialogLeavesOutAreSaidBesideItsAnswers() throws {
        var raw: [String: Any] = ["id": "d4", "question": "Do you want to proceed?",
                                  "details": ["Bash command", "npm run build && \\"],
                                  "options": [["key": "1", "label": "Yes"], ["key": "2", "label": "No"]]]
        XCTAssertEqual(try XCTUnwrap(AgentWidgetAsk(read: read(raw))).details, "Bash command\nnpm run build && \\")
        raw["more"] = ["npm publish"]
        XCTAssertEqual(try XCTUnwrap(AgentWidgetAsk(read: read(raw))).details,
                       "Bash command\nnpm run build && \\\n… 1 more line")
        raw["folded"] = 11
        let ask = try XCTUnwrap(AgentWidgetAsk(read: read(raw)))
        XCTAssertEqual(AgentAskDetails(ask.details.components(separatedBy: "\n")).kept, ["… 12 more lines"])
    }

    func testAFormOrAPickManyQuestionNeedsTheChat() {
        let options = [["key": "1", "label": "A"], ["key": "2", "label": "B"]]
        XCTAssertNil(AgentWidgetAsk(read: read(["id": "f", "options": options,
                                                "tabs": [["label": "One", "current": true], ["label": "Submit"]]])))
        XCTAssertNil(AgentWidgetAsk(read: read(["id": "m", "options": [["key": "1", "label": "A", "checked": false],
                                                                       ["key": "2", "label": "B", "checked": true]]])))
    }

    func testAnAnswerNamesTheDialogItWasReadFrom() throws {
        let ask = try XCTUnwrap(AgentWidgetAsk(push: push(["pick"], choices)))
        let pressed = try XCTUnwrap(AgentWidgetAnswer(ask.options[1], on: item(ask)))
        XCTAssertEqual(AgentWidgetAnswer(encoded: pressed.encoded), pressed)
        let answer = AgentAnswer(pressed)
        XCTAssertEqual(answer.action, .pick)
        XCTAssertEqual(answer.dialog, "d1")
        XCTAssertEqual(answer.option, "2")
        XCTAssertEqual(answer.ts, 7)
        XCTAssertEqual(answer.serverId, "mac")
        XCTAssertEqual(answer.key, "claude_code_s1")
    }

    func testTheRowSaysHowTheAnswerWent() throws {
        let ask = try XCTUnwrap(AgentWidgetAsk(push: push(["pick"], choices)))
        let pressed = try XCTUnwrap(AgentWidgetAnswer(ask.options[0], on: item(ask)))
        let before = [AgentWidgetMac(id: "mac", rows: [item(ask).row])]

        var sent = before
        XCTAssertTrue(sent.settle(pressed, .sent, now: 99))
        XCTAssertNil(sent[0].rows[0].ask)
        XCTAssertEqual(sent[0].rows[0].state, .working)
        XCTAssertEqual(sent[0].rows[0].since, 99)

        var refused = before
        XCTAssertTrue(refused.settle(pressed, .refused("The question changed."), now: 99))
        XCTAssertEqual(refused[0].rows[0].ask?.options, [])
        XCTAssertEqual(refused[0].rows[0].ask?.error, "The question changed.")

        var unreachable = before
        XCTAssertTrue(unreachable.settle(pressed, .unreachable("Couldn't reach Mac."), now: 99))
        XCTAssertEqual(unreachable[0].rows[0].ask?.options.count, 2)
        XCTAssertEqual(unreachable[0].rows[0].state, .needsYou)

        var moved = [AgentWidgetMac(id: "mac", rows: [item(nil).row])]
        XCTAssertFalse(moved.settle(pressed, .sent, now: 99))
    }

    func testTheClearAfterAnAnswerKeepsTheAgentListed() {
        let gone: Set = [PushPayload.statusIdentity(project: "shop", statusKey: "claude_code_s1")]
        let kept = [item(nil, answered: true).row].withdrawing(gone)
        XCTAssertEqual(kept.count, 1)
        XCTAssertNil(kept[0].answered)
        XCTAssertEqual(kept.withdrawing(gone), [])
    }

    func testTheLiveListKeepsAQuestionOnlyForTheSameWait() throws {
        let ask = try XCTUnwrap(AgentWidgetAsk(push: push(["pick"], choices)))
        let old = AgentWidgetMac(id: "mac", rows: [item(ask).row])
        var same = AgentWidgetMac(id: "mac", rows: [item(nil).row])
        XCTAssertEqual(same.keepingAsks(of: old).rows[0].ask, ask)
        same.rows[0].since = 8
        XCTAssertNil(same.keepingAsks(of: old).rows[0].ask)
    }

    func testARowSavedBeforeQuestionsStillReads() throws {
        let json = #"{"project":"shop","key":"k","title":"Cart","state":"needsYou"}"#
        let state = String(data: try JSONEncoder().encode([AgentState.needsYou]), encoding: .utf8)!
        let row = try JSONDecoder().decode(AgentWidgetRow.self, from: Data(
            json.replacingOccurrences(of: "\"needsYou\"", with: String(state.dropFirst().dropLast())).utf8))
        XCTAssertNil(row.ask)
    }
}

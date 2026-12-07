import UserNotifications
import XCTest
@testable import LpmMobile

/// What lpm Link on the Watch gets from the iPhone: the notifications a button
/// answers, with those buttons, and a Talk plan in lines.
final class WatchLinkTests: XCTestCase {
    private let dialog: [String: Any] = [
        "id": "0123456789abcdef", "question": "Do you want to proceed?", "details": ["Bash command", "rm -rf build"],
        "allow": "Yes", "allowKey": "1", "inputKey": "2", "input": "Tell Claude",
    ]

    private func content(_ category: String, title: String, info: [AnyHashable: Any] = [:]) -> UNNotificationContent {
        let content = UNMutableNotificationContent()
        content.title = title
        content.subtitle = "Claude — Agent is waiting for you"
        content.body = "rm -rf build"
        content.categoryIdentifier = category
        content.userInfo = info
        return content
    }

    func testEachAnswerableNotificationListsWithItsOwnButtonsNewestFirst() throws {
        let ask = try XCTUnwrap(AgentAlertDialog(payload: dialog))
        let permission = try XCTUnwrap(ask.category(offering: ["allow", "deny", "input"]))
        var info: [AnyHashable: Any] = ["project": "api"]
        ask.carry(into: &info)
        let reply = UNNotificationCategory(
            identifier: AgentAnswerAction.replyCategory,
            actions: [UNTextInputNotificationAction(identifier: AgentAnswerAction.reply.identifier, title: "Reply",
                                                    options: [], textInputButtonTitle: "Send",
                                                    textInputPlaceholder: "Reply…"),
                      UNNotificationAction(identifier: AgentAnswerSender.openTabAction, title: "Open Tab",
                                           options: [.foreground])],
            intentIdentifiers: [])
        let now = Date()
        let items = WatchItems.items([
            .init(id: "older", content: content(permission.identifier, title: "API", info: info),
                  date: now.addingTimeInterval(-60)),
            .init(id: "newer", content: content(reply.identifier, title: "Web"), date: now),
            .init(id: "plain", content: content("lpm.share.failed", title: "Share"), date: now),
        ], categories: [permission, reply])

        XCTAssertEqual(items.map(\.id), ["newer", "older"])
        XCTAssertEqual(items[0].buttons.map(\.title), ["Reply"])
        XCTAssertEqual(items[0].buttons[0].suggestions, WatchSuggestions.reply)
        XCTAssertEqual(items[1].buttons.map(\.title), ["Tell Claude…", "Allow", "Deny"])
        XCTAssertEqual(items[1].buttons.map(\.written), [true, false, false])
        XCTAssertEqual(items[1].buttons.map(\.destructive), [false, false, true])
        XCTAssertEqual(items[1].buttons[0].suggestions, WatchSuggestions.instead)
        XCTAssertEqual(items[1].subtitle, "Claude — Agent is waiting for you")
    }

    func testAPressFromTheWatchIsTheSameAnswerAsTheButtons() throws {
        let ask = try XCTUnwrap(AgentAlertDialog(payload: dialog))
        var info: [AnyHashable: Any] = ["project": "api", "terminalId": "t1", "statusKey": "claude_t1", "ts": 42,
                                        "serverId": "srv"]
        ask.carry(into: &info)
        let tell = try XCTUnwrap(AgentAnswer(userInfo: info, action: "lpm.answer.input.2", text: "Ask me first"))
        XCTAssertEqual(tell.action, .input)
        XCTAssertEqual(tell.option, "2")
        XCTAssertEqual(tell.dialog, "0123456789abcdef")
        XCTAssertEqual(tell.text, "Ask me first")
        XCTAssertNil(AgentAnswer(userInfo: info, action: "lpm.answer.input.2", text: " "))

        let job = try XCTUnwrap(AgentAlertAsk(payload: ["id": "a1", "question": "go", "type": "confirm",
                                                        "text": "Ship it?"]))
        var asked: [AnyHashable: Any] = ["project": "api", "automationId": "nightly", "serverId": "srv"]
        job.carry(into: &asked)
        let answered = try XCTUnwrap(JobAnswer(content: content("x", title: "API", info: asked), action: "lpm.ask.yes",
                                               text: nil))
        XCTAssertEqual(answered.answers["go"] as? Bool, true)
        XCTAssertEqual(answered.jobId, "nightly")
    }

    func testRequestsAndRepliesCrossAsJSON() throws {
        let request = WatchRequest.answer(item: "n1", action: "lpm.answer.reply", text: "Run the tests")
        XCTAssertEqual(WatchWire.decode(WatchRequest.self, from: WatchWire.message(request)), request)
        let plan = WatchPlan(id: "p1", title: "3 steps", lines: ["Start api · web"], prompt: "", footnote: "",
                             canRun: true)
        XCTAssertEqual(WatchWire.decode(WatchReply.self, from: WatchWire.message(WatchReply(plan: plan)))?.plan, plan)
        XCTAssertNil(WatchWire.decode(WatchReply.self, from: ["json": "not data"]))
    }

    func testATalkPlanReadsAsTheSheetWordsIt() throws {
        let wording = TalkWording(projects: [Project(["name": "billing-api", "label": "Billing API"])],
                                  agents: [AgentOption(["id": "claude", "label": "Claude Code"])], tabs: [])
        let agent = try XCTUnwrap(TalkPlan(["kind": "agent", "where": "worktree", "project": "billing-api",
                                            "agent": "claude", "prompt": "Fix the login bug"]))
        XCTAssertEqual(wording.lines(agent),
                       ["Worktree Billing API", "Start Claude Code, in the worktree", "When: Now"])
        XCTAssertEqual(wording.footnote(agent), "Nothing runs until you approve")
        let steps = try XCTUnwrap(TalkPlan(["kind": "steps", "where": "here", "steps": [
            ["do": "restart", "project": "billing-api", "services": ["web"]],
        ]]))
        XCTAssertEqual(wording.lines(steps), ["Restart Billing API · web"])
    }
}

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

    private func content(_ category: String, title: String, info: [AnyHashable: Any] = [:],
                         subtitle: String = "Claude — Do you want to proceed?",
                         body: String = "Bash command\nDelete the build\nrm -rf build") -> UNNotificationContent {
        let content = UNMutableNotificationContent()
        content.title = title
        content.subtitle = subtitle
        content.body = body
        content.categoryIdentifier = category
        content.userInfo = info
        return content
    }

    func testEachAnswerableNotificationListsWithItsOwnButtonsPromptsFirst() throws {
        let ask = try XCTUnwrap(AgentAlertDialog(payload: dialog))
        let permission = try XCTUnwrap(ask.category(offering: ["allow", "deny", "input"]))
        var info: [AnyHashable: Any] = ["project": "api", "terminal": "Claude"]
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
            .init(id: "newer", content: content(reply.identifier, title: "Web", info: ["terminal": "Codex"],
                                                subtitle: "Codex — Agent finished · 4 files, +143 −21",
                                                body: "Added the retry to the upload queue."), date: now),
            .init(id: "plain", content: content("lpm.share.failed", title: "Share"), date: now),
        ], categories: [permission, reply])

        XCTAssertEqual(items.map(\.id), ["older", "newer"])
        XCTAssertEqual(items[0].kind, .permission)
        XCTAssertEqual(items[0].from, "Claude")
        XCTAssertEqual(items[0].headline, "Do you want to proceed?")
        XCTAssertEqual(items[0].details, ["Bash command", "Delete the build", "rm -rf build"])
        XCTAssertEqual(items[0].code, 2)
        XCTAssertEqual(items[0].buttons.map(\.title), ["Tell Claude…", "Allow", "Deny"])
        XCTAssertEqual(items[0].buttons.map(\.written), [true, false, false])
        XCTAssertEqual(items[0].buttons.map(\.destructive), [false, false, true])
        XCTAssertEqual(items[0].buttons[0].suggestions, WatchSuggestions.instead)
        XCTAssertEqual(items[1].kind, .finished)
        XCTAssertEqual(items[1].from, "Codex")
        XCTAssertEqual(items[1].headline, "Added the retry to the upload queue.")
        XCTAssertEqual(items[1].details, ["4 files, +143 −21"])
        XCTAssertNil(items[1].code)
        XCTAssertEqual(items[1].buttons.map(\.title), ["Reply"])
        XCTAssertEqual(items[1].buttons[0].suggestions, WatchSuggestions.reply)
    }

    func testAnAutomationsQuestionLeadsWithTheQuestion() throws {
        let job = try XCTUnwrap(AgentAlertAsk(payload: ["id": "a1", "question": "branch", "type": "choice",
                                                        "options": ["main", "release/2.4"],
                                                        "text": "Which branch should the release go out from?"]))
        let category = try XCTUnwrap(job.category(offering: ["answerJob"]))
        var info: [AnyHashable: Any] = ["project": "api", "automationId": "nightly", "terminal": "Nightly"]
        job.carry(into: &info)
        let items = WatchItems.items([
            .init(id: "ask", content: content(category.identifier, title: "API", info: info,
                                              subtitle: "Nightly — Waiting for your answer",
                                              body: "Which branch should the release go out from?"), date: Date()),
        ], categories: [category])

        XCTAssertEqual(items.first?.kind, .question)
        XCTAssertEqual(items.first?.from, "Nightly")
        XCTAssertEqual(items.first?.headline, "Which branch should the release go out from?")
        XCTAssertEqual(items.first?.details, [])
    }

    func testAPromptsCommandIsTheLineThatRuns() {
        XCTAssertEqual(WatchItems.code(in: ["Environment: local", "Reason: Write out.txt", "$ echo hi > out.txt"]), 2)
        XCTAssertEqual(WatchItems.code(in: ["Bash command", "Write out.txt", "echo hi > out.txt",
                                            "Allow picks “Yes, and don't ask again”"]), 2)
        XCTAssertNil(WatchItems.code(in: ["Edit file", "src/app.ts"]))
        XCTAssertNil(WatchItems.code(in: ["Bash command"]))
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
        let pick = WatchRequest.talkPick(plan: "p1", option: "billing-api")
        XCTAssertEqual(WatchWire.decode(WatchRequest.self, from: WatchWire.message(pick)), pick)
        let plan = WatchPlan(id: "p1", title: "3 steps", icon: "sparkle",
                             steps: [WatchStep(icon: "plus.square.on.square", text: "Which project?", missing: true)],
                             prompt: "Fix it", footnote: "", canRun: false, button: "Approve",
                             pick: WatchPick(title: "Project", options: [WatchOption(id: "api", title: "API")]))
        XCTAssertEqual(WatchWire.decode(WatchReply.self, from: WatchWire.message(WatchReply(plan: plan)))?.plan, plan)
        XCTAssertNil(WatchWire.decode(WatchReply.self, from: ["json": "not data"]))
    }

    func testAReplyFromAnOlderIPhoneIsARealMacs() throws {
        let old = Data(#"{"items":[{"id":"n1","kind":"question","title":"API","from":"Claude","headline":"Ship it?","#.utf8)
            + Data(#""details":[],"date":0,"buttons":[]}]}"#.utf8)
        let reply = try XCTUnwrap(WatchWire.decode(WatchReply.self, from: [WatchWire.key: old]))
        XCTAssertEqual(reply.items?.map(\.id), ["n1"])
        XCTAssertNil(reply.items?.first?.demo)
        XCTAssertNil(reply.noMac)
        let none = WatchReply(items: [], noMac: true)
        XCTAssertEqual(WatchWire.decode(WatchReply.self, from: WatchWire.message(none)), none)
    }

    func testATalkPlanReadsAsTheSheetWordsIt() throws {
        let wording = TalkWording(projects: [Project(["name": "billing-api", "label": "Billing API"])],
                                  agents: [AgentOption(["id": "claude", "label": "Claude Code"])], tabs: [])
        let agent = try XCTUnwrap(TalkPlan(["kind": "agent", "where": "worktree", "project": "billing-api",
                                            "agent": "claude", "prompt": "Fix the login bug"]))
        XCTAssertEqual(wording.steps(agent).map(\.text),
                       ["Worktree Billing API", "Start Claude Code, in the worktree", "Now"])
        XCTAssertEqual(wording.steps(agent).map(\.icon), ["plus.square.on.square", "sparkle", "clock"])
        XCTAssertEqual(wording.footnote(agent), "")
        let steps = try XCTUnwrap(TalkPlan(["kind": "steps", "where": "here", "steps": [
            ["do": "restart", "project": "billing-api", "services": ["web"]],
        ]]))
        XCTAssertEqual(wording.steps(steps).map(\.text), ["Restart Billing API · web"])
        XCTAssertEqual(wording.icon(steps), "arrow.clockwise")
        let unplaced = try XCTUnwrap(TalkPlan(["kind": "agent", "where": "here", "agent": "claude", "prompt": "Hi"]))
        XCTAssertEqual(wording.steps(unplaced).first, WatchStep(icon: "plus.square.on.square", text: "Which project?",
                                                                missing: true))
        let untargeted = try XCTUnwrap(TalkPlan(["kind": "send", "tab": "gone", "prompt": "Hi"]))
        XCTAssertEqual(wording.steps(untargeted).first?.text, "Which agent?")
        XCTAssertEqual(wording.steps(untargeted).first?.missing, true)
    }

    @MainActor
    func testWhatAPlanLacksIsChosenOnTheWatch() throws {
        let wording = TalkWording(projects: [Project(["name": "billing-api", "label": "Billing API"]),
                                             Project(["name": "web"])],
                                  agents: [AgentOption(["id": "claude", "label": "Claude Code"])],
                                  tabs: [TalkTab(["key": "t1", "project": "web", "agent": "claude"])])
        let unplaced = try XCTUnwrap(TalkPlan(["kind": "agent", "where": "here", "agent": "claude",
                                               "prompt": "Fix the login bug"]))
        let shown = WatchTalk.shown(unplaced, id: "p1", wording: wording, candidates: ["web"])
        XCTAssertFalse(shown.canRun)
        XCTAssertEqual(shown.pick?.options.map(\.id), ["web", "billing-api"])
        XCTAssertEqual(shown.pick?.options.map(\.title), ["web", "Billing API"])
        XCTAssertNil(WatchTalk.picked(unplaced, option: "elsewhere", from: shown.pick))

        let placed = try XCTUnwrap(WatchTalk.picked(unplaced, option: "billing-api", from: shown.pick))
        let ready = WatchTalk.shown(placed, id: "p1", wording: wording, candidates: ["web"])
        XCTAssertTrue(ready.canRun)
        XCTAssertNil(ready.pick)
        XCTAssertEqual(ready.steps.first?.text, "In Billing API")

        let untargeted = try XCTUnwrap(TalkPlan(["kind": "send", "tab": "gone", "prompt": "Run the tests"]))
        let send = WatchTalk.shown(untargeted, id: "p2", wording: wording, candidates: [])
        XCTAssertEqual(send.pick?.options, [WatchOption(id: "t1", title: "web · Claude Code")])
        let targeted = try XCTUnwrap(WatchTalk.picked(untargeted, option: "t1", from: send.pick))
        XCTAssertEqual(WatchTalk.shown(targeted, id: "p2", wording: wording, candidates: []).steps.first?.text,
                       "Send to web · Claude Code")
    }
}

import UserNotifications
import XCTest
@testable import LpmMobile

// Throwaway: puts three answerable lpm notifications on this simulator so lpm
// Link on a paired Watch simulator has something to list. Deleted after the check.
final class ZZWatchProbeTests: XCTestCase {
    @MainActor
    func testPostForTheWatch() async throws {
        let center = UNUserNotificationCenter.current()
        _ = try await center.requestAuthorization(options: [.alert, .sound, .provisional])
        AgentAnswerSender.registerCategories()

        let dialog = try XCTUnwrap(AgentAlertDialog(payload: [
            "id": "1111aaaa2222bbbb", "question": "Do you want to proceed?",
            "details": ["Bash command", "rm -rf build && npm run build"],
            "allow": "Yes", "allowKey": "1", "inputKey": "2", "input": "Tell Claude",
        ]))
        let permission = try XCTUnwrap(dialog.category(offering: ["allow", "deny", "input"]))
        let ask = try XCTUnwrap(AgentAlertAsk(payload: [
            "id": "a1b2c3d4e5f6", "question": "q1", "type": "choice",
            "text": "Which branch should the release go out from?", "options": ["main", "release/2.4"], "other": true,
        ]))
        let asking = try XCTUnwrap(ask.category(offering: ["answerJob"]))
        for category in [permission, asking] {
            await withCheckedContinuation { done in AlertCategories.register(category) { done.resume() } }
        }

        var info: [AnyHashable: Any] = ["serverId": "srv-probe", "project": "billing-api", "projectLabel": "billing-api",
                                        "target": "terminal", "terminal": "Claude", "terminalId": "t1",
                                        "statusKey": "claude_code_t1", "ts": 1_765_100_000_001]
        dialog.carry(into: &info)
        try await post("probe-permission", category: permission.identifier, title: "billing-api",
                       subtitle: dialog.headline(terminal: "Claude"), body: dialog.body, info: info)

        let reply: [AnyHashable: Any] = ["serverId": "srv-probe", "project": "web", "projectLabel": "web",
                                         "target": "terminal", "terminal": "Codex", "terminalId": "t2",
                                         "statusKey": "codex_t2", "ts": 1_765_100_000_002]
        try await post("probe-reply", category: AgentAnswerAction.replyCategory, title: "web", subtitle: "",
                       body: "Codex — Agent finished · Added the retry to the upload queue.", info: reply)

        var job: [AnyHashable: Any] = ["serverId": "srv-probe", "project": "billing-api", "target": "automation",
                                       "automationId": "nightly"]
        ask.carry(into: &job)
        try await post("probe-ask", category: asking.identifier, title: "billing-api",
                       subtitle: "Nightly release — Waiting for your answer", body: ask.text, info: job)

        try await Task.sleep(for: .seconds(1))
        let delivered = await center.deliveredNotifications().map(\.request.identifier)
        print("PROBE delivered \(delivered.sorted())")
        let items = await WatchItems.current()
        print("PROBE items \(items.map { "\($0.title): \($0.buttons.map(\.title))" })")
    }

    private func post(_ id: String, category: String, title: String, subtitle: String, body: String,
                      info: [AnyHashable: Any]) async throws {
        let content = UNMutableNotificationContent()
        content.title = title
        content.subtitle = subtitle
        content.body = body
        content.categoryIdentifier = category
        content.userInfo = info
        try await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id, content: content,
                                                                               trigger: nil))
    }
}

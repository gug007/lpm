import UserNotifications
import XCTest
@testable import LpmMobile

/// lpm Link on the Watch in Demo Mode: the demo Mac's alerts list as a real Mac's
/// pushes would, and a press answers the demo Mac.
final class WatchDemoTests: XCTestCase {
    private let terminal = "demo-storefront-claude"
    private let asked = Int(Date().timeIntervalSince1970 * 1000)

    private func demo(waiting: Bool) -> (DemoServer, () -> [[String: Any]]) {
        let server = DemoServer()
        var replies: [[String: Any]] = []
        server.deliver = { text in
            if let o = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] { replies.append(o) }
        }
        if waiting {
            server.demoSetAgentStatus(project: "storefront", entries: [
                ["key": "claude_code_\(terminal)", "value": "Waiting", "priority": 30, "timestamp": asked,
                 "paneID": terminal],
            ])
        }
        return (server, { replies })
    }

    private func reply(_ replies: () -> [[String: Any]], where match: ([String: Any]) -> Bool) async -> [String: Any]? {
        let end = Date().addingTimeInterval(3)
        while Date() < end {
            if let o = replies().last(where: match) { return o }
            try? await Task.sleep(nanoseconds: 50_000_000)
        }
        return nil
    }

    @MainActor
    func testTheDemoMacAlertsWhatWaitsOnAnAnswerAsARealMacPushesIt() throws {
        let (quiet, _) = demo(waiting: false)
        XCTAssertEqual(quiet.demoWatchAlerts().map { $0["key"] as? String }, ["automation:release-notes"])

        let (server, _) = demo(waiting: true)
        let alerts = server.demoWatchAlerts()
        XCTAssertEqual(alerts.map { $0["key"] as? String }, ["claude_code_\(terminal)", "automation:release-notes"])

        let agent = alerts[0]
        XCTAssertEqual(agent["serverId"] as? String, DemoServer.serverId)
        XCTAssertEqual(agent["terminal"] as? String, "Claude")
        XCTAssertEqual(agent["terminalId"] as? String, terminal)
        XCTAssertEqual(agent["ts"] as? Int, asked)
        XCTAssertEqual(agent["actions"] as? [String], ["pick", "input"])
        let dialog = try XCTUnwrap(agent["dialog"] as? [String: Any])
        XCTAssertEqual(dialog["id"] as? String, "demo-cart-badge")
        XCTAssertEqual((dialog["choices"] as? [[String: Any]])?.map { $0["label"] as? String },
                       ["Yes, update it", "Not now"])
        XCTAssertEqual(dialog["inputKey"] as? String, "3")

        let job = alerts[1]
        XCTAssertEqual(job["target"] as? String, "automation")
        XCTAssertEqual(job["automationId"] as? String, "release-notes")
        XCTAssertEqual(job["actions"] as? [String], ["answerJob"])
        let ask = try XCTUnwrap(job["ask"] as? [String: Any])
        XCTAssertEqual(ask["type"] as? String, "confirm")
        XCTAssertEqual(ask["yes"] as? String, "Publish")
        XCTAssertEqual(ask["no"] as? String, "Not yet")
    }

    @MainActor
    func testTheWatchListsTheDemoAlertsWithTheirOwnButtons() {
        let (server, _) = demo(waiting: true)
        let alerts = WatchDemoItems.alerts(server.demoWatchAlerts())
        let items = WatchItems.items(alerts.map(\.shown), categories: Set(alerts.compactMap(\.category)))

        XCTAssertEqual(items.map(\.id), ["demo:claude_code_\(terminal)", "demo:automation:release-notes"])
        XCTAssertEqual(items.map(\.kind), [.question, .question])
        XCTAssertEqual(items.map(\.demo), [true, true])
        XCTAssertEqual(items[0].from, "Claude")
        XCTAssertEqual(items[0].headline, "Update the cart badge to match the new checkout flow?")
        XCTAssertEqual(items[0].buttons.filter { !$0.written }.map(\.title), ["Yes, update it", "Not now"])
        XCTAssertEqual(items[0].buttons.filter(\.written).count, 1)
        XCTAssertEqual(items[1].headline, "Publish the v2.4 release notes to the blog?")
        XCTAssertEqual(items[1].buttons.map(\.title), ["Publish", "Not yet"])
    }

    /// The projects list as the phone reads it off the demo Mac.
    @MainActor
    func testAnAgentIsAtWorkFromTheStart() throws {
        let gateway = try XCTUnwrap(DemoServer().world.project(named: "api-gateway"))
        XCTAssertEqual(gateway.status.map(\.value), ["Running"])
        XCTAssertLessThan(gateway.status[0].turnStart, asked)
    }

    @MainActor
    func testAPressOnADemoAlertAnswersTheDemoMacAndTakesItAway() async throws {
        let (server, replies) = demo(waiting: true)
        let alerts = WatchDemoItems.alerts(server.demoWatchAlerts())

        let agent = alerts[0]
        let notNow = try XCTUnwrap(agent.category?.actions.first { $0.title == "Not now" })
        let answer = try XCTUnwrap(AgentAnswer(userInfo: agent.shown.content.userInfo,
                                               action: notNow.identifier, text: nil))
        XCTAssertEqual(answer.serverId, DemoServer.serverId)
        server.receive(Wire.answerAgent(answer, reqId: "w1"))
        let picked = await reply(replies) { $0["reqId"] as? String == "w1" }
        XCTAssertEqual(picked?["ok"] as? Bool, true)

        let job = alerts[1]
        let publish = try XCTUnwrap(job.category?.actions.first { $0.title == "Publish" })
        let jobAnswer = try XCTUnwrap(JobAnswer(content: job.shown.content, action: publish.identifier, text: nil))
        server.receive(Wire.answerJobQuestion(project: jobAnswer.project, jobId: jobAnswer.jobId,
                                              askId: jobAnswer.askId, answers: jobAnswer.answers))
        let answered = await reply(replies) { $0["t"] as? String == "answerJobQuestion" }
        XCTAssertEqual(answered?["ok"] as? Bool, true)

        XCTAssertTrue(server.demoWatchAlerts().isEmpty)
    }
}

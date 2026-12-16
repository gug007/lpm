import UserNotifications
import XCTest
@testable import LpmMobile

/// What the Watch is told of agents the iPhone isn't watching live: who still waits, who
/// works, as of when, and who has moved on. Android's WatchAgentsTest.
final class WatchAgentsTests: XCTestCase {
    private let now = 1_800_000_000_000
    private let minute = 60_000

    private func row(_ key: String, _ state: AgentState, since: Int?, until: Int? = nil,
                     ask: AgentWidgetAsk? = nil) -> AgentWidgetRow {
        AgentWidgetRow(project: "api", key: key, terminalId: "t-\(key)", title: "Tab \(key)", state: state,
                       since: since, until: until, ask: ask, projectLabel: "API")
    }

    private func mac(_ rows: [AgentWidgetRow], listed: Int) -> AgentWidgetMac {
        AgentWidgetMac(id: "srv", rows: rows, listedAt: listed)
    }

    private func pushed(_ agents: [(key: String, state: String, since: Int)], waiting: Int, working: Int,
                        ts: Int) throws -> LiveSnapshot {
        let blob: [String: Any] = ["live": waiting + working > 0, "waiting": waiting, "working": working, "ts": ts,
                                   "agents": agents.map {
                                       ["project": "api", "projectLabel": "API", "terminal": "Tab \($0.key)",
                                        "terminalId": "t-\($0.key)", "key": $0.key, "state": $0.state, "since": $0.since,
                                        "turnStart": $0.since, "endedAt": 0] as [String: Any]
                                   }]
        return try JSONDecoder().decode(LiveSnapshot.self, from: JSONSerialization.data(withJSONObject: blob))
    }

    private func permission(ts: Int) throws -> AgentWidgetAsk {
        try XCTUnwrap(AgentWidgetAsk(push: [
            "status": "Waiting", "ts": ts, "actions": ["allow", "deny", "input"],
            "dialog": ["id": "d1", "question": "Do you want to proceed?", "details": ["Bash command", "rm -rf build"],
                       "allow": "Yes", "allowKey": "1", "inputKey": "2", "input": "Tell Claude"],
        ]))
    }

    func testTheLiveMacsAgentsAreTrueNow() throws {
        let live = mac([row("b", .working, since: now - 3 * minute), row("a", .working, since: now - 12 * minute),
                        row("c", .needsYou, since: now - minute), row("d", .done, since: nil)], listed: 0)
        let agents = WatchAgents(macs: [mac([row("old", .working, since: 1)], listed: now)], live: live, now: now)

        let working = try XCTUnwrap(agents.working)
        XCTAssertEqual(working.agents.map(\.agent), ["Tab a", "Tab b"])
        XCTAssertEqual(working.agents.map(\.project), ["API", "API"])
        XCTAssertEqual(working.agents.map { $0.elapsed(Date(millis: now)) }, ["12m", "3m"])
        XCTAssertNil(WatchAge.asOf(try XCTUnwrap(working.asOf), Date(millis: now)))
        XCTAssertEqual(agents.waiting.map(\.row.key), ["c"])
    }

    func testAnAgentLastSeenWorkingSaysWhenAndThenGoes() throws {
        let left = now - 40 * minute
        let agents = WatchAgents(macs: [mac([row("a", .working, since: left - 5 * minute)], listed: left)], now: now)
        let working = try XCTUnwrap(agents.working)
        let at = Date(millis: now)
        XCTAssertEqual(WatchAge.asOf(try XCTUnwrap(working.asOf), at), "As of 40m ago")
        XCTAssertEqual(working.agents[0].elapsed(at), "5m")

        XCTAssertNil(working.at(Date(millis: now + 90 * minute)))
        XCTAssertNil(WatchAgents(macs: [mac([row("a", .working, since: 1)], listed: now - 3 * 60 * minute)], now: now).working)
    }

    func testAnAlertAboutOneAgentDoesntVouchForAnother() throws {
        var mac = mac([row("a", .working, since: now - 70 * minute), row("b", .done, since: nil, until: now - minute)],
                      listed: now - 60 * minute)
        mac.seenAt = now - minute
        let working = try XCTUnwrap(WatchAgents(macs: [mac], now: now).working)
        XCTAssertEqual(working.asOf, Date(millis: now - 60 * minute))
    }

    func testTheMacsLastPushReplacesWhatTheAppLeft() throws {
        let left = now - 30 * minute
        let saved = mac([row("a", .working, since: left), row("b", .needsYou, since: left - minute),
                         row("c", .needsYou, since: now - minute, ask: try permission(ts: now - minute))], listed: left)
        let push = try pushed([("b", "Running", now - 5 * minute)], waiting: 0, working: 1, ts: now - 5 * minute)
        let agents = WatchAgents(macs: [saved], pushed: ["srv": push], now: now)

        XCTAssertEqual(agents.working?.agents.map(\.agent), ["Tab b"])
        XCTAssertEqual(agents.working?.asOf, Date(millis: now - 5 * minute))
        XCTAssertEqual(agents.waiting.map(\.row.key), ["c"], "an alert since the push still stands")

        let older = try pushed([("a", "Waiting", left - minute)], waiting: 1, working: 0, ts: left - minute)
        XCTAssertEqual(WatchAgents(macs: [saved], pushed: ["srv": older], now: now).waiting.map(\.row.key), ["c", "b"])
    }

    func testAnAgentWithdrawnSinceTheMacsLastPushStaysGone() throws {
        let push = try pushed([("a", "Waiting", now - 9 * minute), ("b", "Running", now - 9 * minute)],
                              waiting: 1, working: 1, ts: now - 5 * minute)
        var saved = mac([], listed: now - 30 * minute)
        saved.cleared = [row("a", .needsYou, since: nil).identity: now - 2 * minute]
        let agents = WatchAgents(macs: [saved], pushed: ["srv": push], now: now)
        XCTAssertEqual(agents.waiting, [])
        XCTAssertEqual(agents.working?.agents.map(\.agent), ["Tab b"])

        saved.cleared = [row("a", .needsYou, since: nil).identity: now - 8 * minute]
        XCTAssertEqual(WatchAgents(macs: [saved], pushed: ["srv": push], now: now).waiting.count, 1)
    }

    func testAPushThatCountsMoreThanItNamesSaysHowMany() throws {
        let saved = mac([row("w5", .needsYou, since: now - 50 * minute)], listed: now - 45 * minute)
        let named = (1...4).map { (key: "w\($0)", state: "Waiting", since: now - $0 * minute) }
        let push = try pushed(named, waiting: 5, working: 3, ts: now - minute)
        let agents = WatchAgents(macs: [saved], pushed: ["srv": push], now: now)

        XCTAssertEqual(agents.waiting.map(\.row.key), ["w1", "w2", "w3", "w4", "w5"])
        let working = try XCTUnwrap(agents.working)
        XCTAssertEqual(working.count, 3)
        XCTAssertEqual(working.agents, [])
        XCTAssertFalse(agents.movedOn(macId: "srv", project: "api", key: "w6", blocks: true, at: now - 2 * minute))
    }

    func testAWaitWithNoWordForSixHoursIsntSaid() {
        let agents = WatchAgents(macs: [mac([row("a", .needsYou, since: now - 7 * 60 * minute)],
                                            listed: now - 7 * 60 * minute)], now: now)
        XCTAssertEqual(agents.waiting, [])
    }

    func testAnAgentJustAnsweredIsAtWorkUntilItsMacSaysMore() {
        let live = mac([row("a", .needsYou, since: now - minute)], listed: 0)
        let id = WatchAgents.identity("srv", "api", "a")
        XCTAssertEqual(WatchAgents(macs: [], live: live, answered: [id: now - 2_000], now: now).waiting, [])
        XCTAssertEqual(WatchAgents(macs: [], live: live, answered: [id: now - 2_000], now: now).working?.count, 1)
        XCTAssertEqual(WatchAgents(macs: [], live: live, answered: [id: now - 20_000], now: now).waiting.count, 1)
        XCTAssertEqual(WatchAgents(macs: [], live: live, answered: [id: now - 2 * minute], now: now).waiting.count, 1)
    }

    private func note(_ id: String, key: String, ts: Int) throws -> (WatchItems.Shown, UNNotificationCategory) {
        let content = UNMutableNotificationContent()
        let category = AgentAlertContent.fill(content, from: [
            "serverId": "srv", "project": "api", "projectLabel": "API", "terminal": "Tab \(key)",
            "terminalId": "t-\(key)", "key": key, "status": "Waiting", "ts": ts, "actions": ["allow", "deny", "input"],
            "dialog": ["id": "d1", "question": "Do you want to proceed?", "details": ["Bash command", "rm -rf build"],
                       "allow": "Yes", "allowKey": "1", "inputKey": "2", "input": "Tell Claude"],
        ])
        return (WatchItems.Shown(id: id, content: content, date: Date(millis: ts)), try XCTUnwrap(category))
    }

    func testClearingItsNotificationLeavesAWaitingAgentOnTheWatch() throws {
        let ts = now - 3 * minute
        let saved = mac([row("a", .needsYou, since: ts, ask: try permission(ts: ts))], listed: now - 10 * minute)
        let agents = WatchAgents(macs: [saved], now: now)
        let (shown, category) = try note("n1", key: "a", ts: ts)

        let noted = WatchItems.items([shown], categories: [category], agents: agents)
        XCTAssertEqual(noted.map(\.id), ["n1"], "listed once, by its notification")

        let cleared = WatchItems.items([], categories: [], agents: agents)
        XCTAssertEqual(cleared.count, 1)
        XCTAssertTrue(WatchItems.isAgent(cleared[0].id))
        for (kept, was) in zip(cleared[0].buttons, noted[0].buttons) { XCTAssertEqual(kept, was) }
        XCTAssertEqual(cleared[0].buttons.count, noted[0].buttons.count)
        XCTAssertEqual(cleared[0].kind, .permission)
        XCTAssertEqual([cleared[0].title, cleared[0].from, cleared[0].headline],
                       [noted[0].title, noted[0].from, noted[0].headline])
        XCTAssertEqual(cleared[0].details, noted[0].details)
        XCTAssertEqual(cleared[0].asOf, Date(millis: ts))
    }

    func testAnAgentAnsweredElsewhereLeavesTheWatch() throws {
        let (shown, category) = try note("n1", key: "a", ts: now - 10 * minute)
        let live = mac([row("a", .working, since: now - 12 * minute)], listed: 0)
        XCTAssertEqual(WatchItems.items([shown], categories: [category],
                                        agents: WatchAgents(macs: [], live: live, now: now)), [])

        let push = try pushed([("a", "Running", now - minute)], waiting: 0, working: 1, ts: now - minute)
        XCTAssertEqual(WatchItems.items([shown], categories: [category],
                                        agents: WatchAgents(macs: [], pushed: ["srv": push], now: now)), [])

        let before = try pushed([("a", "Running", now - 12 * minute)], waiting: 0, working: 1, ts: now - 12 * minute)
        XCTAssertEqual(WatchItems.items([shown], categories: [category],
                                        agents: WatchAgents(macs: [], pushed: ["srv": before], now: now)).map(\.id), ["n1"])
    }

    func testAWaitThePhoneCantReadListsWithoutButtons() throws {
        let live = mac([row("a", .needsYou, since: now - minute)], listed: 0)
        let item = try XCTUnwrap(WatchItems.items([], categories: [],
                                                  agents: WatchAgents(macs: [], live: live, now: now)).first)
        XCTAssertEqual(item.headline, "Waiting for you")
        XCTAssertEqual(item.kind, .question)
        XCTAssertEqual(item.buttons, [])
    }

    func testAPressWithoutANotificationIsTheSameAnswer() throws {
        let ts = now - 3 * minute
        let saved = mac([row("a", .needsYou, since: ts, ask: try permission(ts: ts))], listed: 0)
        let agent = try XCTUnwrap(WatchAgents(macs: [saved], now: now).waiting.first)
        let info = try note("n1", key: "a", ts: ts).0.content.userInfo
        for (action, text) in [("lpm.answer.allow", nil), ("lpm.answer.deny", nil), ("lpm.answer.input.2", "Ask first")] {
            XCTAssertEqual(try XCTUnwrap(AgentAnswer(agent, action: action, text: text)),
                           try XCTUnwrap(AgentAnswer(userInfo: info, action: action, text: text)))
        }
        XCTAssertNil(AgentAnswer(agent, action: "lpm.answer.input.2", text: " "))
        XCTAssertNil(AgentAnswer(agent, action: "lpm.answer.reply", text: "Go"))
    }

    func testAnAnswerSettlesTheWaitItWasFor() throws {
        let ts = now - minute
        var macs = [mac([row("a", .needsYou, since: ts, ask: try permission(ts: ts))], listed: 0)]
        let wait = AgentWidgetWait(serverId: "srv", project: "api", key: "a", ts: ts)
        XCTAssertFalse(macs.settle(AgentWidgetWait(serverId: "srv", project: "api", key: "a", ts: ts - 1), .sent, now: now))
        XCTAssertTrue(macs.settle(wait, .refused("It asks something else."), now: now))
        let refused = try XCTUnwrap(WatchItems.items([], categories: [], agents: WatchAgents(macs: macs, now: now)).first)
        XCTAssertEqual(refused.buttons, [])
        XCTAssertEqual(refused.headline, "Waiting for you")

        XCTAssertTrue(macs.settle(wait, .sent, now: now))
        let after = WatchAgents(macs: macs, now: now)
        XCTAssertEqual(after.waiting, [])
        XCTAssertEqual(after.working?.agents.first?.asOf, Date(millis: now))
    }

    func testARequestFromBeforeWorkingStillReads() throws {
        let old = Data(#"{"items":[],"updated":0}"#.utf8)
        XCTAssertEqual(try JSONDecoder().decode(WatchReply.self, from: old).items, [])
        let reply = WatchReply(items: [], working: WatchWorking(
            agents: [WatchWorker(id: "1", project: "API", agent: "Claude", since: nil, asOf: Date(millis: now))]))
        XCTAssertEqual(WatchWire.decode(WatchReply.self, from: WatchWire.message(reply)), reply)
    }
}

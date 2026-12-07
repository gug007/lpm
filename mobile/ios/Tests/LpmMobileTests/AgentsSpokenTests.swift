import XCTest
@testable import LpmMobile

final class AgentsSpokenTests: XCTestCase {
    private let now = 1_000_000_000
    private let labels = ["storefront": "Storefront", "api": "API Gateway"]

    private func row(_ title: String, _ project: String, _ state: AgentState, since: Int? = nil) -> AgentWidgetRow {
        AgentWidgetRow(project: project, key: "\(project)-\(title)", terminalId: "t-\(title)", title: title,
                       state: state, since: since)
    }

    private func say(_ macs: [AgentWidgetMac]) -> String {
        AgentsSpoken.summary(macs: macs, label: { self.labels[$0] ?? $0 }, now: now)
    }

    func testNothingHeardAsksToOpenTheApp() {
        XCTAssertEqual(say([]), "Nothing heard from your computer yet. Open lpm to connect it.")
    }

    func testAQuietMacSaysNothingIsRunning() {
        XCTAssertEqual(say([AgentWidgetMac(id: "m", rows: [], seenAt: now)]),
                       "Nothing needs you, and no agents are running.")
    }

    func testWaitingAgentsAreNamedAndTheRestCounted() {
        let mac = AgentWidgetMac(id: "m", rows: [
            row("Claude", "storefront", .needsYou, since: now - 5_000),
            row("Codex", "api", .working, since: now - 60_000),
            row("Gemini", "api", .working, since: now - 30_000),
            row("Docs", "storefront", .done, since: now - 90_000),
        ], seenAt: now)
        XCTAssertEqual(say([mac]),
                       "Claude in Storefront needs you. 2 agents are working. 1 agent finished.")
    }

    func testPastThreeWaitingTheRestAreCounted() {
        let rows = (1...5).map { row("Agent \($0)", "storefront", .needsYou, since: now - $0 * 1_000) }
        let said = say([AgentWidgetMac(id: "m", rows: rows, seenAt: now)])
        XCTAssertEqual(said, "Agent 5 in Storefront, Agent 4 in Storefront, Agent 3 in Storefront and 2 more need you.")
    }

    func testAProblemIsNamedAndSeveralMacsAreTold() {
        let one = AgentWidgetMac(id: "a", name: "Studio", rows: [row("Claude", "storefront", .error, since: now)],
                                 seenAt: now)
        let two = AgentWidgetMac(id: "b", name: "Server", rows: [row("Codex", "api", .needsYou, since: now)],
                                 seenAt: now)
        XCTAssertEqual(say([one, two]),
                       "Codex in API Gateway on Server needs you. Claude in Storefront on Studio hit a problem.")
    }

    func testAnOldListSaysWhenItWasHeard() {
        let mac = AgentWidgetMac(id: "m", rows: [row("Codex", "api", .working, since: now)],
                                 seenAt: now - 25 * 60_000)
        XCTAssertEqual(say([mac]), "Nothing needs you. 1 agent is working. As of 25 minutes ago.")
    }

    func testTheAgentsControlLine() {
        XCTAssertEqual(AgentCounts(needsYou: 1, working: 3).line, "1 needs you")
        XCTAssertEqual(AgentCounts(needsYou: 2, working: 0).line, "2 need you")
        XCTAssertEqual(AgentCounts(needsYou: 0, working: 3).line, "3 working")
        XCTAssertEqual(AgentCounts(needsYou: 0, working: 0).line, "Nothing needs you")
    }
}

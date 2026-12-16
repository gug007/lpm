import XCTest
@testable import LpmMobile

final class AgentSwitcherTests: XCTestCase {
    private func row(_ id: String, _ state: AgentState, tab: String?, seenAt: Int? = nil) -> ProjectAgentRow {
        ProjectAgentRow(id: id, state: state, title: id, provider: "Claude Code", terminalId: tab, since: 1,
                        seenAt: seenAt)
    }

    private var listed: [AgentSwitcher.Listed] {
        [
            AgentSwitcher.Listed(project: "storefront", label: "storefront", rows: [
                row("claude", .done, tab: "t1"),
                row("codex", .needsYou, tab: "t2"),
            ]),
            AgentSwitcher.Listed(project: "api", label: "API", rows: [
                row("gemini", .working, tab: "t3"),
                row("untabbed", .needsYou, tab: nil),
                row("old", .done, tab: "t4", seenAt: 5),
                row("broke", .error, tab: "t5"),
            ]),
        ]
    }

    func testARowIsCalledWhatItsTabIsElseWhatItsStatusSaysElseItsAgent() {
        let project = Project(["name": "api", "statusEntries": [
            ["key": "claude_code_a", "value": "Running", "timestamp": 2, "paneID": "t1", "tab": "Fix login"],
            ["key": "claude_code_b", "value": "Running", "timestamp": 1, "paneID": "t2"],
        ]])
        XCTAssertEqual(projectAgentRows(project, now: 10, tabTitles: [:]).map(\.title), ["Fix login", "Claude Code"])
        XCTAssertEqual(projectAgentRows(project, now: 10, tabTitles: ["t1": "Renamed"]).map(\.title),
                       ["Renamed", "Claude Code"])
    }

    func testGroupsPutWhatNeedsYouFirstAndLeaveOutAgentsWithNoTab() {
        let groups = AgentSwitcher.groups(listed)
        XCTAssertEqual(groups.map(\.title), ["Needs you", "Problem", "Working", "Done"])
        XCTAssertEqual(groups.map { $0.agents.map(\.row.id) }, [["codex"], ["broke"], ["gemini"], ["claude", "old"]])
        XCTAssertEqual(groups.flatMap(\.agents).first?.projectLabel, "storefront")
    }

    func testASeenAgentListsUnderItsStateAndIdleOnesUnderDone() {
        let groups = AgentSwitcher.groups([
            AgentSwitcher.Listed(project: "p", label: "p", rows: [
                row("seen", .error, tab: "t", seenAt: 3), row("quiet", .idle, tab: "u"),
            ]),
        ])
        XCTAssertEqual(groups.map(\.title), ["Problem", "Done"])
    }

    func testStepGoesRoundTheMenuOrder() {
        let groups = AgentSwitcher.groups(listed)
        XCTAssertEqual(AgentSwitcher.step(groups, from: "t2", project: "storefront", by: 1)?.terminalId, "t5")
        XCTAssertEqual(AgentSwitcher.step(groups, from: "t2", project: "storefront", by: -1)?.terminalId, "t4")
        XCTAssertEqual(AgentSwitcher.step(groups, from: "t4", project: "api", by: 1)?.terminalId, "t2")
    }

    func testStepFromATabTheMenuDoesNotListStartsAtAnEnd() {
        let groups = AgentSwitcher.groups(listed)
        XCTAssertEqual(AgentSwitcher.step(groups, from: "shell", project: "storefront", by: 1)?.terminalId, "t2")
        XCTAssertEqual(AgentSwitcher.step(groups, from: "shell", project: "storefront", by: -1)?.terminalId, "t4")
    }

    func testStepWithOnlyTheTabOnScreenGoesNowhere() {
        let groups = AgentSwitcher.groups([AgentSwitcher.Listed(project: "p", label: "p", rows: [row("a", .working, tab: "t")])])
        XCTAssertNil(AgentSwitcher.step(groups, from: "t", project: "p", by: 1))
    }

    func testDetailNamesTheProjectAndHowLong() {
        let agent = SwitchableAgent(project: "api", projectLabel: "API", terminalId: "t",
                                    row: ProjectAgentRow(id: "a", state: .needsYou, title: "a", provider: "",
                                                         since: 0))
        XCTAssertEqual(agent.detail(now: 22_000), "API · 22s")
    }
}

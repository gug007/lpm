import XCTest
@testable import LpmMobile

final class AgentTabFactsTests: XCTestCase {
    private let hour = 3_600_000

    private func project(_ entries: [[String: Any]], scheduled: [String] = []) -> Project {
        Project(["name": "api", "statusEntries": entries, "scheduledPanes": scheduled])
    }

    private func rows(_ entries: [[String: Any]], now: Int = 1_000_000) -> [ProjectAgentRow] {
        projectAgentRows(project(entries), now: now, tabTitles: [:])
    }

    func testAForkReadsItsNumberInFrontOfItsNameAlone() {
        XCTAssertEqual(withoutForkSuffix("Fix login · fork"), "Fix login")
        XCTAssertEqual(withoutForkSuffix("Fix login · fork 12"), "Fix login")
        XCTAssertEqual(withoutForkSuffix("Fix login · forks"), "Fix login · forks")
        XCTAssertEqual(withoutForkSuffix("Fix login"), "Fix login")
        let term = TerminalInfo(["id": "t1", "label": "Fix login · fork 2", "fork": 2])
        XCTAssertEqual(term.name, "Fix login")
        XCTAssertEqual(TerminalInfo(["id": "t2", "label": "My · fork"]).name, "My · fork")
        let row = withTabFacts(rows([["key": "claude_code_a", "value": "Running", "timestamp": 2, "paneID": "t1",
                                      "tab": "Fix login · fork 2"]]), scheduled: [], forks: ["t1": 2])[0]
        XCTAssertEqual(row.fork, 2)
        XCTAssertEqual(row.name, "Fix login")
        XCTAssertEqual(row.title, "Fix login · fork 2")
    }

    func testOnlyAFinishedAgentReadsAsScheduled() {
        let entries: [[String: Any]] = [
            ["key": "claude_code_a", "value": "Done", "timestamp": 5000, "turnStart": 1000, "endedAt": 5000, "paneID": "t1"],
            ["key": "claude_code_b", "value": "Running", "timestamp": 5000, "paneID": "t2"],
        ]
        let marked = withTabFacts(rows(entries), scheduled: ["t1", "t2"])
        XCTAssertEqual(marked.first { $0.terminalId == "t1" }?.scheduled, true)
        XCTAssertEqual(marked.first { $0.terminalId == "t2" }?.scheduled, false)
        XCTAssertEqual(marked.first { $0.terminalId == "t1" }?.reading(now: 9000), "Scheduled, 4s")
    }

    func testAStatusReplyKeepsTheScheduledTabsAnOlderMacLeavesOut() {
        let listed = project([], scheduled: ["t1"])
        XCTAssertEqual(listed.withStatus([], seen: []).scheduledPanes, ["t1"])
        XCTAssertEqual(listed.withStatus([], seen: [], scheduled: []).scheduledPanes, [])
    }

    func testAPlansLimitCountsDownThenSaysTheAgentCanGoOn() throws {
        let stop = try XCTUnwrap(LimitStop(["kind": "limit", "accountLabel": "Work", "window": "fiveHour", "resetsAt": 7200]))
        let limit = try XCTUnwrap(AgentLimit(stop))
        XCTAssertEqual(limit.headline, "Work hit its 5-hour limit")
        XCTAssertEqual(limit.words(now: Double(hour)), "Limit · 1h")
        XCTAssertEqual(limit.words(now: Double(2 * hour)), "Can go on")
        XCTAssertEqual(AgentLimit(headline: "", resetsAt: 0).words(now: 0), "Limit")
        XCTAssertNil(AgentLimit(LimitStop(["kind": "hold", "accountLabel": "Work"])))

        let stopped: [[String: Any]] = [["key": "claude_code_a", "value": "Error", "timestamp": 5000, "paneID": "t1"]]
        let row = withTabFacts(rows(stopped), scheduled: [], limits: ["t1": limit])[0]
        XCTAssertEqual(row.stateLabel, "Limit")
        XCTAssertEqual(row.reading(now: hour), "Limit · 1h")
        let working: [[String: Any]] = [["key": "claude_code_a", "value": "Running", "timestamp": 5000, "paneID": "t1"]]
        XCTAssertNil(withTabFacts(rows(working), scheduled: [], limits: ["t1": limit])[0].limit)
    }

    func testAPausedAgentSaysWhatItWaitsOn() {
        let one = AgentPause(since: 1, shells: ["npm run build"])
        XCTAssertNil(one.shellsMore)
        XCTAssertEqual(one.wakesLabel, "Goes on by itself when it ends")
        let three = AgentPause(since: 1, shells: ["a", "b", "c"])
        XCTAssertEqual(three.shellsMore, "and 2 more")
        XCTAssertEqual(three.wakesLabel, "Goes on by itself when one ends")
    }

    func testAPausedAgentCountsFromWhenItStopped() {
        let row = rows([["key": "claude_code_a", "value": "Running", "timestamp": 1000, "turnStart": 1000,
                         "pausedAt": 60_000, "shells": ["npm test"], "paneID": "t1"]])[0]
        XCTAssertEqual(row.elapsed(now: 360_000), "5m")
        XCTAssertEqual(row.reading(now: 360_000), "1 shell, 5m")
    }

    func testAFormSaysWhichOfItsQuestionsIsOnScreen() throws {
        func dialog(_ current: Int) throws -> AgentDialog {
            let tabs = ["Color", "Size", "Submit"].enumerated().map { index, label in
                ["label": label, "done": index == 2, "current": index == current]
            }
            let options = [["key": "1", "label": "Small"], ["key": "2", "label": "Large"]]
            return try XCTUnwrap(AgentDialog(["id": "d", "question": "Which?", "options": options, "tabs": tabs]))
        }
        XCTAssertEqual(try dialog(1).step, AgentDialog.Step(number: 2, total: 2, name: "Size"))
        XCTAssertNil(try dialog(2).step)
        XCTAssertNil(try dialog(-1).step)
    }

    func testAFailureIsTheLastTurnsAlone() {
        func item(_ id: String, _ kind: String, _ text: String, notice: String? = nil) -> [String: Any] {
            var o: [String: Any] = ["id": id, "kind": kind, "text": text]
            o["notice"] = notice
            return o
        }
        let failed = [item("0", "prompt", "Go"), item("1", "notice", "API Error: 529", notice: "error")]
        XCTAssertEqual(ConversationNotices.failure(failed.compactMap(ConversationItem.init)), "API Error: 529")
        let again = failed + [item("2", "prompt", "continue"), item("3", "text", "Done")]
        XCTAssertNil(ConversationNotices.failure(again.compactMap(ConversationItem.init)))
    }
}

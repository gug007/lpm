import XCTest
@testable import LpmMobile

final class FolderRollupTests: XCTestCase {
    private func row(_ state: AgentState, seenAt: Int? = nil) -> ProjectAgentRow {
        ProjectAgentRow(id: UUID().uuidString, state: state, title: "Tab", provider: "Claude Code", seenAt: seenAt)
    }

    private func words(_ rows: [ProjectAgentRow]) -> [String] { FolderRollup(rows).parts.map(\.words) }

    func testProblemsComeFirstThenThoseWaitingThenThoseAtWork() {
        XCTAssertEqual(words([row(.working), row(.needsYou), row(.error), row(.needsYou)]),
                       ["1 problem", "2 need you", "1 working"])
        XCTAssertEqual(words([row(.error), row(.error), row(.needsYou)]), ["2 problems", "1 needs you"])
    }

    func testAutomationsCountAsTheirRowsWould() {
        func automation(needsYou: Bool) -> AutomationAtWork {
            AutomationAtWork(jobId: "triage", name: "Triage", project: "blog", needsYou: needsYou,
                             since: nil, running: true, stopping: false)
        }
        let rollup = FolderRollup([row(.needsYou)], automations: [automation(needsYou: true), automation(needsYou: false)])
        XCTAssertEqual(rollup.parts.map(\.words), ["2 need you", "1 working"])
    }

    func testAgentsThatFinishedOrWereLookedAtAddNothing() {
        XCTAssertTrue(FolderRollup([row(.done), row(.idle), row(.error, seenAt: 1)]).isEmpty)
    }
}

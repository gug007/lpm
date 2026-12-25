import XCTest
@testable import LpmMobile

/// An archived agent's row leaves at once, and Undo brings it back until the window passes.
@MainActor
final class AgentArchiveUndoTests: XCTestCase {
    private let model = AppModel()

    private var listed: [String] {
        guard let project = model.projects.first(where: { $0.name == "mobile-app" }) else { return [] }
        return model.listedAgentRows(project, now: Int(Date().timeIntervalSince1970 * 1000), tabTitles: [:]).map(\.id)
    }

    private func finished() throws -> ProjectAgentRow {
        let project = try XCTUnwrap(model.projects.first { $0.name == "mobile-app" })
        let rows = model.listedAgentRows(project, now: Int(Date().timeIntervalSince1970 * 1000), tabTitles: [:])
        return try XCTUnwrap(rows.last { $0.state.isFinished })
    }

    func testUndoListsTheAgentAgainAndLeftAloneItGoes() async throws {
        model.enterDemo()
        defer { model.exitDemo() }
        try await until("the demo's agents are listed") { self.model.canArchiveAgents && self.listed.count == 2 }
        let before = listed
        let agent = try finished()

        model.archiveAgent(agent, project: "mobile-app")
        XCTAssertEqual(listed, before.filter { $0 != agent.id })
        XCTAssertNotNil(model.pendingAgentArchive)
        model.undoAgentArchive()
        XCTAssertEqual(listed, before)
        XCTAssertNil(model.pendingAgentArchive)

        model.archiveAgent(agent, project: "mobile-app")
        model.finishPendingAgentArchive()
        model.undoAgentArchive()
        XCTAssertEqual(listed, before.filter { $0 != agent.id })
    }

    private func until(_ what: String, _ done: () -> Bool) async throws {
        for _ in 0..<100 {
            if done() { return }
            try await Task.sleep(for: .milliseconds(50))
        }
        XCTFail("Timed out before \(what)")
    }
}

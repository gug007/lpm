import XCTest
@testable import LpmMobile

@MainActor
final class AutomationPromptRowsTests: XCTestCase {
    private func lists(project: [[String: Any]]?, global: [[String: Any]]) -> LpmCommandLists {
        var o: [String: Any] = ["global": ["folders": [String](), "commands": global]]
        if let project { o["project"] = ["folders": [String](), "commands": project] }
        return LpmCommandLists(o)
    }

    func testTheProjectsOwnSkillTakesTheGlobalOnesPlace() {
        let rows = lists(
            project: [["name": "review", "scope": "project", "recentRuns": 3]],
            global: [["name": "review", "scope": "global"], ["name": "explain", "scope": "global"]]
        ).slashRows
        XCTAssertEqual(rows.map(\.id), ["lpm:project:review", "lpm:global:explain"])
        XCTAssertEqual(rows[0].recentRuns, 3)
    }

    func testASlashAtTheStartListsTheSkills() {
        let skills = lists(project: nil, global: [
            ["name": "fix-ticket", "argumentHint": "<ticket>"], ["name": "explain"],
        ]).slashRows
        func names(_ prompt: String) -> [String]? { SkillCall.matches(prompt, in: skills)?.map(\.name) }
        XCTAssertEqual(names("/"), ["explain", "fix-ticket"])
        XCTAssertEqual(names("/fix"), ["fix-ticket"])
        XCTAssertEqual(names("/nothing"), [])
        XCTAssertNil(names("/fix-ticket "))
        XCTAssertNil(names("Run /fix"))
        XCTAssertEqual(SkillCall.asks("/fix-ticket ", in: skills), "<ticket>")
        XCTAssertNil(SkillCall.asks("/fix-ticket LPM-1", in: skills))
        XCTAssertNil(SkillCall.asks("/explain", in: skills))
    }

    func testAnAutomationWithNoProjectGetsTheGlobalSkills() async {
        let model = AppModel()
        model.enterDemo()
        defer { model.exitDemo() }
        await until { !model.projects.isEmpty }
        model.openAutomationSkills("storefront")
        model.openAutomationSkills(nil)
        await until { !model.automationSkills(in: "storefront").isEmpty && !model.automationSkills(in: nil).isEmpty }
        XCTAssertTrue(model.automationSkills(in: "storefront").contains { $0.scope == .project })
        XCTAssertTrue(model.automationSkills(in: nil).allSatisfy { $0.scope == .global })
    }

    private func until(_ done: () -> Bool) async {
        for _ in 0..<200 where !done() { try? await Task.sleep(for: .milliseconds(25)) }
    }
}

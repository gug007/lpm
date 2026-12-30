import XCTest
@testable import LpmMobile

/// What a skill's update would change, and the switch that lets agents use a skill
/// on their own.
@MainActor
final class SkillChangesTests: XCTestCase {
    private func object(_ frame: String) throws -> [String: Any] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: Data(frame.utf8)) as? [String: Any])
    }

    func testTheReplyReadsAsTheMacSendsIt() {
        let changes = LpmSkillChanges(["diff": "@@ -1 +1 @@", "others": ["a.md", "b.md"],
                                       "url": "https://github.com/acme/skills", "problem": NSNull()])
        XCTAssertEqual(changes.diff, "@@ -1 +1 @@")
        XCTAssertEqual(changes.othersLine, "2 more files: a.md, b.md")
        XCTAssertEqual(changes.siteTitle, "Open on GitHub")
        XCTAssertNil(changes.problem)
        let unread = LpmSkillChanges(["diff": NSNull(), "others": ["a.md"], "url": NSNull(), "problem": "Couldn't reach it."])
        XCTAssertNil(unread.diff)
        XCTAssertEqual(unread.othersLine, "1 more file: a.md")
        XCTAssertEqual(unread.problem, "Couldn't reach it.")
    }

    func testTheDemoShowsAnUpdateThenTakesIt() async throws {
        let model = AppModel()
        model.enterDemo()
        let store = model.lpmCommands
        await until { model.lpmSkillChangesAvailable }
        let changes = try await store.changes("storefront", name: "find-docs")
        let diff = try XCTUnwrap(changes.diff)
        XCTAssertTrue(diff.contains("\n+Find the official docs for the version this project uses."))
        XCTAssertEqual(changes.others, ["references/sites.md"])
    }

    func testASaveCarriesWhetherAgentsMayUseIt() throws {
        func sent(_ agentsCanUse: Bool?) throws -> [String: Any] {
            let ref = LpmCommandRef(scope: .global, folder: nil, name: "ship")
            let frame = try object(Wire.lpmCommandSave(project: "p", command: ref, description: "", body: "b",
                                                       keepOutOfGit: nil, agentsCanUse: agentsCanUse, previous: nil, reqId: "1"))
            return try XCTUnwrap(frame["command"] as? [String: Any])
        }
        XCTAssertEqual(try sent(true)["agentsCanUse"] as? Bool, true)
        XCTAssertNil(try sent(nil)["agentsCanUse"])
        let on = LpmCommand(["name": "ship", "body": "b", "agentsCanUse": true])
        XCTAssertTrue(LpmCommandDraft.editing(on).agentsCanUse)
        XCTAssertNil(LpmCommand(["name": "ship", "body": "b"]).agentsCanUse)
    }
}

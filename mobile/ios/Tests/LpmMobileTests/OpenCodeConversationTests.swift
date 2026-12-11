import XCTest
@testable import LpmMobile

@MainActor
final class OpenCodeConversationTests: XCTestCase {
    private func model(_ tab: [String: Any]) -> AppModel {
        let model = AppModel()
        model.terminals = ["web": [TerminalInfo(["id": "t1", "project": "web", "label": "A"].merging(tab) { $1 })]]
        return model
    }

    func testReadsATabOnceItsMacListsItWithAConversation() throws {
        let listed = model(["cli": "opencode", "canContinueIn": true])
        let source = try XCTUnwrap(listed.transcriptSource(terminal: "t1", project: "web"))
        XCTAssertEqual(listed.conversationProvider(source), "opencode")

        let one = model(["cli": "opencode", "canContinueIn": false])
        XCTAssertNil(one.transcriptSource(terminal: "t1", project: "web"), "OpenCode 1")
        XCTAssertNotNil(model(["cli": "claude"]).transcriptSource(terminal: "t1", project: "web"))
        XCTAssertNil(model(["cli": "gemini"]).transcriptSource(terminal: "t1", project: "web"))
    }

    func testAFileNamedLastGetsASpaceAfterIt() {
        XCTAssertEqual(OpenCodePrompt.shutFileList("Fix @src/a.ts"), "Fix @src/a.ts ")
        XCTAssertEqual(OpenCodePrompt.shutFileList("@a"), "@a ")
        for same in ["Fix @src/a.ts now", "Mail a@b.co", "/tmp/a@2x.png", ""] {
            XCTAssertEqual(OpenCodePrompt.shutFileList(same), same)
        }
        XCTAssertTrue(model(["cli": "opencode"]).runsOpenCode("t1"))
        XCTAssertFalse(model(["cli": "claude"]).runsOpenCode("t1"))
    }
}

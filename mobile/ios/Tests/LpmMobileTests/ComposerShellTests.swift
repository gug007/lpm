import XCTest
@testable import LpmMobile

/// The desktop's composerShell.test.ts: which messages an agent runs as a shell command.
final class ComposerShellTests: XCTestCase {
    func testTheShellAgentsRunAMessageThatStartsWithABang() {
        for agent in ["claude", "codex", "gemini", "opencode"] {
            XCTAssertTrue(ComposerShell.runsAsShell(agent: agent, text: "!git status"), agent)
            XCTAssertTrue(ComposerShell.runsAsShell(agent: agent, text: "!"), agent)
        }
    }

    func testOnlyTheFirstCharacterCounts() {
        XCTAssertFalse(ComposerShell.runsAsShell(agent: "claude", text: " !ls"))
        XCTAssertFalse(ComposerShell.runsAsShell(agent: "claude", text: "ls !"))
        XCTAssertFalse(ComposerShell.runsAsShell(agent: "claude", text: ""))
    }

    func testOtherAgentsAndPlainShellsDont() {
        XCTAssertFalse(ComposerShell.runsAsShell(agent: "", text: "!ls"))
        XCTAssertFalse(ComposerShell.runsAsShell(agent: "aider", text: "!ls"))
    }
}

import XCTest
@testable import LpmMobile

/// An agent the Mac doesn't have, as the New Tab sheet shows and installs it.
final class MissingAgentTests: XCTestCase {
    func testTheMacSaysWhichAgentsItLacks() {
        let here = AgentOption(["id": "claude"])
        XCTAssertNil(here.missing)
        let gone = AgentOption(["id": "codex", "missing": ["install": "get codex"]])
        XCTAssertEqual(gone.missing, AgentMissing(install: "get codex"))
        let needsNode = AgentOption(["id": "gemini", "missing": ["install": NSNull()]])
        XCTAssertEqual(needsNode.missing, AgentMissing(install: nil))
    }

    func testOnlyACommandThatNamesTheAgentNeedsItThere() {
        for cmd in ["codex", "codex --yolo", "CODEX_HOME=/tmp codex", "cd api && codex"] {
            XCTAssertTrue(startsByName(cmd, agent: "codex"), cmd)
        }
        for cmd in ["/opt/bin/codex", "npx codex", "codex.exe", "npm test"] {
            XCTAssertFalse(startsByName(cmd, agent: "codex"), cmd)
        }
    }

    func testItSaysWhereTheAgentIsMissing() {
        XCTAssertEqual(NewTabMissingAgent.words("Codex", install: "get codex", on: "Studio"),
                       "Codex isn't installed on Studio")
        XCTAssertEqual(NewTabMissingAgent.words("Gemini", install: nil, on: "Studio"),
                       "Gemini isn't installed on Studio. Installing it takes Node.js, which isn't there either.")
    }

    func testAnInstallNamesTheAgentAndNoCommand() throws {
        let sent = Wire.newTerminal(project: "api", install: "codex")
        let frame = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(sent.utf8)) as? [String: String])
        XCTAssertEqual(frame, ["t": "newTerminal", "project": "api", "install": "codex"])
    }
}

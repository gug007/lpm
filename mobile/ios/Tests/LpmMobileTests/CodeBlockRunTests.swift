import XCTest
@testable import LpmMobile

final class CodeBlockRunTests: XCTestCase {
    func testAFenceKeepsTheLanguageItNames() {
        let blocks = MarkdownBlock.parse("Run:\n\n```console\n$ npm test\n```\n\n```\nThanks!\n```")
        guard case .code(let wraps, let language) = blocks[1].kind else { return XCTFail("not code") }
        XCTAssertEqual(language, "console")
        XCTAssertFalse(wraps)
        guard case .code(let prose, let none) = blocks[2].kind else { return XCTFail("not code") }
        XCTAssertEqual(none, "")
        XCTAssertTrue(prose)
    }

    func testOnlyAShellBlockRuns() {
        XCTAssertTrue(ShellCommand.isShell("Bash"))
        XCTAssertTrue(ShellCommand.isShell("console"))
        XCTAssertFalse(ShellCommand.isShell("ts"))
    }

    func testAScriptIsKeptAsItIs() {
        XCTAssertEqual(ShellCommand.commands("cd web\nnpm install\n"), "cd web\nnpm install")
    }

    func testASessionGivesItsCommandsWithoutPromptsOrOutput() {
        let session = "$ git status\nOn branch main\n$ docker run \\\n    -p 80:80 nginx\nUnable to find image"
        XCTAssertEqual(ShellCommand.commands(session), "git status\ndocker run \\\n    -p 80:80 nginx")
    }

    func testTheMacIsAskedForAPlainTerminalWithTheCommandTyped() throws {
        let frame = Wire.newTerminal(project: "web", typed: "npm test")
        let sent = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(frame.utf8)) as? [String: Any])
        XCTAssertEqual(sent["typed"] as? String, "npm test")
        XCTAssertNil(sent["agent"])
        let agent = Wire.newTerminal(project: "web", launch: AgentLaunch(agent: "claude"), typed: "npm test")
        XCTAssertFalse(agent.contains("typed"))
    }
}

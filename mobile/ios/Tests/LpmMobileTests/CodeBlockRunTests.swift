import XCTest
@testable import LpmMobile

final class CodeBlockRunTests: XCTestCase {
    /// The desktop's "opens a path in a code block" in ConversationMarkdown.test.tsx.
    func testABlockLinksThePathsItsLinesNameButNotAWebAddress() {
        let code = "! git commit -F /private/tmp/s/pr200-commit.txt\ncurl https://example.com/a/b.json -o out/b.json"
        let found = MarkdownCodeInfo.paths(in: code[...]).map { String(code[$0]) }
        XCTAssertEqual(found, ["/private/tmp/s/pr200-commit.txt", "out/b.json"])
    }

    func testAFenceKeepsTheLanguageItNames() {
        let blocks = MarkdownBlock.parse("Run:\n\n```console\n$ npm test\n```\n\n```\nThanks!\n```")
        guard case .code(let wraps, let language, let file) = blocks[1].kind else { return XCTFail("not code") }
        XCTAssertEqual(language, "console")
        XCTAssertFalse(wraps)
        XCTAssertNil(file)
        guard case .code(let prose, let none, _) = blocks[2].kind else { return XCTFail("not code") }
        XCTAssertEqual(none, "")
        XCTAssertTrue(prose)
    }

    /// The desktop's codeWrap.test.ts.
    func testCodeOffersWrapOnceALineRunsPastFortyCharacters() {
        let line = { (length: Int) in String(repeating: "x", count: length) }
        XCTAssertFalse(MarkdownCodeInfo.offersWrap(line(40)))
        XCTAssertTrue(MarkdownCodeInfo.offersWrap(line(41)))
        XCTAssertTrue(MarkdownCodeInfo.offersWrap("a\n\(line(41))\nb"))
        XCTAssertTrue(MarkdownCodeInfo.offersWrap("a\nb\n\(line(41))"))
        XCTAssertFalse(MarkdownCodeInfo.offersWrap("\(line(40))\n\(line(40))\n"))
    }

    /// The desktop's codeBlockInfo.test.ts.
    func testAFenceNamesTheFileItShowsOnItsLanguageInItsPlaceOrAfterIt() {
        XCTAssertEqual(MarkdownCodeInfo.of("```ts:src/auth.ts:40").language, "ts")
        XCTAssertEqual(MarkdownCodeInfo.of("```ts:src/auth.ts:40").file, CodeFile(raw: "src/auth.ts", line: 40, col: 0))
        XCTAssertEqual(MarkdownCodeInfo.of("```src/auth.ts").language, "ts")
        XCTAssertEqual(MarkdownCodeInfo.of(#"```ts title="src/auth.ts""#).file?.raw, "src/auth.ts")
        XCTAssertEqual(MarkdownCodeInfo.of("```rust src/main.rs#L12").file, CodeFile(raw: "src/main.rs", line: 12, col: 0))
        XCTAssertNil(MarkdownCodeInfo.of("```shell-session with words").file)
        XCTAssertEqual(MarkdownCodeInfo.of("```").language, "")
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

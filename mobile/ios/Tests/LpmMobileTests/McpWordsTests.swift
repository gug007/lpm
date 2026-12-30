import XCTest
@testable import LpmMobile

/// What removing an MCP server, switching it off and saving over a changed one say
/// and do. The desktop's mcpText.test.ts and mcpDraft.test.ts.
final class McpWordsTests: XCTestCase {
    private func row(_ group: String = "global", agents: [[String: Any]] = [], sources: [[String: Any]] = [],
                     everywhere: Bool = false, problem: [String: Any]? = nil) -> McpServerRow {
        McpServerRow(["key": "\(group):context7", "name": "context7", "group": group, "transport": "stdio",
                      "on": true, "switchable": true, "everywhere": everywhere, "agents": agents, "sources": sources,
                      "problem": problem ?? NSNull(), "editable": true])
    }

    private func source(_ agent: String, _ scope: String, _ path: String) -> [String: Any] {
        ["id": "\(agent):\(scope):\(path)", "agent": agent, "scope": scope, "path": path, "on": true]
    }

    private func agent(_ name: String, on: Bool, everywhere: Bool) -> [String: Any] {
        ["agent": name, "on": on, "everywhere": everywhere, "scope": "user"]
    }

    // MARK: removing

    func testRemovingAGlobalServerNamesItsFilesAndEveryProject() {
        let both = row(sources: [source("claude", "user", "/Users/me/.claude.json"),
                                 source("codex", "user", "/Users/me/.codex/config.toml")])
        XCTAssertEqual(McpWords.removeTitle(both), "Remove context7 from every project?")
        XCTAssertEqual(McpWords.removeBody(both), "It's taken out of ~/.claude.json and ~/.codex/config.toml, "
            + "with any keys written there. Agents already running keep it until they restart.")
    }

    func testRemovingAProjectsServerNamesTheProjectsFiles() {
        let own = row("project", sources: [source("claude", "project", "/Users/me/dev/app/.mcp.json"),
                                           source("codex", "project", "/Users/me/dev/app/.codex/config.toml")])
        XCTAssertEqual(McpWords.removeTitle(own), "Remove context7?")
        XCTAssertEqual(McpWords.files(own), ".mcp.json and .codex/config.toml")
    }

    func testAFileIsNamedOnceFromItsHome() {
        func file(_ paths: String...) -> String {
            McpWords.files(row(sources: paths.map { source("claude", "user", $0) }))
        }
        XCTAssertEqual(file("/home/dev/.claude.json", "/home/dev/.claude.json"), "~/.claude.json")
        XCTAssertEqual(file("C:\\Users\\me\\.claude.json"), "~\\.claude.json")
        XCTAssertEqual(file("/Users/Shared/.claude.json"), "/Users/Shared/.claude.json")
        XCTAssertEqual(file("~/.claude.json", "/Users/me/work/.claude.json", "/Users/me/.codex/config.toml"),
                       "~/.claude.json, ~/work/.claude.json, and ~/.codex/config.toml")
    }

    // MARK: switching

    func testSwitchingItOffSaysCodexStillUsesIt() {
        let now = row(agents: [agent("claude", on: false, everywhere: false), agent("codex", on: true, everywhere: true)])
        let said = McpSwitched(now, on: false, agent: nil)
        XCTAssertEqual(said.text, "context7 is off in Claude Code here.")
        XCTAssertEqual(said.detail, "Codex still uses it in every project.")
        XCTAssertEqual(said.still, .codex)
    }

    func testNothingLeftOnSaysOnlyWhatChanged() {
        let off = row(agents: [agent("claude", on: false, everywhere: false), agent("codex", on: false, everywhere: true)])
        XCTAssertEqual(McpSwitched(off, on: false, agent: nil).text,
                       "context7 is off in this project.")
        XCTAssertNil(McpSwitched(off, on: false, agent: nil).still)
        let on = row(agents: [agent("claude", on: true, everywhere: false), agent("codex", on: true, everywhere: true)])
        XCTAssertEqual(McpSwitched(on, on: true, agent: nil).text,
                       "context7 is on in this project.")
        let codex = row(agents: [agent("codex", on: false, everywhere: true)], everywhere: true)
        XCTAssertEqual(McpSwitched(codex, on: false, agent: nil).text,
                       "context7 is off in every project.")
        XCTAssertEqual(McpSwitched(off, on: false, agent: .codex).text,
                       "context7 is off in Codex in every project.")
    }

    // MARK: restarting

    private func running(_ agent: McpAgent, midTurn: Bool = false) -> McpRunningAgent {
        McpRunningAgent(project: "p", terminal: "t", agent: agent, midTurn: midTurn)
    }

    func testTheOfferNamesOneAgentAndCountsSeveral() {
        XCTAssertNil(McpRestartOffer([], uses: true))
        let one = McpRestartOffer([running(.claude)], uses: true)
        XCTAssertEqual(one?.text, "Claude Code uses it once it restarts.")
        XCTAssertEqual(one?.label, "Restart Claude Code")
        XCTAssertEqual(McpRestartOffer([running(.codex, midTurn: true)], uses: false)?.text,
                       "Codex runs it until it restarts. It's working now, so it restarts when it finishes.")
        let two = McpRestartOffer([running(.claude), running(.codex)], uses: false)
        XCTAssertEqual(two?.text, "2 agents run it until they restart.")
        XCTAssertEqual(two?.label, "Restart 2 agents")
        XCTAssertEqual(McpRestartOffer([running(.claude, midTurn: true), running(.codex)], uses: true)?.text,
                       "2 agents use it once they restart. One is working and restarts when it finishes.")
    }

    func testASwitchReachesTheAgentsItCovers() {
        let both = [agent("claude", on: true, everywhere: false), agent("codex", on: true, everywhere: true)]
        XCTAssertEqual(row(agents: both).switchReaches(nil).agents, [.claude])
        XCTAssertFalse(row(agents: both).switchReaches(nil).everywhere)
        XCTAssertEqual(row(agents: both, everywhere: true).switchReaches(nil).agents, [.claude, .codex])
        XCTAssertEqual(row(agents: both).switchReaches(.codex).agents, [.codex])
        XCTAssertTrue(row(agents: both).switchReaches(.codex).everywhere)
    }

    func testAServerNotUsedYetSaysWhy() {
        func said(_ problem: [String: Any], command: Bool = true) throws -> String {
            McpWords.blocked(try XCTUnwrap(row(problem: problem).problem), runsCommand: command)
        }
        XCTAssertEqual(try said(["kind": "trust"]),
                       "Codex doesn't use it until you trust this folder. Open Codex here and say yes when it asks.")
        XCTAssertTrue(try said(["kind": "approval", "turnedDown": true]).hasPrefix("It was turned down in Claude Code"))
        XCTAssertTrue(try said(["kind": "approval"]).hasSuffix("Check the command below first."))
        XCTAssertTrue(try said(["kind": "approval"], command: false).hasSuffix("Check the address below first."))
    }

    // MARK: saving

    private func form(_ env: [[String: Any]], base: String) -> McpServerForm {
        McpServerForm(["key": "global:context7", "name": "context7", "group": "global", "transport": "stdio",
                       "command": "npx", "env": env, "agents": ["claude"], "base": ["claude:user:default": base]])
    }

    func testAnEditStaysOverTheServerAsItIsNow() {
        let secret: [String: Any] = ["key": "API_KEY", "hidden": true]
        var edit = McpDraft(form([secret], base: "v1"))
        edit.command = "bunx"
        let next = edit.rebased(on: form([secret], base: "v2"))
        XCTAssertEqual(next.command, "bunx")
        XCTAssertEqual(next.input.base, ["claude:user:default": "v2"])
        XCTAssertTrue(next.env[0].hidden)
        XCTAssertTrue(next.isDirty)

        let without = edit.rebased(on: form([], base: "v2"))
        XCTAssertFalse(without.env[0].hidden)
        XCTAssertEqual(without.issue(in: nil)?.text, "Type a value for API_KEY.")

        let gone = edit.rebased(on: nil)
        XCTAssertTrue(gone.isNew)
        XCTAssertNil(gone.input.previous)
    }

    func testAServerSomeAccountsMissCanBeSavedAsItIs() {
        func list(_ kind: String, _ text: String) -> McpServerList {
            McpServerList(["servers": [["key": "global:context7", "name": "context7",
                                        "problem": ["kind": kind, "text": text]]]])
        }
        var d = McpDraft(form([], base: "v1"))
        XCTAssertFalse(d.isDirty)
        XCTAssertTrue(d.missingAccounts(in: list("accounts", "Only in some.")))
        XCTAssertEqual(d.note(in: list("accounts", "Only in some.")), "Only in some.")
        XCTAssertFalse(d.missingAccounts(in: list("differs", "Set up differently in Codex.")))
        XCTAssertEqual(d.note(in: list("differs", "Set up differently in Codex.")),
                       "Set up differently in Codex. Saving here changes it there too.")
        XCTAssertNil(d.note(in: list("secret", "A key.")))
        d.agents = [.codex]
        XCTAssertFalse(d.missingAccounts(in: list("accounts", "Only in some.")))
    }

    func testTheKeyboardFinishingAWordIsNotAPaste() {
        XCTAssertFalse(McpPasteField.isPaste("{"))
        XCTAssertFalse(McpPasteField.isPaste("npx "))
        XCTAssertTrue(McpPasteField.isPaste("claude mcp add gh -- npx"))
        XCTAssertTrue(McpPasteField.isPaste(#"{"command":"npx"}"#))
    }
}

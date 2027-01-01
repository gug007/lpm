import XCTest
@testable import LpmMobile

/// MCP servers: what the phone reads, what a save sends, what the form says is
/// wrong, reading pasted servers, and the demo Mac. The draft and parser cases are
/// the desktop's mcpDraft.test.ts and mcpParse.test.ts.
final class McpServersTests: XCTestCase {
    private let form = McpServerForm([
        "key": "project:postgres", "name": "postgres", "group": "project", "private": false, "transport": "stdio",
        "command": "npx", "args": ["-y", "pg"], "url": "",
        "env": [
            ["key": "PGPASSWORD", "value": NSNull(), "fromShell": NSNull(), "hidden": true],
            ["key": "DATABASE_URL", "value": NSNull(), "fromShell": "DATABASE_URL", "hidden": false],
            ["key": "MODE", "value": "dev ${X}", "fromShell": NSNull(), "hidden": false],
        ],
        "headers": [], "agents": ["claude", "codex"],
        "base": ["claude:project:": "f1", "codex:project:": "f2"], "json": "{}",
    ])

    private let list = McpServerList(["hasProject": true, "servers": [["key": "global:context7"]]])

    private func stdio(_ change: (inout McpDraft) -> Void = { _ in }) -> McpDraft {
        var d = McpDraft.new(hasProject: true)
        d.name = "srv"
        d.command = "node"
        change(&d)
        return d
    }

    private func shell(_ key: String, _ value: String) -> McpEntryDraft {
        McpEntryDraft(key: key, fromShell: true, value: value)
    }

    // MARK: decoding

    func testTheListReadsAsTheMacSendsIt() {
        let reply = McpServersReply([
            "t": "mcpServers", "ok": true, "reqId": 7, "servers": [
                "hasProject": true, "unsupported": NSNull(), "errors": ["~/.codex/config.toml can't be read."],
                "claudeTrusted": true, "codexTrusted": false,
                "servers": [[
                    "key": "global:figma", "name": "figma", "group": "global", "transport": "http",
                    "detail": "https://mcp.figma.com/mcp", "envKeys": [], "headerKeys": ["Authorization"],
                    "on": true, "switchable": true, "everywhere": false,
                    "agents": [["agent": "claude", "on": true, "everywhere": false, "scope": "user"],
                               ["agent": "codex", "on": false, "everywhere": true, "scope": "user"],
                               ["agent": "gemini", "on": true, "everywhere": true, "scope": "user"]],
                    "sources": [["id": "claude:user:default", "agent": "claude", "scope": "user", "account": "default",
                                 "path": "~/.claude.json", "on": true, "fingerprint": "v1"]],
                    "problem": ["kind": "approval", "text": "Claude Code hasn't allowed it yet."], "editable": true,
                ]],
            ],
        ])
        XCTAssertEqual(reply.reqId, "7")
        let servers = try! XCTUnwrap(reply.servers)
        XCTAssertEqual(servers.errors, ["~/.codex/config.toml can't be read."])
        XCTAssertFalse(servers.codexTrusted)
        let row = servers.servers[0]
        XCTAssertEqual(row.transport, .http)
        XCTAssertEqual(row.agents.map(\.agent), [.claude, .codex])
        XCTAssertEqual(row.everywhereAgents.map(\.agent), [.codex])
        XCTAssertEqual(row.problem?.short, "Not allowed yet")
        XCTAssertEqual(row.base, ["claude:user:default": "v1"])
        XCTAssertEqual(row.switchTitle(hasProject: true), "On in this project")
        XCTAssertTrue(row.matches("AUTHOR"))
        XCTAssertFalse(row.matches("postgres"))

        let failed = McpServersReply(["t": "mcpServerSave", "ok": false, "error": "modified", "reqId": "x"])
        XCTAssertEqual(failed.error, "modified")
        XCTAssertEqual(McpServersStore.errorText(MacRequestError.mac("modified")), McpServersStore.changedElsewhere)
        guard case .mcpServersChanged(let project) = Wire.Inbound.parse(#"{"t":"mcpServersChanged","project":""}"#)
        else { return XCTFail("push") }
        XCTAssertEqual(project, "")
    }

    func testAProgramThatIsntThereIsNamedOnTheRowAndTheForm() {
        let row = McpServerRow(["key": "global:db", "name": "db", "group": "global", "transport": "stdio", "problem": [
            "kind": "missing", "text": "uvx isn't installed.", "program": "uvx",
        ]])
        XCTAssertEqual(row.problem?.short, "uvx not found")
        XCTAssertEqual(row.problem.map { McpWords.blocked($0, runsCommand: true) }, "uvx isn't installed.")
        XCTAssertEqual(McpProblem(kind: "missing", text: "", program: "/opt/tools/mcp-db").short, "mcp-db not found")
    }

    func testTheRequestsReadAsTheMacTakesThem() throws {
        func frame(_ s: String) throws -> [String: Any] {
            try XCTUnwrap(JSONSerialization.jsonObject(with: Data(s.utf8)) as? [String: Any])
        }
        let on = try frame(Wire.mcpServerEnabled(project: "p", key: "global:figma", on: false, agent: .codex, reqId: "1"))
        XCTAssertEqual(on["agent"] as? String, "codex")
        XCTAssertEqual(on["on"] as? Bool, false)
        let row = try frame(Wire.mcpServerEnabled(project: "p", key: "k", on: true, agent: nil, reqId: "2"))
        XCTAssertNil(row["agent"])
        let save = try frame(Wire.mcpServerSave(project: "p", server: McpDraft(form).input, reqId: "3"))
        let server = try XCTUnwrap(save["server"] as? [String: Any])
        XCTAssertEqual(server["previous"] as? String, "project:postgres")
        XCTAssertEqual(server["private"] as? Bool, false)
        let env = try XCTUnwrap(server["env"] as? [[String: Any]])
        XCTAssertTrue(env[0]["value"] is NSNull)
        XCTAssertEqual(env[0]["was"] as? String, "PGPASSWORD")
        let remove = try frame(Wire.mcpServerRemove(project: "p", key: "k", base: ["a": "v1"], reqId: "4"))
        XCTAssertEqual(remove["base"] as? [String: String], ["a": "v1"])
    }

    // MARK: the save input (mcpDraft.test.ts)

    func testAHiddenValueGoesBackAsNullNamingWhereItWas() {
        var d = McpDraft(form)
        d.env[0].key = "PG_PASSWORD"
        let input = d.input
        XCTAssertEqual(input.previous, "project:postgres")
        XCTAssertEqual(input.base, form.base)
        XCTAssertEqual(input.env, [
            McpEntryInput(key: "PG_PASSWORD", value: nil, fromShell: nil, was: "PGPASSWORD"),
            McpEntryInput(key: "DATABASE_URL", value: nil, fromShell: "DATABASE_URL", was: nil),
            McpEntryInput(key: "MODE", value: "dev ${X}", fromShell: nil, was: nil),
        ])
        var typed = McpDraft(form)
        typed.env[0].value = "new"
        XCTAssertEqual(typed.input.env[0], McpEntryInput(key: "PGPASSWORD", value: "new", fromShell: nil, was: nil))
    }

    func testASaveSendsOnlyWhatTheTransportUses() {
        let d = stdio { $0.args = " -y \n\n pkg "; $0.url = "https://x"; $0.headers = [.blank("A", "1")] }
        XCTAssertEqual(d.input.args, ["-y", "pkg"])
        XCTAssertEqual(d.input.url, "")
        XCTAssertEqual(d.input.headers, [])
        let h = stdio { $0.transport = .http; $0.url = " https://x.dev/mcp "; $0.env = [.blank("A", "1")] }
        XCTAssertEqual(h.input.command, "")
        XCTAssertEqual(h.input.args, [])
        XCTAssertEqual(h.input.url, "https://x.dev/mcp")
        XCTAssertEqual(h.input.env, [])
        XCTAssertFalse(stdio { $0.group = .global; $0.isPrivate = true }.input.isPrivate)
    }

    func testAFormIsDirtyOnceChanged() {
        let d = McpDraft(form)
        XCTAssertFalse(d.isDirty)
        var fewer = d
        fewer.agents = [.claude]
        XCTAssertTrue(fewer.isDirty)
        XCTAssertFalse(McpDraft.new(hasProject: true).isDirty)
        var named = McpDraft.new(hasProject: true)
        named.name = "x"
        XCTAssertTrue(named.isDirty)
    }

    // MARK: validation

    func testTheFormNamesWhatsMissingOrWrong() {
        XCTAssertEqual(stdio { $0.name = "" }.issue(in: list)?.field, .name)
        XCTAssertTrue(stdio { $0.name = "a b" }.issue(in: list)?.text.contains("letters") == true)
        XCTAssertEqual(stdio { $0.name = "context7"; $0.group = .global }.issue(in: list)?.text,
                       "There's already a server named context7 in Global.")
        XCTAssertNil(stdio { $0.name = "context7" }.issue(in: list))
        XCTAssertEqual(stdio { $0.command = " " }.issue(in: list)?.field, .command)
        XCTAssertEqual(stdio { $0.transport = .http; $0.url = "mcp.dev" }.issue(in: list)?.field, .url)
        XCTAssertEqual(stdio { $0.agents = [] }.issue(in: list)?.field, .agents)
    }

    func testTheFormChecksVariablesAndHeaders() {
        XCTAssertEqual(stdio { $0.env = [.blank("1A", "x")] }.issue(in: list)?.text, "1A can't be a variable name.")
        XCTAssertEqual(stdio { $0.env = [.blank("A", "x"), .blank("a", "y")] }.issue(in: list)?.text, "a is there twice.")
        XCTAssertEqual(stdio { $0.env = [.blank("A", "")] }.issue(in: list)?.text, "Type a value for A.")
        let empty = McpServerList(["hasProject": true])
        XCTAssertEqual(stdio { $0.env = [self.shell("A", "1x")] }.issue(in: empty)?.field, .env)
        XCTAssertNil(stdio { $0.env = [.blank("", "")] }.issue(in: list))
        let h = stdio { $0.transport = .http; $0.url = "https://x.dev"; $0.headers = [.blank("Bad Header", "1")] }
        XCTAssertEqual(h.issue(in: list)?.field, .headers)
        XCTAssertNil(McpDraft(form).issue(in: list))
    }

    func testCodexIsBlockedFromWhatItCantRun() {
        XCTAssertNil(stdio { $0.transport = .sse }.agentBlock(.claude))
        XCTAssertTrue(stdio { $0.transport = .sse }.agentBlock(.codex)?.contains("SSE") == true)
        XCTAssertTrue(stdio { $0.isPrivate = true }.agentBlock(.codex)?.contains("just for you") == true)
        XCTAssertNil(stdio { $0.group = .global; $0.isPrivate = true }.agentBlock(.codex))
        XCTAssertTrue(stdio { $0.env = [self.shell("API_KEY", "MY_KEY")] }.agentBlock(.codex)?
            .contains("API_KEY must come from $API_KEY") == true)
        XCTAssertNil(stdio { $0.env = [self.shell("API_KEY", "API_KEY")] }.agentBlock(.codex))
        XCTAssertEqual(stdio { $0.transport = .sse; $0.url = "https://x.dev/sse" }.issue(in: list)?.field, .agents)
    }

    func testSecretLookingValuesInAProjectsFilesAreAskedAbout() {
        let d = stdio {
            $0.env = [.blank("API_KEY", "abc"), .blank("MODE", "dev"), .blank("BLOB", String(repeating: "x", count: 24)),
                      self.shell("TOKEN", "TOKEN"), .blank("AUTH", "${AUTH}")]
        }
        XCTAssertEqual(d.committedSecrets, ["API_KEY", "BLOB"])
        var mine = d
        mine.isPrivate = true
        XCTAssertEqual(mine.committedSecrets, [])
        var global = d
        global.group = .global
        XCTAssertEqual(global.committedSecrets, [])
        XCTAssertEqual(McpDraft(form).committedSecrets, [])
    }

    func testAKeyKeptAsTextIsNamedWithItsFiles() {
        XCTAssertTrue(McpEntryDraft.blank("API_KEY", "abc").isSecretText)
        XCTAssertTrue(McpEntryDraft.blank("BLOB", String(repeating: "x", count: 24)).isSecretText)
        XCTAssertFalse(McpEntryDraft.blank("API_KEY", "").isSecretText)
        XCTAssertFalse(McpEntryDraft.blank("API_KEY", "${API_KEY}").isSecretText)
        XCTAssertFalse(McpEntryDraft.blank("MODE", "dev").isSecretText)
        XCTAssertFalse(shell("API_KEY", "API_KEY").isSecretText)
        XCTAssertTrue(McpDraft(form).env[0].isSecretText, "a value the Mac kept in the file")

        XCTAssertEqual(stdio { $0.agents = [.claude] }.secretNote, "Plain text in .mcp.json, which is usually committed.")
        XCTAssertEqual(stdio().secretNote, "Plain text in .mcp.json and .codex/config.toml, which are usually committed.")
        XCTAssertEqual(stdio { $0.group = .global; $0.agents = [.claude] }.secretNote, "Plain text in ~/.claude.json.")
        XCTAssertNil(stdio { $0.agents = [] }.secretNote)
    }

    func testReadingFromTheShellNamesAVariableItTakes() {
        var key = McpEntryDraft.blank("API_KEY", "abc")
        key.readFromShell()
        XCTAssertTrue(key.fromShell)
        XCTAssertEqual(key.value, "API_KEY")
        XCTAssertEqual(McpEntryDraft.blank("X-Api-Key", "").shellName, "X_API_KEY")
        XCTAssertEqual(McpEntryDraft.blank("1Password", "").shellName, "_1PASSWORD")
        XCTAssertEqual(McpEntryDraft.blank("", "").shellName, "")
    }

    func testAPastedServerFillsTheForm() {
        let d = McpDraft.new(hasProject: true).withPasted(McpPastedServer(
            name: "my.server", transport: .sse, command: "", args: [], url: "https://a.dev/sse", env: [],
            headers: [McpPastedEntry(key: "Authorization", value: "${TOKEN}")], others: 0))
        XCTAssertEqual(d.name, "my-server")
        XCTAssertEqual(d.transport, .sse)
        XCTAssertEqual(d.agents, [.claude])
        XCTAssertTrue(d.headers[0].fromShell)
        XCTAssertEqual(d.headers[0].value, "TOKEN")
        let kept = stdio { $0.name = "mine" }.withPasted(McpPastedServer(
            name: "theirs", transport: .stdio, command: "x", args: ["y"], url: "", env: [], headers: [], others: 0))
        XCTAssertEqual(kept.name, "mine")
        XCTAssertEqual(kept.args, "y")
    }

    func testTheFooterNamesTheFilesASaveWrites() {
        XCTAssertEqual(stdio().savedIn, "Saved in .mcp.json and .codex/config.toml")
        XCTAssertEqual(stdio { $0.group = .global; $0.agents = [.codex] }.savedIn, "Saved in ~/.codex/config.toml")
        XCTAssertEqual(stdio { $0.isPrivate = true; $0.agents = [.claude] }.savedIn,
                       "Saved in ~/.claude.json (this folder)")
    }

    // MARK: pasting (mcpParse.test.ts)

    func testACommandLineSplitsAsAShellWould() {
        XCTAssertEqual(McpParse.splitCommandLine(#"npx -y "@scope/pkg" --root 'my dir' a\ b"#),
                       ["npx", "-y", "@scope/pkg", "--root", "my dir", "a b"])
        XCTAssertEqual(McpParse.splitCommandLine("run \"\" x \\\n y"), ["run", "", "x", "y"])
        let line = McpParse.fromCommandLine("API_KEY=abc DEBUG= node server.js --port 3")
        XCTAssertEqual(line?.command, "node")
        XCTAssertEqual(line?.args, ["server.js", "--port", "3"])
        XCTAssertEqual(line?.env, [McpPastedEntry(key: "API_KEY", value: "abc"), McpPastedEntry(key: "DEBUG", value: "")])
        XCTAssertEqual(McpParse.fromCommandLine("A=b")?.command, "A=b")
    }

    func testServerJsonFromAnyAgentsDocs() {
        let s = McpParse.parseServerJson(#"{"mcpServers":{"postgres":{"command":"npx","args":["-y","pg"],"env":{"DATABASE_URL":"${DATABASE_URL}"}},"other":{"url":"https://x.dev/mcp"}}}"#)
        XCTAssertEqual(s, McpPastedServer(name: "postgres", transport: .stdio, command: "npx", args: ["-y", "pg"], url: "",
                                          env: [McpPastedEntry(key: "DATABASE_URL", value: "${DATABASE_URL}")],
                                          headers: [], others: 1))
        let figma = McpParse.parseServerJson(#"{"figma": {"type": "http", "url": "https://mcp.figma.com/mcp", "headers": {"X": "1"}}}"#)
        XCTAssertEqual(figma?.name, "figma")
        XCTAssertEqual(figma?.transport, .http)
        XCTAssertEqual(figma?.headers, [McpPastedEntry(key: "X", value: "1")])
        let sse = McpParse.parseServerJson(#"{"type": "sse", "url": "https://a.dev/sse"}"#)
        XCTAssertNil(sse?.name)
        XCTAssertEqual(sse?.transport, .sse)
        XCTAssertEqual(McpParse.parseServerJson(#"{"mcpServers": {"g": {"httpUrl": "https://g.dev/mcp"}}}"#)?.url,
                       "https://g.dev/mcp")
        XCTAssertEqual(McpParse.parseServerJson(#"{"servers": {"gh": {"type": "stdio", "command": "gh-mcp"}}}"#)?.command,
                       "gh-mcp")
        let local = McpParse.parseServerJson(
            #"{"mcp": {"local": {"type": "local", "command": ["bun", "x", "srv"], "environment": {"A": "1"}}}}"#)
        XCTAssertEqual(local?.command, "bun")
        XCTAssertEqual(local?.args, ["x", "srv"])
        XCTAssertEqual(local?.env, [McpPastedEntry(key: "A", value: "1")])
        let fragment = McpParse.parseServerJson(
            #""context7": { "command": "npx", "args": ["-y", "@upstash/context7-mcp"], },"#)
        XCTAssertEqual(fragment?.name, "context7")
        XCTAssertEqual(fragment?.args, ["-y", "@upstash/context7-mcp"])
        XCTAssertNil(McpParse.parseServerJson("not json"))
        XCTAssertNil(McpParse.parseServerJson(#"{"theme": "dark"}"#))
    }

    func testAnMcpAddLineFromAReadme() {
        XCTAssertEqual(McpParse.fromAddCommand("claude mcp add -s user -e API_KEY=abc context7 -- npx -y @upstash/context7-mcp"),
                       McpPastedServer(name: "context7", transport: .stdio, command: "npx",
                                       args: ["-y", "@upstash/context7-mcp"], url: "",
                                       env: [McpPastedEntry(key: "API_KEY", value: "abc")], headers: [], others: 0))
        let pw = McpParse.fromAddCommand("claude mcp add pw npx @playwright/mcp@latest --headless -e X")
        XCTAssertEqual(pw?.command, "npx")
        XCTAssertEqual(pw?.args, ["@playwright/mcp@latest", "--headless", "-e", "X"])
        let figma = McpParse.fromAddCommand(#"claude mcp add --transport http figma https://mcp.figma.com/mcp -H "X-Team: 1""#)
        XCTAssertEqual(figma?.name, "figma")
        XCTAssertEqual(figma?.transport, .http)
        XCTAssertEqual(figma?.url, "https://mcp.figma.com/mcp")
        XCTAssertEqual(figma?.headers, [McpPastedEntry(key: "X-Team", value: "1")])
        let gh = McpParse.fromAddCommand("codex mcp add gh --url https://gh.dev/mcp --bearer-token-env-var GH_TOKEN")
        XCTAssertEqual(gh?.name, "gh")
        XCTAssertEqual(gh?.transport, .http)
        XCTAssertEqual(gh?.headers, [McpPastedEntry(key: "Authorization", value: "Bearer ${GH_TOKEN}")])
        XCTAssertNil(McpParse.fromAddCommand("npx -y thing"))
        XCTAssertNil(McpParse.fromAddCommand("claude mcp list"))
        XCTAssertEqual(McpParse.parsePasted(#"  {"command": "x"}"#)?.command, "x")
        XCTAssertEqual(McpParse.parsePasted("claude mcp add a -- b")?.name, "a")
        XCTAssertEqual(McpParse.parsePasted("claude mcp add a -- b")?.command, "b")
    }

    func testJsonWritesAsJavaScriptWould() {
        let v = OrderedJSON.parse(#"{"b": [1, 2.5, "x\n"], "a": {}, "c": [], "d": {"e": null, "f": true}}"#)
        XCTAssertEqual(v?.text(), #"{"b":[1,2.5,"x\n"],"a":{},"c":[],"d":{"e":null,"f":true}}"#)
        XCTAssertEqual(v?.text(indent: 2), """
        {
          "b": [
            1,
            2.5,
            "x\\n"
          ],
          "a": {},
          "c": [],
          "d": {
            "e": null,
            "f": true
          }
        }
        """)
    }

    // MARK: the demo Mac

    @MainActor
    func testTheDemoMacKeepsServersAsTheDesktopDemoDoes() async throws {
        let server = DemoServer()
        var replies: [[String: Any]] = []
        server.deliver = { text in
            if let o = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] { replies.append(o) }
        }
        func reply(_ t: String, _ reqId: String) async -> [String: Any]? {
            let end = Date().addingTimeInterval(3)
            while Date() < end {
                if let o = replies.last(where: { $0["t"] as? String == t && $0["reqId"] as? String == reqId }) { return o }
                try? await Task.sleep(nanoseconds: 50_000_000)
            }
            return nil
        }
        func list(_ o: [String: Any]?) -> McpServerList? { (o?["servers"] as? [String: Any]).map(McpServerList.init) }

        server.receive(Wire.mcpServers(project: "storefront", reqId: "1"))
        let r1 = await reply("mcpServers", "1")
        let first = try XCTUnwrap(list(r1))
        XCTAssertTrue(first.hasProject)
        XCTAssertEqual(first.servers.map(\.key), ["project:postgres", "global:context7", "global:figma", "global:playwright"])
        let postgres = first.servers[0]
        XCTAssertEqual(postgres.problem, McpProblem(kind: "secret", text: "PGPASSWORD is written in the file as plain text."))
        XCTAssertEqual(postgres.agents.map(\.agent), [.claude])
        let playwright = first.servers[3]
        XCTAssertTrue(playwright.everywhere)
        XCTAssertEqual(playwright.switchTitle(hasProject: true), "On in every project (Codex has no per-project switch)")
        XCTAssertEqual(first.servers[1].everywhereAgents.map(\.agent), [.codex])

        server.receive(Wire.mcpServer(project: "storefront", key: "project:postgres", reqId: "2"))
        let r2 = await reply("mcpServer", "2")
        let pg = McpServerForm(try XCTUnwrap(r2?["form"] as? [String: Any]))
        XCTAssertEqual(pg.env.map(\.hidden), [true, true])
        XCTAssertEqual(pg.env.map(\.value), [nil, nil])
        XCTAssertFalse(pg.json.contains("demo-password-not-real"))
        XCTAssertTrue(pg.json.contains(#""PGPASSWORD": "${PGPASSWORD}""#))

        server.receive(Wire.mcpServer(project: "storefront", key: "global:figma", reqId: "3"))
        let r3 = await reply("mcpServer", "3")
        let figma = McpServerForm(try XCTUnwrap(r3?["form"] as? [String: Any]))
        XCTAssertEqual(figma.headers, [McpFormEntry(key: "Authorization", value: "Bearer ${FIGMA_TOKEN}", fromShell: nil,
                                                    hidden: false)])
        XCTAssertEqual(figma.json, """
        {
          "mcpServers": {
            "figma": {
              "type": "http",
              "url": "https://mcp.figma.com/mcp",
              "headers": {
                "Authorization": "Bearer ${FIGMA_TOKEN}"
              }
            }
          }
        }
        """)

        let context7 = first.servers[1]
        server.receive(Wire.mcpServerEnabled(project: "storefront", key: context7.key, on: false, agent: nil, reqId: "4"))
        let r4 = await reply("mcpServerEnabled", "4")
        let off = try XCTUnwrap(list(r4))
        XCTAssertEqual(off.servers[1].on, false)
        XCTAssertEqual(off.servers[1].agents.map(\.on), [false, true])
        XCTAssertNotNil(replies.first { $0["t"] as? String == "mcpServersChanged" })

        var kept = McpDraft(pg)
        kept.env[1].value = "rotated"
        server.receive(Wire.mcpServerSave(project: "storefront", server: kept.input, reqId: "5"))
        let r5 = await reply("mcpServerSave", "5")
        XCTAssertEqual(r5?["ok"] as? Bool, true)
        server.receive(Wire.mcpServerSave(project: "storefront", server: kept.input, reqId: "6"))
        let r6 = await reply("mcpServerSave", "6")
        XCTAssertEqual(r6?["error"] as? String, "modified")

        var fresh = McpDraft.new(hasProject: true)
        fresh.name = "github"
        fresh.command = "npx"
        fresh.args = "-y\n@modelcontextprotocol/server-github"
        fresh.env = [McpEntryDraft(key: "GITHUB_TOKEN", fromShell: true, value: "GITHUB_TOKEN")]
        server.receive(Wire.mcpServerSave(project: "storefront", server: fresh.input, reqId: "7"))
        let r7 = await reply("mcpServerSave", "7")
        let saved = try XCTUnwrap(list(r7))
        XCTAssertEqual(Array(saved.servers.map(\.key).prefix(2)), ["project:github", "project:postgres"])
        XCTAssertNil(saved.servers[0].problem)

        server.receive(Wire.mcpServerRemove(project: "storefront", key: "project:github", base: saved.servers[0].base,
                                            reqId: "8"))
        let r8 = await reply("mcpServerRemove", "8")
        let removed = try XCTUnwrap(list(r8))
        XCTAssertFalse(removed.servers.contains { $0.key == "project:github" })

        server.receive(Wire.mcpServers(project: "", reqId: "9"))
        let r9 = await reply("mcpServers", "9")
        let global = try XCTUnwrap(list(r9))
        XCTAssertFalse(global.hasProject)
        XCTAssertEqual(global.servers.map(\.key), ["global:context7", "global:figma", "global:playwright"])
        XCTAssertTrue(global.servers[0].everywhere)
        XCTAssertEqual(global.servers[0].switchTitle(hasProject: false),
                       "On in every project (Codex has no per-project switch)")
    }
}

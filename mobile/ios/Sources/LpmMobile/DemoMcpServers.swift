import Foundation

extension DemoWorld {
    /// A value as an agent's file holds it: read from the shell (`${NAME}`), or text.
    struct McpValue {
        var shell: String?
        var text: String?

        var literal: Bool { shell == nil && !(text ?? "").contains("${") }
        var written: String { shell.map { "${\($0)}" } ?? text ?? "" }
    }

    struct McpServer {
        var name: String
        var group: String
        var isPrivate = false
        var transport = "stdio"
        var command = ""
        var args: [String] = []
        var url = ""
        var env: [(String, McpValue)] = []
        var headers: [(String, McpValue)] = []
        var agents = ["claude", "codex"]
        /// Every Claude Code account has it, as a save leaves it.
        var everyAccount = true
        /// Codex's own `enabled`, which covers every project.
        var codexOn = true
        var version = 1
    }

    static let mcpGlobalSeed = [
        McpServer(name: "context7", group: "global", command: "npx", args: ["-y", "@upstash/context7-mcp"]),
        McpServer(name: "figma", group: "global", transport: "http", url: "https://mcp.figma.com/mcp",
                  headers: [("Authorization", McpValue(text: "Bearer ${FIGMA_TOKEN}"))], everyAccount: false),
        McpServer(name: "playwright", group: "global", command: "npx", args: ["@playwright/mcp@latest"],
                  agents: ["codex"]),
    ]

    static let mcpProjectSeed = McpServer(
        name: "postgres", group: "project", command: "npx",
        args: ["-y", "@modelcontextprotocol/server-postgres", "postgresql://localhost:5432/dev"],
        env: [("PGUSER", McpValue(text: "dev")), ("PGPASSWORD", McpValue(text: "demo-password-not-real"))],
        agents: ["claude"])
}

/// MCP servers in Demo Mode (`mcpServers`, `mcpServer`, `mcpServerSave`,
/// `mcpServerRemove`, `mcpServerEnabled`), by the rules the Mac keeps: the global
/// ones every project lists and each project's own, Claude Code switched per
/// project and Codex everywhere, and values written in the file never leaving
/// here. The desktop demo's commands/mcpServers.ts.
extension DemoServer {
    private static let mcpVerbs = ["mcpServers", "mcpServer", "mcpServerSave", "mcpServerRemove", "mcpServerEnabled"]
    /// The programs the sample Mac has.
    private static let installed = ["npx", "node", "npm", "bunx", "docker", "python3"]
    private static let secretKey = "key|token|secret|pass|auth"

    func registerMcpServerHandlers() {
        for verb in Self.mcpVerbs {
            register(verb) { [weak self] o in self?.answerMcp(verb, o) }
        }
    }

    private func answerMcp(_ verb: String, _ o: [String: Any]) {
        let project = o["project"] as? String ?? ""
        let reply = commandReply(verb, project, o) { try mcpReply(verb, project, o) }
        pushAfter(0.2, reply)
        guard reply["ok"] as? Bool == true, verb != "mcpServers", verb != "mcpServer" else { return }
        pushAfter(0.2, ["t": "mcpServersChanged", "project": project])
    }

    private func mcpReply(_ verb: String, _ p: String, _ o: [String: Any]) throws -> [String: Any] {
        let key = o["key"] as? String ?? ""
        switch verb {
        case "mcpServer":
            return ["form": try mcpForm(p, key)]
        case "mcpServerSave":
            try mcpSave(p, o["server"] as? [String: Any] ?? [:])
        case "mcpServerRemove":
            let (group, index) = try mcpFind(p, key)
            mcpEdit(p, group) { $0.remove(at: index) }
        case "mcpServerEnabled":
            try mcpSetOn(p, key, on: o["on"] as? Bool == true, agent: o["agent"] as? String)
        default:
            break
        }
        return ["servers": mcpList(p)]
    }

    // MARK: state

    /// The project's own servers, nil outside a project.
    private func mcpOwn(_ p: String) -> [DemoWorld.McpServer]? {
        guard !p.isEmpty, world.projectIndex(p) != nil else { return nil }
        return world.mcpProjects[p] ?? [DemoWorld.mcpProjectSeed]
    }

    private func mcpServers(_ p: String, _ group: String) -> [DemoWorld.McpServer] {
        group == "global" ? world.mcpGlobal : mcpOwn(p) ?? []
    }

    private func mcpEdit(_ p: String, _ group: String, _ change: (inout [DemoWorld.McpServer]) -> Void) {
        if group == "global" {
            change(&world.mcpGlobal)
        } else if var own = mcpOwn(p) {
            change(&own)
            world.mcpProjects[p] = own
        }
    }

    private func mcpFind(_ p: String, _ key: String) throws -> (String, Int) {
        let parts = key.split(separator: ":", maxSplits: 1, omittingEmptySubsequences: false).map(String.init)
        let group = parts[0]
        let name = parts.count > 1 ? parts[1] : ""
        guard let index = mcpServers(p, group == "global" ? "global" : "project").firstIndex(where: { $0.name == name })
        else { throw DemoCommandError("That server isn't there any more.") }
        return (group == "global" ? "global" : "project", index)
    }

    // MARK: what the phone reads

    private func mcpOn(_ p: String, _ s: DemoWorld.McpServer, _ agent: String) -> Bool {
        agent == "codex" ? s.codexOn : !(world.mcpClaudeOff[p]?.contains(s.name) ?? false)
    }

    private func mcpScope(_ s: DemoWorld.McpServer) -> String {
        s.group == "global" ? "user" : s.isPrivate ? "local" : "project"
    }

    private func mcpSources(_ p: String, _ s: DemoWorld.McpServer) -> [[String: Any]] {
        let root = "~/dev/\(p)"
        let scope = mcpScope(s)
        return s.agents.map { agent in
            let path = s.group == "global"
                ? agent == "claude" ? "~/.claude.json" : "~/.codex/config.toml"
                : agent == "claude" ? s.isPrivate ? "~/.claude.json" : "\(root)/.mcp.json" : "\(root)/.codex/config.toml"
            let account = agent == "claude" && scope != "project" ? "default" : ""
            return ["id": "\(agent):\(scope):\(account)", "agent": agent, "scope": scope, "account": account,
                    "path": path, "on": mcpOn(p, s, agent), "fingerprint": "v\(s.version)"]
        }
    }

    private func mcpRow(_ p: String, _ s: DemoWorld.McpServer) -> [String: Any] {
        let hasProject = mcpOwn(p) != nil
        let claudeHere = { (agent: String) in agent == "claude" && hasProject }
        let switched = s.agents.filter { claudeHere($0) || $0 == "codex" }
        let here = switched.filter { claudeHere($0) || s.group == "project" }
        let targets = here.isEmpty ? switched : here
        let literal = (s.env + s.headers).first { k, v in
            v.literal && k.range(of: Self.secretKey, options: [.regularExpression, .caseInsensitive]) != nil
        }
        let program = s.command.split(separator: " ").first.map(String.init) ?? ""
        let missing = s.transport == "stdio" && !program.isEmpty && !Self.installed.contains(program)
            && s.agents.contains { mcpOn(p, s, $0) }
        let problem = missing
            ? ["kind": "missing", "program": program,
               "text": "\(program) isn't installed, so no agent can start this server. Install it, or change the command."]
            : !s.everyAccount ? ["kind": "accounts", "text": "Only in some of your Claude Code accounts. Save it to add it to all of them."]
            : literal.map { ["kind": "secret", "text": "\($0.0) is written in the file as plain text."] }
        return [
            "key": "\(s.group):\(s.name)", "name": s.name, "group": s.group, "transport": s.transport,
            "detail": s.transport == "stdio" ? ([s.command] + s.args).joined(separator: " ") : s.url,
            "envKeys": s.env.map(\.0), "headerKeys": s.headers.map(\.0),
            "on": targets.isEmpty ? true : targets.allSatisfy { mcpOn(p, s, $0) },
            "switchable": !targets.isEmpty,
            "everywhere": !targets.isEmpty && here.isEmpty,
            "agents": s.agents.map { agent -> [String: Any] in
                ["agent": agent, "on": mcpOn(p, s, agent), "everywhere": !(claudeHere(agent) || s.group == "project"),
                 "scope": mcpScope(s)]
            },
            "sources": mcpSources(p, s),
            "problem": problem ?? NSNull(),
            "editable": true,
        ]
    }

    func mcpList(_ p: String) -> [String: Any] {
        let own = mcpOwn(p)
        let servers = ((own ?? []) + world.mcpGlobal).sorted { a, b in
            a.group == b.group ? a.name.localizedStandardCompare(b.name) == .orderedAscending : a.group == "project"
        }
        return ["hasProject": own != nil, "unsupported": NSNull(), "servers": servers.map { mcpRow(p, $0) },
                "errors": [String](), "claudeTrusted": true, "codexTrusted": true]
    }

    private func mcpForm(_ p: String, _ key: String) throws -> [String: Any] {
        let (group, index) = try mcpFind(p, key)
        let s = mcpServers(p, group)[index]
        let entries = { (vals: [(String, DemoWorld.McpValue)]) in
            vals.map { k, v -> [String: Any] in
                ["key": k, "value": v.shell != nil || v.literal ? NSNull() : v.text ?? "",
                 "fromShell": v.shell ?? NSNull(), "hidden": v.literal]
            }
        }
        let shareable = { (vals: [(String, DemoWorld.McpValue)]) -> OrderedJSON in
            var pairs: [(String, OrderedJSON)] = []
            for (k, v) in vals {
                let text = OrderedJSON.string(v.literal ? "${\(k.uppercased())}" : v.written)
                if let i = pairs.firstIndex(where: { $0.0 == k }) { pairs[i].1 = text } else { pairs.append((k, text)) }
            }
            return .object(pairs)
        }
        var def: [(String, OrderedJSON)] = [("type", .string(s.transport))]
        if s.transport == "stdio" {
            def += [("command", .string(s.command)), ("args", .array(s.args.map(OrderedJSON.string))),
                    ("env", shareable(s.env))]
        } else {
            def.append(("url", .string(s.url)))
            if !s.headers.isEmpty { def.append(("headers", shareable(s.headers))) }
        }
        let json = OrderedJSON.object([("mcpServers", .object([(s.name, .object(def))]))]).text(indent: 2)
        var base: [String: String] = [:]
        for source in mcpSources(p, s) {
            base[source["id"] as? String ?? ""] = source["fingerprint"] as? String ?? ""
        }
        return ["key": key, "name": s.name, "group": s.group, "private": s.isPrivate, "transport": s.transport,
                "command": s.command, "args": s.args, "url": s.url, "env": entries(s.env), "headers": entries(s.headers),
                "agents": s.agents, "base": base, "json": json]
    }

    // MARK: changes

    private func mcpVals(_ input: [[String: Any]], _ old: [(String, DemoWorld.McpValue)]) throws
        -> [(String, DemoWorld.McpValue)] {
        try input.map { e in
            let key = e["key"] as? String ?? ""
            if let shell = e["fromShell"] as? String, !shell.isEmpty { return (key, DemoWorld.McpValue(shell: shell)) }
            if let value = e["value"] as? String { return (key, DemoWorld.McpValue(text: value)) }
            let was = e["was"] as? String ?? key
            guard let kept = old.first(where: { $0.0 == was }) else { throw DemoCommandError("Type a value for \(key).") }
            return (key, kept.1)
        }
    }

    private func mcpSave(_ p: String, _ input: [String: Any]) throws {
        let previous = (input["previous"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        let before = try previous.map { try mcpFind(p, $0) }
        let old = before.map { mcpServers(p, $0.0)[$0.1] }
        if let old, (input["base"] as? [String: String] ?? [:]).values.contains(where: { $0 != "v\(old.version)" }) {
            throw DemoCommandError("modified")
        }
        let group = input["group"] as? String == "global" ? "global" : "project"
        if group == "project" && mcpOwn(p) == nil { throw DemoCommandError("Open a project to add a server to it.") }
        let agents = input["agents"] as? [String] ?? []
        let transport = input["transport"] as? String ?? "stdio"
        if agents.contains("codex") && transport == "sse" { throw DemoCommandError("Codex doesn't support SSE servers.") }
        let name = input["name"] as? String ?? ""
        let taken = mcpServers(p, group).enumerated().contains { i, s in
            s.name == name && !(before?.0 == group && before?.1 == i)
        }
        if taken { throw DemoCommandError("Claude Code already has a server named \(name) there.") }
        let next = DemoWorld.McpServer(
            name: name, group: group, isPrivate: input["private"] as? Bool ?? false, transport: transport,
            command: input["command"] as? String ?? "", args: input["args"] as? [String] ?? [],
            url: input["url"] as? String ?? "",
            env: try mcpVals(input["env"] as? [[String: Any]] ?? [], old?.env ?? []),
            headers: try mcpVals(input["headers"] as? [[String: Any]] ?? [], old?.headers ?? []),
            agents: agents, codexOn: old?.codexOn ?? true, version: (old?.version ?? 0) + 1)
        if let before { mcpEdit(p, before.0) { $0.remove(at: before.1) } }
        mcpEdit(p, group) { $0.append(next) }
    }

    private func mcpSetOn(_ p: String, _ key: String, on: Bool, agent: String?) throws {
        let (group, index) = try mcpFind(p, key)
        let server = mcpServers(p, group)[index]
        let everywhere = mcpRow(p, server)["everywhere"] as? Bool == true
        if agent == "codex" || (everywhere && agent == nil) {
            mcpEdit(p, group) { $0[index].codexOn = on }
            return
        }
        var off = world.mcpClaudeOff[p] ?? []
        if on { off.remove(server.name) } else { off.insert(server.name) }
        world.mcpClaudeOff[p] = off
        if server.group == "project" && server.agents.contains("codex") {
            mcpEdit(p, group) { $0[index].codexOn = on }
        }
    }
}

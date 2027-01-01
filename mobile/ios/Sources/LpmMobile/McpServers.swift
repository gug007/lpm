import Foundation

// MCP servers as the Skills screen's second view shows them (PROTOCOL.md, MCP
// servers): what `mcpServers` answers, and what the edit screen loads and sends
// back. A value written in an agent's file never comes here; the form only learns
// that one is there, and sends null to keep it. The desktop's mcpServers.ts.

enum McpAgent: String, CaseIterable, Identifiable {
    case claude, codex

    var id: String { rawValue }
    var label: String { self == .claude ? "Claude Code" : "Codex" }
}

enum McpGroup: String, CaseIterable, Identifiable {
    case project, global

    var id: String { rawValue }
}

enum McpTransport: String, CaseIterable, Identifiable {
    case stdio, http, sse

    var id: String { rawValue }
    var label: String {
        switch self {
        case .stdio: return "Command"
        case .http: return "HTTP URL"
        case .sse: return "SSE URL"
        }
    }
}

struct McpProblem: Equatable {
    let kind: String
    let text: String
    /// Refused in Claude Code, not just waiting to be allowed.
    var turnedDown = false
    /// `missing`: the program that isn't on the computer, as the server's file names it.
    var program: String? = nil

    /// The chip's few words for the kind, as the desktop's McpProblemChip.
    var short: String {
        if let program {
            return "\(program.split(whereSeparator: { "/\\".contains($0) }).last.map(String.init) ?? program) not found"
        }
        switch kind {
        case "unreadable": return "Can't edit"
        case "approval": return "Not allowed yet"
        case "trust": return "Folder not trusted"
        case "differs": return "Set up differently"
        case "accounts": return "Some accounts"
        case "secret": return "Secret in file"
        case "shadowed": return "Replaced here"
        case "twice": return "Defined twice"
        default: return kind
        }
    }
}

struct McpAgentState: Equatable {
    let agent: McpAgent
    let on: Bool
    /// Its switch changes every project (Codex), not just this one.
    let everywhere: Bool
    let scope: String
}

struct McpSource: Equatable {
    let id: String
    let agent: McpAgent
    let scope: String
    let account: String
    let path: String
    let on: Bool
    let fingerprint: String
}

struct McpServerRow: Equatable, Identifiable {
    let key: String
    let name: String
    let group: McpGroup
    let transport: McpTransport?
    let detail: String
    let envKeys: [String]
    let headerKeys: [String]
    let on: Bool
    let switchable: Bool
    let everywhere: Bool
    let agents: [McpAgentState]
    let sources: [McpSource]
    let problem: McpProblem?
    let editable: Bool

    var id: String { key }
}

struct McpServerList: Equatable {
    let hasProject: Bool
    let unsupported: String?
    let servers: [McpServerRow]
    let errors: [String]
    let claudeTrusted: Bool
    let codexTrusted: Bool

    func rows(in group: McpGroup) -> [McpServerRow] {
        servers.filter { $0.group == group }
    }
}

struct McpFormEntry: Equatable {
    let key: String
    let value: String?
    let fromShell: String?
    let hidden: Bool
}

struct McpServerForm: Equatable {
    let key: String
    let name: String
    let group: McpGroup
    let isPrivate: Bool
    let transport: McpTransport
    let command: String
    let args: [String]
    let url: String
    let env: [McpFormEntry]
    let headers: [McpFormEntry]
    let agents: [McpAgent]
    let base: [String: String]
    let json: String
}

struct McpEntryInput: Equatable {
    let key: String
    let value: String?
    let fromShell: String?
    let was: String?

    var wire: [String: Any] {
        ["key": key, "value": value ?? NSNull(), "fromShell": fromShell ?? NSNull(), "was": was ?? NSNull()]
    }
}

struct McpServerInput: Equatable {
    var name: String
    var previous: String?
    var group: McpGroup
    var isPrivate: Bool
    var transport: McpTransport
    var command: String
    var args: [String]
    var url: String
    var env: [McpEntryInput]
    var headers: [McpEntryInput]
    var agents: [McpAgent]
    var base: [String: String]

    var wire: [String: Any] {
        ["name": name, "previous": previous ?? NSNull(), "group": group.rawValue, "private": isPrivate,
         "transport": transport.rawValue, "command": command, "args": args, "url": url,
         "env": env.map(\.wire), "headers": headers.map(\.wire), "agents": agents.map(\.rawValue), "base": base]
    }
}

/// Every `mcpServer*` reply: the list, or one server's form, or why not.
struct McpServersReply {
    let reqId: String
    let servers: McpServerList?
    let form: McpServerForm?
    let error: String?

    init(_ o: [String: Any]) {
        reqId = Wire.reqIdString(o["reqId"])
        let ok = o["ok"] as? Bool ?? false
        servers = ok ? (o["servers"] as? [String: Any]).map(McpServerList.init) : nil
        form = ok ? (o["form"] as? [String: Any]).map(McpServerForm.init) : nil
        error = ok ? nil : (o["error"] as? String ?? "Couldn't reach the MCP servers on the Mac.")
    }
}

extension McpServerRow {
    init(_ o: [String: Any]) {
        key = o["key"] as? String ?? ""
        name = o["name"] as? String ?? ""
        group = McpGroup(rawValue: o["group"] as? String ?? "") ?? .global
        transport = McpTransport(rawValue: o["transport"] as? String ?? "")
        detail = o["detail"] as? String ?? ""
        envKeys = o["envKeys"] as? [String] ?? []
        headerKeys = o["headerKeys"] as? [String] ?? []
        on = o["on"] as? Bool ?? false
        switchable = o["switchable"] as? Bool ?? false
        everywhere = o["everywhere"] as? Bool ?? false
        agents = (o["agents"] as? [[String: Any]] ?? []).compactMap { a in
            McpAgent(rawValue: a["agent"] as? String ?? "").map {
                McpAgentState(agent: $0, on: a["on"] as? Bool ?? false, everywhere: a["everywhere"] as? Bool ?? false,
                              scope: a["scope"] as? String ?? "")
            }
        }
        sources = (o["sources"] as? [[String: Any]] ?? []).compactMap { s in
            McpAgent(rawValue: s["agent"] as? String ?? "").map {
                McpSource(id: s["id"] as? String ?? "", agent: $0, scope: s["scope"] as? String ?? "",
                          account: s["account"] as? String ?? "", path: s["path"] as? String ?? "",
                          on: s["on"] as? Bool ?? false, fingerprint: s["fingerprint"] as? String ?? "")
            }
        }
        problem = (o["problem"] as? [String: Any]).map {
            McpProblem(kind: $0["kind"] as? String ?? "", text: $0["text"] as? String ?? "",
                       turnedDown: $0["turnedDown"] as? Bool ?? false, program: $0["program"] as? String)
        }
        editable = o["editable"] as? Bool ?? false
    }

    /// Search matches the name, how it's reached, and its variables' and headers' names.
    func matches(_ query: String) -> Bool {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if q.isEmpty { return true }
        return ([name, detail] + envKeys + headerKeys).contains { $0.lowercased().contains(q) }
    }

    /// What the switch says it changes, for its label.
    func switchTitle(hasProject: Bool) -> String {
        if !switchable {
            return hasProject ? "Can't be switched off here" : "Open a project to switch it off there"
        }
        let state = on ? "On" : "Off"
        return everywhere ? "\(state) in every project (Codex has no per-project switch)" : "\(state) in this project"
    }

    /// The agents the switch leaves alone, because theirs covers every project:
    /// switched from the row's menu instead.
    var everywhereAgents: [McpAgentState] {
        everywhere ? [] : agents.filter { $0.everywhere && $0.agent == .codex }
    }

    /// Each source's fingerprint, so a remove refuses a file changed since.
    var base: [String: String] {
        Dictionary(sources.map { ($0.id, $0.fingerprint) }, uniquingKeysWith: { a, _ in a })
    }
}

extension McpServerList {
    init(_ o: [String: Any]) {
        hasProject = o["hasProject"] as? Bool ?? false
        unsupported = o["unsupported"] as? String
        servers = (o["servers"] as? [[String: Any]] ?? []).map(McpServerRow.init)
        errors = o["errors"] as? [String] ?? []
        claudeTrusted = o["claudeTrusted"] as? Bool ?? false
        codexTrusted = o["codexTrusted"] as? Bool ?? false
    }
}

extension McpFormEntry {
    init(_ o: [String: Any]) {
        key = o["key"] as? String ?? ""
        value = o["value"] as? String
        fromShell = o["fromShell"] as? String
        hidden = o["hidden"] as? Bool ?? false
    }
}

extension McpServerForm {
    init(_ o: [String: Any]) {
        key = o["key"] as? String ?? ""
        name = o["name"] as? String ?? ""
        group = McpGroup(rawValue: o["group"] as? String ?? "") ?? .global
        isPrivate = o["private"] as? Bool ?? false
        transport = McpTransport(rawValue: o["transport"] as? String ?? "") ?? .stdio
        command = o["command"] as? String ?? ""
        args = o["args"] as? [String] ?? []
        url = o["url"] as? String ?? ""
        env = (o["env"] as? [[String: Any]] ?? []).map(McpFormEntry.init)
        headers = (o["headers"] as? [[String: Any]] ?? []).map(McpFormEntry.init)
        agents = (o["agents"] as? [String] ?? []).compactMap(McpAgent.init(rawValue:))
        base = o["base"] as? [String: String] ?? [:]
        json = o["json"] as? String ?? ""
    }
}

import Foundation

/// What removing an MCP server and switching it off say: which files, and which
/// agents. They name files, never what's written in them. The desktop's mcpText.ts.
enum McpWords {
    static func removeTitle(_ row: McpServerRow) -> String {
        row.group == .global ? "Remove \(row.name) from every project?" : "Remove \(row.name)?"
    }

    static func removeBody(_ row: McpServerRow) -> String {
        "It's taken out of \(files(row)), with any keys written there. Agents already running keep it until they restart."
    }

    /// The files the server is in, each once.
    static func files(_ row: McpServerRow) -> String {
        var names: [String] = []
        for name in row.sources.map(file) where !names.contains(name) { names.append(name) }
        return and(names)
    }

    /// The file as its reader would find it: from the project's folder, or from ~.
    private static func file(_ source: McpSource) -> String {
        if source.scope == "project" { return source.agent == .claude ? ".mcp.json" : ".codex/config.toml" }
        return source.path.replacingOccurrences(of: home, with: "~", options: .regularExpression)
    }

    // The folders every account on the computer shares sit beside the homes, and are nobody's.
    private static let home = #"^(/(Users/(?!Shared(/|$))|home/)[^/]+|[A-Za-z]:[\\/]Users[\\/](?!Public([\\/]|$))[^\\/]+)"#

    static func and(_ names: [String]) -> String {
        names.formatted(.list(type: .and).locale(Locale(identifier: "en_US")))
    }
}

/// What flipping a server's switch did, from its row as it is afterwards.
struct McpSwitched: Equatable {
    let text: String
    var detail: String?
    /// An agent that still runs it in every project, for a button that turns it off too.
    var still: McpAgent?

    private static let restart = "Restart agents to pick it up."

    /// `agent` when only its own switch was flipped, from the row's menu.
    init(_ row: McpServerRow, on: Bool, agent: McpAgent?) {
        let state = on ? "on" : "off"
        if let agent {
            text = "\(row.name) is \(state) in \(agent.label) in every project. \(Self.restart)"
            return
        }
        guard !on, let left = row.everywhereAgents.first(where: \.on)?.agent else {
            text = "\(row.name) is \(state) \(row.everywhere ? "in every project" : "in this project"). \(Self.restart)"
            return
        }
        let here = McpWords.and(row.agents.filter { !$0.everywhere }.map(\.agent.label))
        text = "\(row.name) is off in \(here) here."
        detail = "\(left.label) still uses it in every project. \(Self.restart)"
        still = left
    }
}

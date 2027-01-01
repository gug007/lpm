import Foundation

/// Another agent tab in the project, as the composer's @ menu offers it. `insert`
/// replaces the "@fragment" verbatim: the tab's name with its id and how to act
/// once it finishes its turn (`lpm when-done`), worded exactly as the desktop's
/// agentMentions.ts writes it (PROTOCOL.md, "Agent mentions").
struct MentionAgent: Identifiable, Equatable {
    let id: String
    let name: String
    let agent: String
    let insert: String
}

/// What the desktop's menus call an agent CLI.
func agentName(_ cli: String) -> String {
    switch cli {
    case "claude": return "Claude Code"
    case "codex": return "Codex"
    case "gemini": return "Gemini"
    case "opencode": return "OpenCode"
    default: return cli
    }
}

extension MentionAgent {
    private static let nameMax = 200

    /// A quote in the name would end it early, and its text sits on one line.
    static func quotable(_ name: String) -> String {
        let flat = name.replacingOccurrences(of: "\"", with: "'")
            .split(whereSeparator: \.isWhitespace).joined(separator: " ")
        return String(flat.prefix(nameMax))
    }

    /// The id the agent's lpm knows the tab by: a paired computer's tab carries
    /// this Mac's marker in front of it.
    static func hostTabId(_ id: String) -> String {
        guard id.hasPrefix("peer-") else { return id }
        let rest = id.dropFirst(5)
        guard rest.count > 9, rest.prefix(8).allSatisfy(\.isHexDigit),
              rest[rest.index(rest.startIndex, offsetBy: 8)] == "-" else { return id }
        return String(rest.dropFirst(9))
    }

    static func text(name: String, agent: String, tab: String) -> String {
        "\"\(quotable(name))\" (\(agent) agent in lpm tab \(tab): lpm status shows what it's doing, "
            + "and lpm when-done \(tab) \"<prompt>\" sends you <prompt> once it finishes its turn)"
    }

    /// The project's agent tabs other than `own`.
    static func list(_ terminals: [TerminalInfo], own: String) -> [MentionAgent] {
        terminals.filter { !$0.cli.isEmpty && $0.id != own }.map { t in
            let agent = agentName(t.cli)
            let name = quotable(t.label).isEmpty ? agent : quotable(t.label)
            return MentionAgent(id: t.id, name: name, agent: agent,
                                insert: text(name: name, agent: agent, tab: hostTabId(t.id)))
        }
    }
}

extension Array where Element == MentionAgent {
    /// Every agent for an empty fragment; otherwise those whose name holds it, ignoring case.
    func matching(_ fragment: String) -> [MentionAgent] {
        fragment.isEmpty ? self : found(by: fragment, word: .agents) { $0.name.localizedCaseInsensitiveContains(fragment) }
    }
}

import Foundation

/// What Claude Code's /status panel says, in its groups (`agentStatus`): the
/// Mac reads it off the tab's terminal.
struct AgentStatusGroup: Equatable {
    let title: String?
    let rows: [AgentStatusRow]

    init(title: String? = nil, rows: [AgentStatusRow]) {
        self.title = title
        self.rows = rows
    }

    init?(_ o: [String: Any]) {
        guard let rows = o["rows"] as? [[String: Any]] else { return nil }
        self.init(title: o["title"] as? String,
                  rows: rows.map { AgentStatusRow(label: $0["label"] as? String ?? "", value: $0["value"] as? String ?? "") })
    }

    /// The groups as plain text, to copy.
    static func text(_ groups: [AgentStatusGroup]) -> String {
        groups.map { group in
            ([group.title].compactMap { $0 } + group.rows.map { $0.label.isEmpty ? $0.value : "\($0.label): \($0.value)" })
                .joined(separator: "\n")
        }.joined(separator: "\n\n")
    }
}

struct AgentStatusRow: Equatable {
    /// Empty for a line with no label, such as a warning.
    let label: String
    let value: String
}

enum AgentStatusReply: Equatable {
    case read([AgentStatusGroup])
    case failed(String)
}

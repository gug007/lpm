import Foundation

func sessionCount(_ count: Int) -> String { count == 1 ? "1 session" : "\(count) sessions" }

/// One line of the Stats screen's projects: a project with its copies added to it, or
/// every removed project together (the desktop's `projectsPanelRows.ts` and `statsGroups.ts`).
struct UsageProjectRow: Identifiable, Equatable {
    let key: String
    let label: String
    let tokens: Int
    let sessions: Int
    /// What was added to it, the busiest first.
    var copies: [UsageProjectRow] = []

    var id: String { key }
    var isRemoved: Bool { key == UsageProjects.removed }
    var sessionsText: String { sessionCount(sessions) }
    var copiesText: String { "+ \(copies.count) \(copies.count == 1 ? "copy" : "copies")" }
}

enum UsageProjects {
    /// The row that adds up every project no longer in lpm.
    static let removed = "Removed projects"
    private static let removedPrefix = removed + "/"

    /// A removed project's name, or nil for one that is still in lpm.
    static func removedName(_ project: String) -> String? {
        project.hasPrefix(removedPrefix) ? String(project.dropFirst(removedPrefix.count)) : nil
    }

    /// The row a project's usage is added to: a copy's is its original's.
    static func group(of project: String, copies: [String: String]) -> String {
        removedName(project) == nil ? copies[project] ?? project : removed
    }

    /// How many projects these are: a copy is part of its original.
    static func count(_ projects: [UsageBreakdown], copies: [String: String]) -> Int {
        Set(projects.map { copies[$0.key] ?? $0.key }).count
    }

    /// The projects, the busiest first and the removed ones last.
    static func rows(_ projects: [UsageBreakdown], copies: [String: String]) -> [UsageProjectRow] {
        let used = projects.filter { $0.tokens.totalTokens > 0 }
        let rows = Dictionary(grouping: used) { group(of: $0.key, copies: copies) }.map { key, members in
            UsageProjectRow(
                key: key,
                label: members.first { $0.key == key }?.label ?? key,
                tokens: members.reduce(0) { $0 + $1.tokens.totalTokens },
                sessions: members.reduce(0) { $0 + $1.sessions },
                copies: members.filter { $0.key != key }.map {
                    UsageProjectRow(key: $0.key, label: removedName($0.key) ?? $0.label,
                                    tokens: $0.tokens.totalTokens, sessions: $0.sessions)
                }.sorted(by: busier)
            )
        }.sorted(by: busier)
        return rows.filter { !$0.isRemoved } + rows.filter(\.isRemoved)
    }

    private static func busier(_ a: UsageProjectRow, _ b: UsageProjectRow) -> Bool {
        a.tokens == b.tokens ? a.key < b.key : a.tokens > b.tokens
    }
}

import Foundation

/// What an agent tab left for you: the answer a finished turn ended on. A
/// question waiting on you isn't one: it shows, and is answered, under its project.
/// Unread until its agent is seen, by opening its tab or marking it read, which is
/// the projects list's own seen state.
struct AgentReply: Identifiable, Equatable {
    let project: String
    let row: ProjectAgentRow
    /// The answer the turn ended on, as Markdown; nil while the phone has none.
    let text: String?

    /// One line of it for the strip and the list: its closing paragraph, which most
    /// often is what the agent asks next, as the Mac's notification says it.
    var preview: String { text.flatMap(Self.closingParagraph) ?? Self.fallback(row.state) }

    var id: String { project + "\u{0}" + terminal }
    var terminal: String { row.terminalId ?? row.id }
    var unread: Bool { !row.seen }
    /// Millis: when it finished.
    var at: Int { row.until ?? row.since ?? 0 }

    var route: NotificationRoute { .reply(project: project, terminal: terminal) }

    /// "now", "6m", "3h": how long ago it finished, for a row with little room.
    func age(now: Date) -> String { todoAge(Double(at), now: now) }

    /// "6m ago", or "just now".
    func ago(now: Date) -> String { relativeAgo(at / 1000, now: now) }

    private static func fallback(_ state: AgentState) -> String {
        state == .error ? "Stopped with a problem" : "Finished"
    }

    /// The last paragraph of prose as one line, its Markdown emphasis dropped: what
    /// the desktop's push_detail.rs sends as a finish's summary.
    static func closingParagraph(_ text: String) -> String? {
        let paragraph = String(text.suffix(4000))
            .replacingOccurrences(of: "\r\n", with: "\n")
            .components(separatedBy: "\n\n")
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .last { !$0.isEmpty && !$0.hasPrefix("```") && !$0.hasPrefix("|") }
        guard let paragraph else { return nil }
        let line = paragraph.split(whereSeparator: \.isWhitespace).joined(separator: " ")
            .replacingOccurrences(of: "**", with: "")
            .replacingOccurrences(of: "`", with: "")
            .trimmingCharacters(in: CharacterSet(charactersIn: "#> "))
        return line.isEmpty ? nil : String(line.prefix(300))
    }
}

extension AppModel {
    /// This Mac's replies, newest first: one per agent tab whose turn finished, read
    /// or not.
    func agentReplies(now: Int = Int(Date().timeIntervalSince1970 * 1000)) -> [AgentReply] {
        let titles = agentTabTitles
        var replies: [AgentReply] = []
        for project in projects where project.hasAgentStatus {
            replies += self.replies(project, now: now, titles: titles[project.name] ?? [:])
        }
        return replies.sorted { a, b in a.at == b.at ? a.id < b.id : a.at > b.at }
    }

    func agentReply(project: String, terminal: String) -> AgentReply? {
        guard let project = projects.first(where: { $0.name == project }) else { return nil }
        let now = Int(Date().timeIntervalSince1970 * 1000)
        return replies(project, now: now, titles: agentTabTitles[project.name] ?? [:])
            .first { $0.terminal == terminal }
    }

    /// Mark every reply read at once, one request a project.
    func markRepliesRead(_ replies: [AgentReply]) {
        guard canArchiveAgents, !replies.isEmpty else { return }
        Haptics.tap()
        for (project, group) in Dictionary(grouping: replies, by: \.project) {
            markAgentsSeen(group.flatMap(\.row.keys), project: project)
        }
    }

    private func replies(_ project: Project, now: Int, titles: [String: String]) -> [AgentReply] {
        listedAgentRows(project, now: now, tabTitles: titles)
            .filter { $0.terminalId != nil && $0.state.isFinished }
            .map { AgentReply(project: project.name, row: $0, text: replyText($0)) }
    }

    /// The kept answer a row's turn ended on: one from before the turn began is an
    /// older turn's.
    private func replyText(_ row: ProjectAgentRow) -> String? {
        guard let terminal = row.terminalId,
              let answer = replyAnswers[terminal], answer.at >= (row.since ?? 0) else { return nil }
        return answer.text
    }
}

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
    let preview: String

    init(project: String, row: ProjectAgentRow, text: String?) {
        self.project = project
        self.row = row
        self.text = text
        preview = text.flatMap(Self.closingParagraph) ?? Self.fallback(row.state)
    }

    var id: String { project + "\u{0}" + terminal }
    var terminal: String { row.terminalId ?? row.id }
    var unread: Bool { !row.seen }
    /// Millis: when it finished.
    var at: Int { row.until ?? row.since ?? 0 }

    var route: NotificationRoute { .reply(project: project, terminal: terminal) }

    /// "now", "6m", "3h", "2d": how long ago, for a row with little room.
    static func age(_ millis: Int) -> String {
        let minutes = max(0, millis) / 60_000
        if minutes < 1 { return "now" }
        if minutes < 60 { return "\(minutes)m" }
        if minutes < 24 * 60 { return "\(minutes / 60)h" }
        return "\(minutes / (24 * 60))d"
    }

    /// "6m ago", or "just now".
    static func ago(_ millis: Int) -> String {
        let age = age(millis)
        return age == "now" ? "just now" : "\(age) ago"
    }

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
        var replies: [AgentReply] = []
        for project in projects {
            let rows = listedAgentRows(project, now: now, tabTitles: agentTabTitles[project.name] ?? [:])
            for row in rows where row.terminalId != nil && row.state.isFinished {
                replies.append(AgentReply(project: project.name, row: row, text: replyText(row)))
            }
        }
        return replies.sorted { a, b in a.at == b.at ? a.id < b.id : a.at > b.at }
    }

    func agentReply(project: String, terminal: String) -> AgentReply? {
        agentReplies().first { $0.project == project && $0.terminal == terminal }
    }

    /// Marking read is the agent's seen state, which only a Mac that keeps finished
    /// agents listed holds; another would archive it.
    func canMarkRead(_ reply: AgentReply) -> Bool {
        canArchiveAgents && keepFinishedAgents && reply.unread && reply.row.state.isFinished
    }

    func canMarkUnread(_ reply: AgentReply) -> Bool {
        canArchiveAgents && !reply.unread && reply.row.state.isFinished
    }

    func markReplyRead(_ reply: AgentReply) {
        guard canMarkRead(reply) else { return }
        markAgentSeen(reply.row, project: reply.project)
    }

    func markReplyUnread(_ reply: AgentReply) {
        guard canMarkUnread(reply) else { return }
        markAgentUnread(reply.row, project: reply.project)
    }

    /// Mark every finished reply read at once, one request a project.
    func markRepliesRead(_ replies: [AgentReply]) {
        let due = replies.filter(canMarkRead)
        guard !due.isEmpty else { return }
        Haptics.tap()
        for (project, group) in Dictionary(grouping: due, by: \.project) {
            let keys = group.flatMap(\.row.keys)
            settleAgentStatus(project) { keys.contains($0.key) && AgentState.of($0.value).isFinished }
            client?.markStatusSeen(project: project, keys: keys)
        }
    }

    /// The kept answer a row's turn ended on: one from before the turn began is an
    /// older turn's.
    private func replyText(_ row: ProjectAgentRow) -> String? {
        guard let terminal = row.terminalId,
              let answer = replyAnswers[terminal], answer.at >= (row.since ?? 0) else { return nil }
        return answer.text
    }
}

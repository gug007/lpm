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
    /// The project as the projects list names it: a copy by its own label.
    var projectLabel = ""

    var projectTitle: String { projectLabel.isEmpty ? project : projectLabel }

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

    /// The last paragraph of prose as one line, its Markdown emphasis and links dropped: what
    /// the desktop's push_detail.rs sends as a finish's summary.
    static func closingParagraph(_ text: String) -> String? {
        guard let prose = lastProse(String(text.suffix(4000))) else { return nil }
        let line = prose.split(whereSeparator: \.isWhitespace).joined(separator: " ")
            .replacingOccurrences(of: "**", with: "")
            .replacingOccurrences(of: "`", with: "")
            .replacingOccurrences(of: #"!?\[([^\]]*)\]\([^)]*\)"#, with: "$1", options: .regularExpression)
            .trimmingCharacters(in: CharacterSet(charactersIn: "#> "))
        return line.isEmpty ? nil : String(line.prefix(300))
    }

    /// Read from the end: a code block is passed over whole, blank lines in it too.
    private static func lastProse(_ text: String) -> String? {
        var paragraph: [String] = []
        var code: String?
        for line in text.split(omittingEmptySubsequences: false, whereSeparator: \.isNewline).reversed() {
            let line = line.trimmingCharacters(in: .whitespaces)
            let fence = MarkdownFence.marks(line)
            if fence == nil, !line.isEmpty, code == nil, !line.hasPrefix("|") {
                paragraph.append(line)
                continue
            }
            if !paragraph.isEmpty { break }
            if code == nil { code = fence } else if code == fence { code = nil }
        }
        return paragraph.isEmpty ? nil : paragraph.reversed().joined(separator: " ")
    }
}

/// What a reply's screen shows. The reply being read stays there while its agent takes
/// up something new, and until the reader asks for the next one.
enum ReplyShown: Equatable {
    case reply(AgentReply, since: Since)
    /// Nothing to read yet: its agent is at work.
    case waiting(AgentReply)
    case gone

    /// What came after the reply.
    enum Since: Equatable {
        case nothing
        /// Its agent works on something new.
        case working
        /// Its agent asks something.
        case asked
        case newer(AgentReply)
    }

    /// `current` is the tab's agent as it is now, which may not be done.
    init(_ current: AgentReply?, kept: AgentReply?) {
        guard let current else {
            self = .gone
            return
        }
        if current.row.state.isFinished {
            guard let kept, kept.at != current.at else {
                self = .reply(current, since: .nothing)
                return
            }
            self = .reply(kept, since: .newer(current))
        } else if let kept {
            self = .reply(kept, since: current.row.state == .needsYou ? .asked : .working)
        } else {
            self = .waiting(current)
        }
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

    /// What a reply's screen shows, with `kept` the reply it has been showing.
    func replyShown(project: String, terminal: String, kept: AgentReply?) -> ReplyShown {
        guard let listed = projects.first(where: { $0.name == project }) else { return .gone }
        let now = Int(Date().timeIntervalSince1970 * 1000)
        let row = listedAgentRows(listed, now: now, tabTitles: agentTabTitles[project] ?? [:])
            .first { $0.terminalId == terminal }
        return ReplyShown(row.map { AgentReply(project: project, row: $0, text: replyText($0)) }, kept: kept)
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
            .map { AgentReply(project: project.name, row: $0, text: replyText($0), projectLabel: project.label) }
    }

    /// The kept answer a row's turn ended on: one from before the turn began is an
    /// older turn's.
    private func replyText(_ row: ProjectAgentRow) -> String? {
        guard let terminal = row.terminalId,
              let answer = replyAnswers[terminal], answer.at >= (row.since ?? 0) else { return nil }
        return answer.text
    }
}

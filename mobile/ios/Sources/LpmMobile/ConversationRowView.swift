import SwiftUI

/// What a conversation's rows do beyond showing themselves.
struct ConversationRowActions {
    let source: AnswerSource
    /// The files the steps touched, for the names answers give them.
    let links: ConversationFileLinks
    let onOpenPath: (String) -> Void
    /// Opens the project's review at a file it changed, by its path in the project.
    var onReview: (String?) -> Void = { _ in }
    /// Puts text in the tab's composer.
    let onCompose: (String) -> Void
    /// Continue the session in a new tab, or a copy of the project; nil where it can't fork.
    let onFork: (() -> Void)?
    let onForkCopy: (() -> Void)?
    /// Opens a new terminal with a shell block's commands typed; nil where the Mac can't.
    var onRunCommand: ((String) -> Void)?
    /// The finished turns' work rows opened, by row.
    let opened: Binding<Set<String>>
    /// The agent, as a notice names it.
    var agent = "the agent"
    /// The agent, as the lock screen names a reply read aloud.
    var agentName = "Agent"
    /// Sends a prompt to the tab's agent; false when it couldn't go.
    var onSend: (String) -> Bool = { _ in false }
    var onShowTerminal: () -> Void = {}
    /// Asks to go back to before a prompt; nil unless Claude Code is between turns.
    var onRewind: ((ConversationItem) -> Void)?
    /// The tab's agent, "claude" or "codex", as its replies name their model.
    var provider = "claude"
    /// How full the context window is now, which the newest compacted notice (`compaction`) tells.
    var meter: ConversationMeter?
    var compaction: String?
}

/// One row of an agent's conversation. Equatable, so the screen drawn again for
/// another entry, another tab or a status push leaves the rows that didn't change.
struct ConversationRowView: View, Equatable {
    let row: ConversationRow
    /// The agent is at work or waiting: a call without its result is going on now.
    let live: Bool
    /// A finished turn's work row is opened.
    var open = false
    /// It's the last entry and the agent is idle, so a notice offers the next step.
    var next = false
    /// How long a stopped turn ran, in seconds, for its notice.
    var stoppedAfter: Int?
    /// The edit whose diff shows under its line: the newest in the turn the agent is on.
    var preview: String?
    let actions: ConversationRowActions

    static func == (a: Self, b: Self) -> Bool {
        a.row == b.row && a.live == b.live && a.open == b.open && a.next == b.next
            && a.stoppedAfter == b.stoppedAfter && a.preview == b.preview && a.actions.agent == b.actions.agent
            && a.actions.agentName == b.actions.agentName
            && a.actions.provider == b.actions.provider && a.meter == b.meter
            && a.actions.source == b.actions.source
            && a.actions.links == b.actions.links
            && (a.actions.onFork == nil) == (b.actions.onFork == nil)
            && (a.actions.onRewind == nil) == (b.actions.onRewind == nil)
            && (a.actions.onForkCopy == nil) == (b.actions.onForkCopy == nil)
            && (a.actions.onRunCommand == nil) == (b.actions.onRunCommand == nil)
    }

    /// The context meter, for the row that holds the newest compacted notice.
    private var meter: ConversationMeter? {
        guard let compaction = actions.compaction, row.holds(compaction) else { return nil }
        return actions.meter
    }

    var body: some View {
        switch row {
        case .steps(let steps):
            ConversationStepsCard(steps: steps, live: live, preview: preview, actions: actions)
        case .agent(let item):
            if let tool = item.tool, let run = tool.agent {
                ConversationAgentCard(source: actions.source, item: item, tool: tool, run: run, live: live,
                                      onOpenPath: actions.onOpenPath)
            }
        case .agents(let items):
            ConversationAgentsCard(source: actions.source, items: items, live: live, onOpenPath: actions.onOpenPath)
        case .plan(_, let todos):
            ConversationPlanCard(todos: todos)
        case .work(let work):
            ConversationWorkRow(id: row.id, work: work, live: live, actions: actions)
        case .day(let day, _):
            ConversationDayDivider(day: day)
        case .gap(let hours, _):
            ConversationGapDivider(hours: hours)
        case .turnEnd(let end):
            ConversationTurnEndView(end: end, project: actions.source.project, onOpenPath: actions.onOpenPath,
                                    onReview: actions.onReview)
        case .item(let item):
            switch item.kind {
            case .prompt(let text, let images):
                ConversationPrompt(text: text, images: images, at: item.at, image: (actions.source, item.id),
                                   onCompose: actions.onCompose,
                                   onRewind: actions.onRewind.map { rewind in { rewind(item) } })
            case .text(let text):
                answer(text, reply: false, media: ConversationMedia.placed([item]))
            case .tool:
                ConversationStepsCard(steps: [.tool(item)], live: live, actions: actions)
            case .notice(let text, let kind):
                ConversationNoticeView(text: text, kind: kind, after: stoppedAfter, next: next, actions: actions,
                                       meter: meter)
            case .teammate(let messages):
                ConversationTeammates(messages: messages, at: item.at)
            }
        case .reply(let item, let lead, let meta):
            answer((lead + [item]).compactMap(\.answer).joined(separator: "\n\n"), reply: true,
                   media: ConversationMedia.placed(lead + [item]), meta: meta)
        }
    }

    private func answer(_ text: String, reply: Bool,
                        media: (made: [ConversationMedia], named: [ConversationMedia]),
                        meta: ConversationReplyMeta? = nil) -> some View {
        ConversationAnswer(text: text, links: actions.links, reply: reply, project: actions.source.project, media: media,
                           reading: reply ? ConversationReading(id: "\(actions.source.terminal):\(row.id)",
                                                                title: actions.agentName,
                                                                subtitle: actions.source.project) : nil,
                           meta: meta, provider: actions.provider,
                           onOpenPath: actions.onOpenPath,
                           onCompose: actions.onCompose, onFork: actions.onFork,
                           onForkCopy: actions.onForkCopy, onRunCommand: actions.onRunCommand)
            .equatable()
    }
}

private extension ConversationItem {
    var answer: String? {
        if case .text(let text) = kind { return text }
        return nil
    }
}

/// A prompt sent from here that the transcript doesn't have yet.
struct ConversationPendingPrompt: View {
    let text: String
    /// The agent is at work, and takes it when it gets to it.
    let queued: Bool

    var body: some View {
        VStack(alignment: .trailing, spacing: 4) {
            ConversationPrompt(text: text).opacity(0.6)
            Text(queued ? "Queued" : "Sending…")
                .font(.caption)
                .foregroundStyle(.secondary)
                .padding(.trailing, 6)
        }
    }
}

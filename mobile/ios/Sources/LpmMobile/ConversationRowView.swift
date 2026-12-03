import SwiftUI

/// What a conversation's rows do beyond showing themselves.
struct ConversationRowActions {
    let source: AnswerSource
    /// The files the steps touched, for the names answers give them.
    let links: ConversationFileLinks
    let onOpenPath: (String) -> Void
    /// Puts text in the tab's composer.
    let onCompose: (String) -> Void
    /// Continue the session in a new tab, or a copy of the project; nil where it can't fork.
    let onFork: (() -> Void)?
    let onForkCopy: (() -> Void)?
    /// The finished turns' work rows opened, by row.
    let opened: Binding<Set<String>>
}

/// One row of an agent's conversation. Equatable, so the screen drawn again for
/// another entry, another tab or a status push leaves the rows that didn't change.
struct ConversationRowView: View, Equatable {
    let row: ConversationRow
    /// The agent is at work or waiting: a call without its result is going on now.
    let live: Bool
    /// A finished turn's work row is opened.
    var open = false
    let actions: ConversationRowActions

    static func == (a: Self, b: Self) -> Bool {
        a.row == b.row && a.live == b.live && a.open == b.open && a.actions.source == b.actions.source
            && a.actions.links == b.actions.links
            && (a.actions.onFork == nil) == (b.actions.onFork == nil)
            && (a.actions.onForkCopy == nil) == (b.actions.onForkCopy == nil)
    }

    var body: some View {
        switch row {
        case .steps(let steps):
            ConversationStepsCard(steps: steps, live: live, actions: actions)
        case .agent(let item):
            if let tool = item.tool, let run = tool.agent {
                ConversationAgentCard(source: actions.source, item: item, tool: tool, run: run, live: live,
                                      onOpenPath: actions.onOpenPath)
            }
        case .plan(_, let todos):
            ConversationPlanCard(todos: todos)
        case .work(let work):
            ConversationWorkRow(id: row.id, work: work, live: live, actions: actions)
        case .day(let day, _):
            ConversationDayDivider(day: day)
        case .gap(let hours, _):
            ConversationGapDivider(hours: hours)
        case .turnEnd(let end):
            ConversationTurnEndView(end: end, onOpenPath: actions.onOpenPath)
        case .item(let item):
            switch item.kind {
            case .prompt(let text, let images):
                ConversationPrompt(text: text, images: images, at: item.at, image: (actions.source, item.id),
                                   onCompose: actions.onCompose)
            case .text(let text):
                ConversationAnswer(text: text, links: actions.links, onOpenPath: actions.onOpenPath,
                                   onCompose: actions.onCompose, onFork: actions.onFork,
                                   onForkCopy: actions.onForkCopy)
                    .equatable()
            case .tool:
                ConversationStepsCard(steps: [.tool(item)], live: live, actions: actions)
            case .notice(let text):
                if text == ConversationCompacted.notice {
                    ConversationCompacted()
                } else {
                    ConversationNotice(text: text)
                }
            }
        }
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

private struct ConversationNotice: View {
    let text: String

    var body: some View {
        Text(text)
            .font(.footnote)
            .foregroundStyle(.secondary)
            .multilineTextAlignment(.center)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 2)
    }
}

import SwiftUI

/// What a conversation's rows do beyond showing themselves.
struct ConversationRowActions {
    let source: AnswerSource
    /// The files the steps touched, for the names answers give them.
    let links: ConversationFileLinks
    let onOpenPath: (String) -> Void
    /// Puts text in the tab's composer.
    let onCompose: (String) -> Void
}

/// One row of an agent's conversation.
struct ConversationRowView: View {
    let row: ConversationRow
    /// The agent is at work or waiting: a call without its result is going on now.
    let live: Bool
    let actions: ConversationRowActions

    var body: some View {
        switch row {
        case .lookups(let items):
            ConversationLookups(source: actions.source, items: items, live: live, onOpenPath: actions.onOpenPath)
        case .day(let day, _):
            ConversationDayDivider(day: day)
        case .turnEnd(let end):
            ConversationTurnEndView(end: end, onOpenPath: actions.onOpenPath)
        case .item(let item):
            switch item.kind {
            case .prompt(let text, let images):
                ConversationPrompt(text: text, images: images, at: item.at, image: (actions.source, item.id),
                                   onCompose: actions.onCompose)
            case .text(let text):
                ConversationAnswer(text: text, links: actions.links, onOpenPath: actions.onOpenPath,
                                   onCompose: actions.onCompose)
                    .equatable()
            case .tool(let tool):
                ConversationToolRow(source: actions.source, item: item, tool: tool, live: live,
                                    onOpenPath: actions.onOpenPath)
            case .notice(let text): ConversationNotice(text: text)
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

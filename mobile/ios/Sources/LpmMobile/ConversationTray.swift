import SwiftUI

/// The agents Claude sent off, on a card over the composer while any is out: main's
/// line on top, as the terminal lists it, with how many work and are back at its end,
/// then a line each, like the agents' card. A line opens that agent's own chat, main's
/// goes back, and the card folds to one line (desktop ConversationTray.tsx).
struct ConversationTray: View {
    let agents: [TrayAgent]
    /// The agent whose chat shows, by its call.
    let open: String?
    let folded: Bool
    /// What main, Claude itself, is at: "Waiting on 3 agents". Nil where the chat's own
    /// line over the list says it.
    let mainStep: String?
    let onOpen: (String) -> Void
    /// Back to main's chat.
    let onMain: () -> Void
    let onFold: (Bool) -> Void
    @Environment(\.horizontalSizeClass) private var sizeClass
    @State private var all = false

    var body: some View {
        let tally = ConversationAgentsTray.tally(agents)
        VStack(alignment: .leading, spacing: 0) {
            if folded {
                Button { onFold(false) } label: {
                    ConversationTrayFolded(agents: agents, open: agents.first { $0.id == open })
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Show the agents: \(tally)")
            } else {
                ConversationTrayMain(step: mainStep, tally: tally, since: ConversationAgentsTray.since(agents),
                                     current: open == nil, wide: sizeClass == .regular,
                                     onMain: onMain, onFold: { onFold(true) })
                lines
            }
        }
        .font(.footnote)
        .padding(.vertical, 3)
        .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .padding(.horizontal, 12)
        .padding(.vertical, 6)
        .frame(maxWidth: 680)
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Agents")
    }

    @ViewBuilder
    private var lines: some View {
        let shown = ConversationAgentsTray.shown(agents, open: open, all: all)
        let hidden = agents.filter { agent in !shown.contains { $0.id == agent.id } }
        let tokens = agents.contains { $0.tool.agent?.tokens != nil }
        let shared = ConversationAgentsTray.sharedKind(agents)
        ForEach(shown) { agent in
            ConversationTrayRow(agent: agent, current: agent.id == open, wide: sizeClass == .regular,
                                shared: shared, tokens: tokens) { onOpen(agent.id) }
        }
        if !hidden.isEmpty {
            Button { all = true } label: {
                Text("Show \(hidden.count) more\(hidden.allSatisfy { $0.state == .back } ? " (back)" : "")")
                    .font(.caption)
                    .foregroundStyle(.tint)
                    .frame(maxWidth: .infinity, minHeight: 28, alignment: .leading)
                    .padding(.leading, 32)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
    }
}

/// The agents card folded to one line: whose chat shows, main or an agent, how many
/// work and are back, a mark for every agent and the time since the first was sent.
struct ConversationTrayFolded: View {
    let agents: [TrayAgent]
    /// The agent whose own chat shows, or nil for main.
    let open: TrayAgent?

    var body: some View {
        HStack(spacing: 6) {
            if let open {
                ConversationMark(tone: ConversationAgentsTray.tone(open.state))
            } else {
                Image(systemName: "circle.fill")
                    .font(.system(size: 7, weight: .semibold))
                    .foregroundStyle(.secondary)
                    .frame(width: 12, height: 12)
            }
            Text(open?.name ?? "main").fontWeight(.semibold).lineLimit(1)
            Text("· \(ConversationAgentsTray.tally(agents))")
                .foregroundStyle(.secondary)
                .lineLimit(1)
            HStack(spacing: 3) {
                ForEach(agents) { ConversationMark(tone: ConversationAgentsTray.tone($0.state)) }
            }
            .accessibilityHidden(true)
            Spacer(minLength: 4)
            if let since = ConversationAgentsTray.since(agents) {
                ConversationStepClock(since: since, font: .caption, style: .secondary)
            }
            Image(systemName: "chevron.right")
                .font(.caption2.weight(.semibold))
                .foregroundStyle(.secondary)
        }
        .frame(minHeight: 32)
        .padding(.horizontal, 12)
        .contentShape(Rectangle())
    }
}

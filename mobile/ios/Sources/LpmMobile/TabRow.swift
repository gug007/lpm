import SwiftUI

/// One terminal tab in the project's list, read the way the desktop sidebar reads
/// it: the name (with the tab's emoji) carries the agent's state, and the trailing
/// edge holds the state's mark and how long it has been so. Tapping opens the
/// terminal; the desktop's tab actions live on swipe gestures (Pin from the
/// leading edge; Rename / Close from the trailing edge) and the long-press menu.
struct TabRow: View {
    let term: TerminalInfo
    /// What the agent in this tab reports, nil for a plain shell.
    let agent: ProjectAgentRow?
    /// The tab's share, while the Mac shares it with someone.
    var share: TabShare?
    let onOpen: () -> Void

    @ScaledMetric(relativeTo: .body) private var markSide: CGFloat = 20

    var body: some View {
        Button(action: onOpen) {
            HStack(spacing: 8) {
                EmojiLabel(emoji: term.emoji, label: term.name, markSide: markSide) { name in
                    HStack(spacing: 4) {
                        if let fork = term.fork { ForkNumber(n: fork) }
                        Text(name)
                            .lineLimit(1)
                    }
                    .agentTone(agent)
                }
                if let agent, !agent.shared.isEmpty {
                    Text("+\(agent.shared.count)")
                        .font(.caption)
                        .monospacedDigit()
                        .foregroundStyle(.secondary)
                }
                if term.pinned {
                    Image(systemName: "pin.fill")
                        .font(.caption2)
                        .foregroundStyle(.orange)
                }
                if term.closesWhenDone {
                    Image(systemName: "timer")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }
                if let share { SharedTabMark(share: share) }
                Spacer(minLength: 8)
                if term.remote {
                    Text("Remote")
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(.secondary)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background(Color(.tertiarySystemFill), in: Capsule())
                }
                if let agent {
                    AgentStatusTrail(agent: agent)
                        .font(.subheadline)
                }
                Image(systemName: "chevron.right")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(.tertiary)
            }
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .accessibilityLabel(accessibilityText)
    }

    private var accessibilityText: String {
        let shared = share.map { $0.waiting.isEmpty ? "shared" : "shared, \($0.waiting.count) waiting" }
        guard let agent else { return [term.label, shared].compactMap { $0 }.joined(separator: ", ") }
        return [term.label, shared, agent.stateLabel,
                agent.reading(now: Int(Date().timeIntervalSince1970 * 1000)),
                term.closesWhenDone ? "closes when done" : nil]
            .compactMap { $0 }
            .joined(separator: ", ")
    }
}

extension TerminalInfo {
    /// The tab's name as its row shows it, led by the tab's emoji.
    var title: String { emoji.isEmpty ? label : "\(emoji) \(label)" }
}

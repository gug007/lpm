import SwiftUI

/// One agent on the agents card: its mark and what it was asked; where there's
/// room its kind when it differs from the rest's, the step it's on or how it
/// ended, and its tokens; then its time.
/// The one whose own chat shows is lit; a workflow's has none to open
/// (desktop ConversationTrayRow.tsx).
struct ConversationTrayRow: View {
    let agent: TrayAgent
    let current: Bool
    /// Room for the kind, the step and the tokens.
    let wide: Bool
    /// The kind most of the agents share, left out of their lines.
    let shared: String?
    /// Some line has a token count, so each keeps the column.
    let tokens: Bool
    let action: () -> Void

    var body: some View {
        let step = ConversationAgentsTray.step(agent)
        Button(action: action) {
            HStack(spacing: 6) {
                ConversationMark(tone: ConversationAgentsTray.tone(agent.state))
                Text(agent.name)
                    .fontWeight(current ? .semibold : .regular)
                    .foregroundStyle(.primary)
                    .lineLimit(1)
                if wide {
                    if agent.tool.agent?.kind != shared, let kind = agent.tool.agent?.kindName {
                        Text("· \(kind)").foregroundStyle(.secondary).lineLimit(1).fixedSize()
                    }
                    Text("· \(step)")
                        .font(agent.state == .working ? .system(.caption, design: .monospaced) : .footnote)
                        .foregroundStyle(agent.state == .failed ? AnyShapeStyle(.red) : AnyShapeStyle(.secondary))
                        .lineLimit(1)
                        .frame(maxWidth: .infinity, alignment: .leading)
                } else {
                    Spacer(minLength: 4)
                }
                time
                if wide, tokens {
                    Text(agent.tool.agent?.tokens.map(tokenCount) ?? "")
                        .font(.caption.monospacedDigit())
                        .foregroundStyle(.secondary)
                        .frame(width: 40, alignment: .trailing)
                }
            }
            .frame(minHeight: 28)
            .padding(.horizontal, 12)
            .background(current ? Color.primary.opacity(0.08) : .clear)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(agent.name): \(step)")
        .accessibilityAddTraits(agent.tool.agent?.hasChat == false ? [] : current ? [.isButton, .isSelected] : .isButton)
    }

    @ViewBuilder
    private var time: some View {
        if agent.state == .working, let at = agent.at {
            ConversationStepClock(since: at, font: .caption, style: .secondary)
        } else if let time = agent.tool.agentTime(since: agent.at, running: agent.state == .working) {
            Text(time).font(.caption.monospacedDigit()).foregroundStyle(.secondary)
        }
    }
}

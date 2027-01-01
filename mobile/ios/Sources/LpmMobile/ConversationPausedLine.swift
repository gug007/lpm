import SwiftUI

/// A turn that stopped beside background commands: what it waits on, and that nobody
/// has to start it again, as the desktop's line says it (ConversationPaused.tsx).
struct ConversationPausedLine: View {
    let agent: ProjectAgentRow
    let pause: AgentPause

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 6) {
                ConversationWorkingMark(provider: agent.provider, breathing: false)
                Text(AgentPause.label).fontWeight(.semibold).agentTone(agent).layoutPriority(1)
                Text(pause.shells.first ?? "")
                    .font(.system(.subheadline, design: .monospaced))
                    .foregroundStyle(.secondary)
                    .truncationMode(.tail)
                if let more = pause.shellsMore {
                    Text(more).foregroundStyle(.secondary).layoutPriority(1)
                }
            }
            .font(.subheadline)
            .lineLimit(1)
            Text(pause.wakesLabel)
                .font(.footnote)
                .foregroundStyle(.secondary)
        }
        .accessibilityElement(children: .combine)
    }
}

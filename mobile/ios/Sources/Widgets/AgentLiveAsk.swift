import AppIntents
import SwiftUI

/// The permission prompt the first agent waits on, under its row: what it asks,
/// then Deny, "Don't ask again" when the prompt has it, and Allow, which answer it
/// as the notification's buttons do. One row: the Lock Screen has no room for two.
struct AgentLiveAsk: View {
    let serverId: String
    let agent: LiveSnapshot.Agent
    let ask: AgentAlertDialog

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            if !ask.subject.isEmpty {
                Text(ask.subject)
                    .font(.system(size: 13, design: .monospaced))
                    .foregroundStyle(.secondary)
                    .lineLimit(ask.kept.isEmpty ? 2 : 1)
            }
            if !ask.kept.isEmpty {
                Text(ask.kept)
                    .font(.system(size: 13))
                    .foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
            HStack(spacing: 8) {
                answer("Deny", .deny, ink: .white, ground: Color.white.opacity(0.14))
                if ask.always != nil {
                    answer("Don't Ask Again", .always, ink: .white, ground: Color.white.opacity(0.14))
                        .layoutPriority(1)
                }
                answer("Allow", .allow, ink: .black, ground: AgentState.needsYou.tint)
            }
        }
    }

    private func answer(_ title: String, _ action: AgentAnswerAction, ink: Color, ground: Color) -> some View {
        Button(intent: LiveAnswerIntent(serverId: serverId, agent: agent, ask: ask, action: action)) {
            Text(title)
                .font(.system(size: 15, weight: .semibold))
                .lineLimit(1)
                .minimumScaleFactor(0.75)
                .foregroundStyle(ink)
                .padding(.horizontal, 6)
                .frame(maxWidth: .infinity, minHeight: 34)
                .background(ground, in: Capsule())
        }
        .buttonStyle(.plain)
    }
}

import AppIntents
import SwiftUI

/// The permission prompt the first agent waits on, under its row: what it asks,
/// then Deny and Allow, which answer it as the notification's buttons do.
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
                    .lineLimit(2)
            }
            HStack(spacing: 8) {
                answer("Deny", allow: false, ink: .white, ground: Color.white.opacity(0.14))
                answer("Allow", allow: true, ink: .black, ground: AgentState.needsYou.tint)
            }
        }
    }

    private func answer(_ title: String, allow: Bool, ink: Color, ground: Color) -> some View {
        Button(intent: LiveAnswerIntent(serverId: serverId, agent: agent, ask: ask, allow: allow)) {
            Text(title)
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(ink)
                .frame(maxWidth: .infinity, minHeight: 34)
                .background(ground, in: Capsule())
        }
        .buttonStyle(.plain)
    }
}

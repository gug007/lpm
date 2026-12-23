import SwiftUI
import WidgetKit

/// The Live Activity on the Lock Screen: the Mac's name, then its agents as the
/// Agents widget draws them. No counts — the rows say it. Once its Mac has gone
/// quiet the agents dim and it says when it last heard from it.
struct AgentLiveLockScreen: View {
    let macName: String
    let serverId: String
    let snapshot: LiveSnapshot?
    let stale: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(macName)
                    .font(.system(size: 14, weight: .semibold))
                    .lineLimit(1)
                Spacer(minLength: 0)
                if stale, let heard = snapshot?.heardAt {
                    Text("Last heard at \(Text(heard, style: .time))")
                        .font(.system(size: 12))
                        .foregroundStyle(.secondary)
                        .fixedSize()
                }
            }
            if let agents = snapshot?.agents, !agents.isEmpty {
                AgentLiveList(agents: agents, serverId: serverId, asOf: stale ? snapshot?.heardAt : nil)
                    .outOfDate(stale)
            } else {
                Text("Agents at work")
                    .font(.system(size: 15))
                    .foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .environment(\.colorScheme, .dark)
    }
}

extension View {
    /// Dimmed while it shows what its Mac last said rather than what is so now.
    func outOfDate(_ stale: Bool) -> some View { opacity(stale ? 0.45 : 1) }
}

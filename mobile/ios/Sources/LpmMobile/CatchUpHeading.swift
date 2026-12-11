import SwiftUI

/// Whose reply is being read: the agent's mark, its tab, then where it is and how long
/// ago it finished.
struct CatchUpHeading: View {
    let item: CatchUpItem

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 8) {
                AgentMark(item.reply.row.provider)?
                    .frame(width: 20, height: 20)
                    .accessibilityHidden(true)
                Text(item.reply.row.title)
                    .font(.title3.weight(.bold))
                    .lineLimit(2)
            }
            TimelineView(.everyMinute) { context in
                Text(item.detail(now: context.date))
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .lineLimit(2)
            }
        }
        .padding(.top, 8)
    }
}

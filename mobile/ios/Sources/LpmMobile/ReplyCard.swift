import SwiftUI

/// One unread reply in the strip above the projects: whose it is, how long ago,
/// and its closing line.
struct ReplyCard: View {
    let reply: AgentReply

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 7) {
                Circle()
                    .fill(Color.accentColor)
                    .frame(width: 9, height: 9)
                Text(reply.row.title)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.primary)
                    .lineLimit(1)
                Spacer(minLength: 4)
                TimelineView(.everyMinute) { context in
                    Text(reply.age(now: context.date))
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            Group {
                Text("\(reply.projectTitle) · \(reply.row.provider)")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                Text(reply.preview)
                    .font(.footnote)
                    .foregroundStyle(Color.primary.opacity(0.85))
                    .lineLimit(2, reservesSpace: true)
                    .multilineTextAlignment(.leading)
            }
            .padding(.leading, 16)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 12)
        .frame(width: 252, alignment: .leading)
        .background(Color(.secondarySystemGroupedBackground),
                    in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .contentShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        .accessibilityElement(children: .combine)
        .accessibilityValue("Unread")
    }
}

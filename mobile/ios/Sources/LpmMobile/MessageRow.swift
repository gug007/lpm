import SwiftUI

/// A reply in Messages: a dot and heavier title while unread, whose it is, and its
/// closing line.
struct MessageRow: View {
    let reply: AgentReply
    let now: Int

    var body: some View {
        HStack(alignment: .top, spacing: 8) {
            Circle()
                .fill(reply.unread ? Color.accentColor : Color.clear)
                .frame(width: 9, height: 9)
                .padding(.top, 6)
            VStack(alignment: .leading, spacing: 2) {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(reply.row.title)
                        .font(.body.weight(reply.unread ? .semibold : .regular))
                        .lineLimit(1)
                    Spacer(minLength: 4)
                    Text(AgentReply.age(now - reply.at))
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
                Text("\(reply.project) · \(reply.row.provider)")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                Text(reply.preview)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .lineLimit(2)
                    .padding(.top, 2)
            }
        }
        .padding(.vertical, 2)
        .accessibilityElement(children: .combine)
        .accessibilityValue(reply.unread ? "Unread" : "")
    }
}

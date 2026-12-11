import SwiftUI

/// Under a reply: Mark as Read while it's new, then that it's read with Mark as
/// Unread. Either one is the agent's seen state, which the project and the Mac
/// show too. Nothing shows where the Mac can't mark it.
struct ReplyReadControl: View {
    @Environment(AppModel.self) private var model
    let reply: AgentReply

    var body: some View {
        if model.canMarkAgentSeen(reply.row) {
            Button { model.markAgentSeen(reply.row, project: reply.project) } label: {
                HStack(spacing: 12) {
                    Image(systemName: "checkmark.circle")
                        .font(.title2)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Mark as Read")
                            .font(.headline)
                        Text("Also clears it in \(reply.projectTitle) and on your \(model.link.noun)")
                            .font(.footnote)
                    }
                    Spacer(minLength: 0)
                }
                .multilineTextAlignment(.leading)
                .padding(.vertical, 6)
                .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
            }
            .buttonStyle(.borderedProminent)
            .buttonBorderShape(.roundedRectangle(radius: 14))
        } else if model.canMarkAgentUnread(reply.row) {
            HStack(spacing: 10) {
                Image(systemName: "checkmark.circle")
                    .font(.title3)
                    .foregroundStyle(.secondary)
                VStack(alignment: .leading, spacing: 1) {
                    Text("Read")
                    Text("Gray in \(reply.projectTitle) and on your \(model.link.noun)")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                Spacer(minLength: 4)
                Button("Mark as Unread") { model.markAgentUnread(reply.row, project: reply.project) }
                    .font(.subheadline.weight(.semibold))
                    .buttonStyle(.borderless)
                    .frame(minHeight: 44)
            }
            .padding(.leading, 16)
            .padding(.trailing, 10)
            .padding(.vertical, 6)
            .background(Color(.secondarySystemGroupedBackground),
                        in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        }
    }
}

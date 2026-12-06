import SwiftUI

/// A permission prompt's yes and no with words for the agent, as Tab amends them
/// in the terminal: picked, the words are written in the message box, or in a
/// field on the card when there's none. The desktop's ConversationAskAmends.
struct ConversationAskAmends: View {
    /// The boxes Tab opens (AgentDialogOption.amendBox), in the options' order.
    let boxes: [AgentDialogOption]
    let hint: String
    let onPick: (AgentDialogOption) -> Void

    var body: some View {
        FlowLayout(spacing: 6, centered: true) {
            Text("Or answer with a note:")
                .font(.footnote)
                .foregroundStyle(.secondary)
            ForEach(boxes) { box in
                Button {
                    onPick(box)
                } label: {
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Image(systemName: "pencil.line")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .accessibilityHidden(true)
                        Text(box.label)
                            .font(.footnote)
                            .foregroundStyle(.primary)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .padding(.horizontal, 10)
                    .padding(.vertical, 6)
                    .frame(minHeight: 32)
                    .overlay {
                        RoundedRectangle(cornerRadius: 8, style: .continuous)
                            .strokeBorder(Color.primary.opacity(0.12))
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityHint(hint)
            }
        }
    }
}

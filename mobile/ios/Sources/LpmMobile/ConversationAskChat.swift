import SwiftUI

/// "Chat about this", which answers nothing: a quiet way out under the answers. The
/// desktop's ConversationAskChat.
struct ConversationAskChat: View {
    let option: AgentDialogOption
    let hint: String
    var sending = false
    let onPick: () -> Void

    var body: some View {
        Button(action: onPick) {
            HStack(spacing: 6) {
                if sending {
                    ProgressView().controlSize(.small)
                } else {
                    Image(systemName: "message").imageScale(.small)
                }
                Text("\(option.label) instead")
            }
            .font(.footnote.weight(.medium))
            .foregroundStyle(option.selected ? Color.orange : Color.secondary)
            .frame(minHeight: 32)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityHint(hint)
    }
}

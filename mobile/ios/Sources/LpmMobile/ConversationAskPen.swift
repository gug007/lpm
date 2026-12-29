import SwiftUI

/// Joined to a permission prompt's yes or no: the same answer with words for the agent,
/// as Tab amends it in the terminal. Picked, the words are written in the message box,
/// or in a field on the card when there's none. The desktop's ConversationAskPen.
struct ConversationAskPen: View {
    /// The box Tab opens on the answer (AgentDialogOption.amendBox).
    let box: AgentDialogOption
    /// The answer it's joined to is the one filled.
    let on: Bool
    /// Its words are being written.
    let writing: Bool
    let hint: String
    let onPick: () -> Void

    private static let shape = UnevenRoundedRectangle(bottomTrailingRadius: AskOptionTone.corner,
                                                      topTrailingRadius: AskOptionTone.corner, style: .continuous)

    var body: some View {
        Button(action: onPick) {
            Image(systemName: "pencil.line")
                .font(.footnote)
                .foregroundStyle(on ? AskOptionTone.ink : Color.secondary)
                .frame(width: 44)
                .frame(maxHeight: .infinity)
                .background(on ? Color.orange : Color.primary.opacity(writing ? 0.1 : 0.025), in: Self.shape)
                .overlay { if !on { Self.shape.strokeBorder(Color.primary.opacity(0.12)) } }
                .overlay(alignment: .leading) {
                    if on { AskOptionTone.ink.opacity(0.25).frame(width: 1) }
                }
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(box.label)
        .accessibilityHint(hint)
        .accessibilityAddTraits(writing ? .isSelected : [])
    }
}

import SwiftUI

/// How much of the agent's work the chat shows, floating over its top right corner.
/// The desktop's ConversationViewSwitch.
struct ConversationViewSwitch: View {
    @AppStorage(ConversationViewMode.storageKey) private var mode = ConversationViewMode.standard
    /// Behind its choices: the chat's own color.
    let surface: Color

    /// How far down the chat it reaches: room left over a row brought to the top, and
    /// over the first.
    static let room: CGFloat = 44
    /// As much of the chat's right side as it takes, with its margins.
    static let width: CGFloat = 226

    var body: some View {
        HStack(spacing: 2) {
            ForEach(ConversationViewMode.allCases) { choice in
                let on = choice == mode
                Button { mode = choice } label: {
                    ZStack {
                        // As wide as it is when picked, so the others don't move.
                        Text(choice.label).fontWeight(.semibold).hidden()
                        Text(choice.label).fontWeight(on ? .semibold : .regular)
                            .foregroundStyle(on ? .primary : .secondary)
                    }
                    .padding(.horizontal, 9)
                    .frame(minHeight: 26)
                    .background(on ? Color.primary.opacity(0.09) : .clear,
                                in: RoundedRectangle(cornerRadius: 7, style: .continuous))
                    // Easier to hit than it looks.
                    .padding(.vertical, 8)
                    .contentShape(Rectangle())
                    .padding(.vertical, -8)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(choice.label)
                .accessibilityHint(choice.shows)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .font(.footnote)
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .lineLimit(1)
        .fixedSize()
        .padding(3)
        .background(surface, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: 10, style: .continuous)
                .strokeBorder(Color.primary.opacity(0.12))
                .allowsHitTesting(false)
        }
        .shadow(color: .black.opacity(0.16), radius: 8, y: 3)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Chat view")
    }
}

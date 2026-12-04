import SwiftUI

/// A form's questions, a tab each, then Submit: the one on screen in the card's
/// amber, a ticked box on those answered. A tap moves the form there — the
/// desktop's ConversationAskTabs.
struct ConversationAskTabs: View {
    let tabs: [AgentDialogTab]
    let onPick: (Int) -> Void

    var body: some View {
        FlowLayout(spacing: 4) {
            ForEach(Array(tabs.enumerated()), id: \.offset) { index, tab in
                let submit = index == tabs.count - 1
                Button { onPick(index) } label: {
                    HStack(spacing: 6) {
                        Image(systemName: submit ? "checkmark" : tab.done ? "checkmark.square" : "square")
                            .font(.caption2.weight(.semibold))
                            .accessibilityHidden(true)
                        Text(tab.label)
                            .lineLimit(1)
                    }
                    .font(.footnote.weight(.medium))
                    .foregroundStyle(tab.current ? Color.orange : Color.secondary)
                    .padding(.horizontal, 10)
                    .frame(minHeight: 30)
                    .background(tab.current ? Color.orange.opacity(0.2) : .clear,
                                in: RoundedRectangle(cornerRadius: 7, style: .continuous))
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(tab.label)
                .accessibilityValue(submit ? "" : tab.done ? "Answered" : "Not answered")
                .accessibilityAddTraits(tab.current ? .isSelected : [])
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Questions")
    }
}

import SwiftUI

/// The row's one waiting action, outlined as the desktop list shows it: Retry runs
/// again and Fix opens the settings; Answer only marks the row, whose tap opens the
/// question.
struct AutomationRowButton: View {
    let action: AutomationRowAction
    let canRun: Bool
    let onFix: () -> Void
    let onRetry: () -> Void

    var body: some View {
        switch action {
        case .answer:
            capsule { Text("Answer") }
                .accessibilityHidden(true)
        case .fix:
            button(onFix) { Text("Fix") }
        case .retry:
            button(onRetry) {
                Image(systemName: "arrow.clockwise").accessibilityHidden(true)
                Text("Retry")
            }
            .disabled(!canRun)
        }
    }

    private func button(_ act: @escaping () -> Void, @ViewBuilder label: () -> some View) -> some View {
        Button {
            Haptics.tap()
            act()
        } label: {
            capsule(label)
        }
        .buttonStyle(.borderless)
        .tint(.primary)
    }

    private func capsule(@ViewBuilder _ label: () -> some View) -> some View {
        HStack(spacing: 4, content: label)
            .font(.footnote.weight(.semibold))
            .lineLimit(1)
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .fixedSize()
            .overlay(Capsule().strokeBorder(Color(.separator)))
    }
}

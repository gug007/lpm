import SwiftUI

/// One tab of the bottom bar. Its icon stands alone, so its name is for VoiceOver and,
/// at the largest text sizes, for a long press.
struct HomeTabButton: View {
    let tab: HomeTab
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: tab.systemImage)
                .symbolVariant(selected && tab == .projects ? .fill : .none)
                .font(.system(size: 20, weight: .medium))
                .foregroundStyle(selected ? Color.accentColor : Color.primary)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background {
                    if selected { Capsule().fill(Color.accentColor.opacity(0.13)).padding(.horizontal, 2) }
                }
                .padding(.vertical, 4)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(tab.title)
        .accessibilityAddTraits(selected ? .isSelected : [])
        .accessibilityShowsLargeContentViewer { Label(tab.title, systemImage: tab.systemImage) }
    }
}

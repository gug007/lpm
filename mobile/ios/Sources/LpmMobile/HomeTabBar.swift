import SwiftUI

/// A phone's bottom bar on iOS 26: the tabs' icons on a small card, floating over the end
/// of the screen, which fades out under it.
struct HomeTabBar: View {
    let tabs: [HomeTab]
    let selected: HomeTab
    let select: (HomeTab) -> Void

    static let height: CGFloat = 50
    private static let tabWidth: CGFloat = 66

    var body: some View {
        HStack(spacing: 0) {
            ForEach(tabs, id: \.self) { tab in
                HomeTabButton(tab: tab, selected: tab == selected) { select(tab) }
                    .frame(width: Self.tabWidth)
            }
        }
        .frame(height: Self.height)
        .padding(.horizontal, 2)
        .background {
            Capsule()
                .fill(Color(.secondarySystemGroupedBackground))
                .shadow(color: .black.opacity(0.12), radius: 12, y: 5)
            Capsule().strokeBorder(Color(.separator).opacity(0.6), lineWidth: 0.5)
        }
        .accessibilityElement(children: .contain)
        .accessibilityAddTraits(.isTabBar)
    }
}

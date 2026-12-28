import SwiftUI

/// A phone's bottom bar on iOS 26: the system's Liquid Glass tab bar with icons alone,
/// smaller than the system draws it, floating over the end of the screen, which shows
/// through it.
@available(iOS 26.0, *)
struct HomeTabBar: UIViewRepresentable {
    let tabs: [HomeTab]
    let selected: HomeTab
    let select: (HomeTab) -> Void

    static let height: CGFloat = 50
    private static let tabWidth: CGFloat = 66

    func makeUIView(context: Context) -> SmallTabBarView { SmallTabBarView(tabs: tabs) }

    func updateUIView(_ view: SmallTabBarView, context: Context) {
        view.select = select
        view.show(selected)
    }

    func sizeThatFits(_ proposal: ProposedViewSize, uiView: SmallTabBarView, context: Context) -> CGSize? {
        CGSize(width: Self.tabWidth * CGFloat(tabs.count) + 4, height: Self.height)
    }
}

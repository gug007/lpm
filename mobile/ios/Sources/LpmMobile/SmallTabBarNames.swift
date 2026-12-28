import UIKit

/// The names of a tab bar's lone icons, large, while one is held at the largest text
/// sizes. UIKit's own come from titles, which would show in the bar.
final class SmallTabBarNames: NSObject, UILargeContentViewerInteractionDelegate, UIGestureRecognizerDelegate {
    private let tabs: [HomeTab]
    private var names: [HomeTab: UIView] = [:]

    init(tabs: [HomeTab]) { self.tabs = tabs }

    func largeContentViewerInteraction(_ interaction: UILargeContentViewerInteraction,
                                       itemAt point: CGPoint) -> (any UILargeContentViewerItem)? {
        guard let bar = interaction.view, bar.bounds.contains(point) else { return nil }
        let index = Int(point.x / bar.bounds.width * CGFloat(tabs.count))
        return tabs.indices.contains(index) ? name(tabs[index]) : nil
    }

    /// The bar follows the finger meanwhile, and picks the tab it's lifted from.
    func gestureRecognizer(_ recognizer: UIGestureRecognizer,
                           shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { true }

    private func name(_ tab: HomeTab) -> UIView {
        if let name = names[tab] { return name }
        let view = UIView()
        view.showsLargeContentViewer = true
        view.largeContentTitle = tab.title
        view.largeContentImage = UIImage(systemName: tab.systemImage)
        view.scalesLargeContentImage = true
        names[tab] = view
        return view
    }
}

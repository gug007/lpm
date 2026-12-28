import UIKit

/// Scales a tab bar until its glass fills this view: UIKit draws the glass at one height,
/// whatever the bar's own.
@available(iOS 26.0, *)
final class SmallTabBarView: UIView, UITabBarDelegate {
    var select: (HomeTab) -> Void = { _ in }

    private static let glassHeight: CGFloat = 62
    /// What the bar keeps free on either side of its glass.
    private static let glassMargin: CGFloat = 21

    private let bar = UITabBar()
    private let names: SmallTabBarNames

    init(tabs: [HomeTab]) {
        names = SmallTabBarNames(tabs: tabs)
        super.init(frame: .zero)
        bar.items = tabs.map(item)
        bar.delegate = self
        bar.layer.anchorPoint = CGPoint(x: 0.5, y: 0)
        addSubview(bar)
        let interaction = UILargeContentViewerInteraction(delegate: names)
        addInteraction(interaction)
        interaction.gestureRecognizerForExclusionRelationship.delegate = names
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { nil }

    func show(_ selected: HomeTab) {
        let item = bar.items?.first { $0.tag == selected.rawValue }
        if bar.selectedItem !== item { bar.selectedItem = item }
    }

    func tabBar(_ bar: UITabBar, didSelect item: UITabBarItem) { HomeTab(rawValue: item.tag).map(select) }

    override func layoutSubviews() {
        super.layoutSubviews()
        guard bounds.height > 0 else { return }
        let scale = bounds.height / Self.glassHeight
        let width = bounds.width / scale + Self.glassMargin * 2
        bar.transform = CGAffineTransform(scaleX: scale, y: scale)
        bar.bounds.size = CGSize(width: width, height: bar.sizeThatFits(CGSize(width: width, height: 0)).height)
        bar.center = CGPoint(x: bounds.midX, y: 0)
    }

    private func item(_ tab: HomeTab) -> UITabBarItem {
        let symbol = UIImage.SymbolConfiguration(pointSize: 25, weight: .medium, scale: .medium)
        let item = UITabBarItem(title: nil, image: UIImage(systemName: tab.systemImage, withConfiguration: symbol),
                                tag: tab.rawValue)
        item.selectedImage = UIImage(systemName: tab.selectedSystemImage, withConfiguration: symbol)
        item.accessibilityLabel = tab.title
        return item
    }
}

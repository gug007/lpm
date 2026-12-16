import SwiftUI
import UIKit

/// One tab's stack, as the floating bar needs it: the room its screens keep for the bar,
/// and the way back to its first screen. Both go through the stack's navigation
/// controller: a SwiftUI inset around a NavigationStack stops short of the screens in it,
/// and not every screen is in its path.
@MainActor
final class HomeBarRoom {
    var bottom: CGFloat = 0 {
        didSet { apply() }
    }
    fileprivate weak var stack: UINavigationController? {
        didSet { apply() }
    }

    /// A tap on the tab that's already up, as the system's bar answers one: the first
    /// screen, or that screen's top once it's the one showing.
    func tapAgain() {
        guard let stack else { return }
        if stack.viewControllers.count > 1 {
            stack.popToRootViewController(animated: true)
        } else if let list = stack.topViewController?.view.mainScrollView {
            list.setContentOffset(CGPoint(x: list.contentOffset.x, y: -list.adjustedContentInset.top), animated: true)
        }
    }

    private func apply() {
        guard let stack, stack.additionalSafeAreaInsets.bottom != bottom else { return }
        stack.additionalSafeAreaInsets.bottom = bottom
    }
}

private extension UIView {
    /// The screen's list: the nearest view down that scrolls up and down.
    var mainScrollView: UIScrollView? {
        var level = [self]
        while !level.isEmpty {
            for case let scroll as UIScrollView in level where scroll.alwaysBounceVertical
                || scroll.contentSize.height > scroll.bounds.height { return scroll }
            level = level.flatMap(\.subviews)
        }
        return nil
    }
}

extension View {
    /// On a stack's first screen: the stack keeps `room` for the bar.
    @ViewBuilder
    func keepsHomeBarRoom(_ room: HomeBarRoom?) -> some View {
        if let room {
            background { StackFinder(room: room).accessibilityHidden(true) }
        } else {
            self
        }
    }
}

private struct StackFinder: UIViewControllerRepresentable {
    let room: HomeBarRoom

    func makeUIViewController(context: Context) -> Finder { Finder(room: room) }
    func updateUIViewController(_ finder: Finder, context: Context) {}

    final class Finder: UIViewController {
        private let room: HomeBarRoom

        init(room: HomeBarRoom) {
            self.room = room
            super.init(nibName: nil, bundle: nil)
        }

        @available(*, unavailable)
        required init?(coder: NSCoder) { nil }

        override func loadView() {
            view = UIView()
            view.isUserInteractionEnabled = false
        }

        override func didMove(toParent parent: UIViewController?) {
            super.didMove(toParent: parent)
            find()
        }

        override func viewWillAppear(_ animated: Bool) {
            super.viewWillAppear(animated)
            find()
        }

        private func find() {
            if let navigationController { room.stack = navigationController }
        }
    }
}

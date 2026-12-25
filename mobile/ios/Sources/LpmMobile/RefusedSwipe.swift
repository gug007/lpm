import SwiftUI
import UIKit

/// Calls `onSwipe` when a swipe down tries to close the sheet around it while
/// `interactiveDismissDisabled` keeps it open. UIKit tells only the presentation's
/// delegate, which is SwiftUI's own, so this stands in front of it and passes
/// everything else on.
struct RefusedSwipe: UIViewControllerRepresentable {
    let onSwipe: () -> Void

    func makeCoordinator() -> Listener { Listener() }
    func makeUIViewController(context: Context) -> Finder { Finder(listener: context.coordinator) }
    func updateUIViewController(_ finder: Finder, context: Context) { context.coordinator.onSwipe = onSwipe }
    static func dismantleUIViewController(_ finder: Finder, coordinator: Listener) { coordinator.leave() }

    final class Listener: NSObject, UIAdaptivePresentationControllerDelegate {
        var onSwipe: () -> Void = {}
        private weak var sheet: UIPresentationController?
        private weak var inner: UIAdaptivePresentationControllerDelegate?

        func listen(to sheet: UIPresentationController) {
            guard sheet.delegate !== self else { return }
            inner = sheet.delegate
            sheet.delegate = self
            self.sheet = sheet
        }

        func leave() {
            if let sheet, sheet.delegate === self { sheet.delegate = inner }
        }

        func presentationControllerDidAttemptToDismiss(_ presentationController: UIPresentationController) {
            inner?.presentationControllerDidAttemptToDismiss?(presentationController)
            onSwipe()
        }

        override func responds(to selector: Selector!) -> Bool {
            super.responds(to: selector) || inner?.responds(to: selector) == true
        }

        override func forwardingTarget(for selector: Selector!) -> Any? {
            inner?.responds(to: selector) == true ? inner : super.forwardingTarget(for: selector)
        }
    }

    final class Finder: UIViewController {
        private let listener: Listener

        init(listener: Listener) {
            self.listener = listener
            super.init(nibName: nil, bundle: nil)
        }

        @available(*, unavailable)
        required init?(coder: NSCoder) { nil }

        override func loadView() {
            view = UIView()
            view.isUserInteractionEnabled = false
        }

        override func viewDidAppear(_ animated: Bool) {
            super.viewDidAppear(animated)
            var top: UIViewController = self
            while let parent = top.parent { top = parent }
            if top.presentingViewController != nil, let sheet = top.presentationController { listener.listen(to: sheet) }
        }
    }
}

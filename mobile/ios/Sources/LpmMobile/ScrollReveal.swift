import SwiftUI
import UIKit

/// Bringing something into view in the scroll view around it, for read aloud's follow
/// along. Its own file, as the notification content extension draws Markdown too.
enum ScrollReveal {
    /// Scrolls the scroll view around `view` so `rect`, in `view`'s space, is in sight
    /// with room around it; moved, it lands a quarter of the way down.
    @MainActor static func reveal(_ rect: CGRect, in view: UIView) {
        guard !rect.isEmpty, view.window != nil, let scroll = view.conversationScrollView else { return }
        let r = scroll.convert(rect, from: view)
        let inset = scroll.adjustedContentInset
        let height = scroll.bounds.height - inset.top - inset.bottom
        guard height > 0 else { return }
        let top = scroll.contentOffset.y + inset.top
        let margin = min(60, height / 6)
        if r.minY >= top + margin, r.maxY <= top + height - margin { return }
        let lowest = max(-inset.top, scroll.contentSize.height - scroll.bounds.height + inset.bottom)
        let y = min(max(-inset.top, r.minY - height / 4 - inset.top), lowest)
        guard abs(y - scroll.contentOffset.y) > 1 else { return }
        scroll.setContentOffset(CGPoint(x: scroll.contentOffset.x, y: y), animated: true)
    }
}

extension UIView {
    /// The scroll view the conversation scrolls in: the nearest one around this view
    /// that isn't a text view.
    var conversationScrollView: UIScrollView? {
        var view = superview
        while let current = view {
            if let scroll = current as? UIScrollView, !(scroll is UITextView) { return scroll }
            view = current.superview
        }
        return nil
    }
}

/// Behind what's being read aloud: brings it into view each time `key` changes.
struct ScrollRevealAnchor: UIViewRepresentable {
    let key: String

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> UIView {
        let view = UIView()
        view.isUserInteractionEnabled = false
        return view
    }

    func updateUIView(_ view: UIView, context: Context) {
        guard context.coordinator.key != key else { return }
        context.coordinator.key = key
        DispatchQueue.main.async { ScrollReveal.reveal(view.bounds, in: view) }
    }

    final class Coordinator {
        var key: String?
    }
}

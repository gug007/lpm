import SwiftUI
import UIKit

/// Whether the conversation keeps what's being read aloud in view. On at the start
/// of every reading, off once the reader scrolls it themselves, and back on (with a
/// scroll to the sentence) from "Back to reading" or a sentence tapped.
@Observable @MainActor
final class SpeechFollow {
    private(set) var isOn = true
    /// Bumped to bring what's being read back into view.
    private(set) var request = 0

    /// What the conversation brings into view: changes on each request, nil while it isn't followed.
    var token: Int? { isOn ? request : nil }

    func begin() {
        isOn = true
    }

    func leave() {
        if isOn { isOn = false }
    }

    func back() {
        isOn = true
        request += 1
    }
}

/// Behind a conversation's content: tells when the reader drags it, which is them
/// scrolling away from what's read, not the app scrolling for them.
struct SpeechDragWatcher: UIViewRepresentable {
    let onDrag: () -> Void

    func makeUIView(context: Context) -> WatcherView {
        let view = WatcherView()
        view.isUserInteractionEnabled = false
        view.onDrag = onDrag
        return view
    }

    func updateUIView(_ view: WatcherView, context: Context) {
        view.onDrag = onDrag
    }

    final class WatcherView: UIView {
        var onDrag: (() -> Void)?
        private weak var watched: UIScrollView?

        override func didMoveToWindow() {
            super.didMoveToWindow()
            watched?.panGestureRecognizer.removeTarget(self, action: #selector(panned(_:)))
            watched = nil
            guard window != nil, let scroll = conversationScrollView else { return }
            scroll.panGestureRecognizer.addTarget(self, action: #selector(panned(_:)))
            watched = scroll
        }

        @objc private func panned(_ pan: UIPanGestureRecognizer) {
            if pan.state == .began { onDrag?() }
        }
    }
}

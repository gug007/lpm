import SwiftUI
import UIKit

/// Over a chart: tells where it's tapped, and where a finger sliding along it is. A drag
/// up or down stays the page's to scroll.
struct ChartScrub: UIViewRepresentable {
    let onTap: (CGFloat) -> Void
    let onSlide: (CGFloat) -> Void

    func makeUIView(context: Context) -> ScrubView { ScrubView() }

    func updateUIView(_ view: ScrubView, context: Context) {
        view.onTap = onTap
        view.onSlide = onSlide
    }

    final class ScrubView: UIView, UIGestureRecognizerDelegate {
        var onTap: ((CGFloat) -> Void)?
        var onSlide: ((CGFloat) -> Void)?
        private lazy var pan = UIPanGestureRecognizer(target: self, action: #selector(slid(_:)))

        init() {
            super.init(frame: .zero)
            isAccessibilityElement = false
            pan.delegate = self
            addGestureRecognizer(pan)
            addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(tapped(_:))))
        }

        @available(*, unavailable)
        required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

        override func gestureRecognizerShouldBegin(_ gesture: UIGestureRecognizer) -> Bool {
            guard gesture === pan else { return true }
            let speed = pan.velocity(in: self)
            return abs(speed.x) > abs(speed.y)
        }

        @objc private func tapped(_ tap: UITapGestureRecognizer) {
            onTap?(tap.location(in: self).x)
        }

        @objc private func slid(_ pan: UIPanGestureRecognizer) {
            guard pan.state == .began || pan.state == .changed else { return }
            onSlide?(pan.location(in: self).x)
        }
    }
}

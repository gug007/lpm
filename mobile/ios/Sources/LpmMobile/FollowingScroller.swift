import SwiftUI
import UIKit
import UIKit.UIGestureRecognizerSubclass

/// How far above the end still counts as reading it: a couple of lines.
private let followSlack: CGFloat = 40
/// How soon what the reader opens is laid out, at the latest.
private let openSpan: TimeInterval = 2
/// How long it may go on growing from there, as its rows learn their heights: longer than
/// a scroll to the end and the look at where it stopped.
private let settleSpan: TimeInterval = 0.5
/// How soon after the finger lifts what was tapped says so.
private let fingerSpan: TimeInterval = 1

/// The UIKit scroll view a SwiftUI one is drawn in, and what the reader last opened in it.
/// Places are down from the top of the content, so they hold as it scrolls and grows.
@MainActor
final class Scroller: ReaderToggling {
    private struct Opening {
        var y: CGFloat
        /// What grows until then is what they opened.
        var until: Date
        var grew = false
    }

    weak var view: UIScrollView?
    private var finger: (y: CGFloat, lifted: Date)?
    private var opening: Opening?

    func touched(_ y: CGFloat) {
        finger = (y, .distantFuture)
    }

    func lifted(now: Date = .now) {
        finger?.lifted = now
    }

    func toggled(opens: Bool, now: Date) {
        guard opens else { return over() }
        let y = tapped(now) ?? focused ?? shown?.midY
        opening = y.map { Opening(y: $0, until: now.addingTimeInterval(openSpan)) }
    }

    func filled(now: Date) {
        guard let y = opening?.y else { return }
        opening = Opening(y: y, until: now.addingTimeInterval(openSpan))
    }

    /// New output landed: what grows from here on is that.
    func landed() { over() }

    /// The reader asked for the end, wherever what they opened goes.
    func letGo() { opening = nil }

    /// Earlier entries went in over the rest, which is `by` further down now.
    func pushed(by: CGFloat) {
        finger?.y += by
        opening?.y += by
    }

    /// What grows now can be what the reader opened.
    func opens(now: Date = .now) -> Bool {
        opening.map { now < $0.until } ?? false
    }

    /// Stops SwiftUI's scroll to the end. Left alone, an animated one goes on to wherever the
    /// end is by then, even once it has come to a stop. Another scroll ends it, as long as
    /// that moves the list.
    func rest() {
        guard let view else { return }
        let place = view.contentOffset
        view.setContentOffset(CGPoint(x: place.x, y: place.y - 0.5), animated: false)
        view.setContentOffset(place, animated: false)
    }

    /// Whether what the reader just opened would go off the top, or under the bar `above`
    /// tall, on the way to the end. `content` is where it's placed on a screen `room` tall.
    func leaves(_ content: CGRect, room: CGFloat, above: CGFloat, now: Date = .now) -> Bool {
        guard var opening, now < opening.until else { return false }
        if !opening.grew {
            opening.grew = true
            opening.until = min(opening.until, now.addingTimeInterval(settleSpan))
            self.opening = opening
        }
        let before = opening.y + content.minY
        let after = opening.y + min(0, room - content.height)
        return before >= 0 && after < min(above, before)
    }

    /// The content's end is on screen, or close to it.
    static func nearEnd(_ content: CGRect, room: CGFloat) -> Bool {
        room > 0 && content.maxY - room <= followSlack
    }

    /// Content that got shorter has its end on screen again, with nothing scrolled. Turning
    /// the phone reflows it, which isn't that.
    static func endReturns(_ content: CGRect, from old: CGRect, room: CGFloat) -> Bool {
        content.height < old.height && content.width == old.width && nearEnd(content, room: room)
    }

    private func over() { opening?.until = .distantPast }

    private func tapped(_ now: Date) -> CGFloat? {
        finger.flatMap { now.timeIntervalSince($0.lifted) < fingerSpan ? $0.y : nil }
    }

    /// What VoiceOver or Switch Control is on, which open things without a touch.
    private var focused: CGFloat? {
        guard let view, let screen = view.window?.screen, let shown,
              let element = UIAccessibility.focusedElement(using: nil) as? NSObject else { return nil }
        let y = view.convert(element.accessibilityFrame, from: screen.coordinateSpace).midY
        return shown.minY...shown.maxY ~= y ? y : nil
    }

    private var shown: CGRect? {
        view.map { $0.bounds.inset(by: $0.adjustedContentInset) }
    }
}

/// Behind a scroll view's content: finds the scroll view it's in.
struct ScrollerFinder: UIViewRepresentable {
    let scroller: Scroller

    func makeUIView(context: Context) -> FinderView {
        let view = FinderView()
        view.isUserInteractionEnabled = false
        view.scroller = scroller
        return view
    }

    func updateUIView(_ view: FinderView, context: Context) {
        view.scroller = scroller
    }

    final class FinderView: UIView {
        var scroller: Scroller?
        private lazy var finger = FingerNote { [weak self] y in
            if let y { self?.scroller?.touched(y) } else { self?.scroller?.lifted() }
        }

        override func didMoveToWindow() {
            super.didMoveToWindow()
            guard window != nil, let found = conversationScrollView else { return }
            scroller?.view = found
            if finger.view !== found { found.addGestureRecognizer(finger) }
        }
    }
}

/// Notes where in a list the reader's finger came down, and nil once it lifts, without
/// taking the touch from what's under it.
private final class FingerNote: UIGestureRecognizer, UIGestureRecognizerDelegate {
    private let note: (CGFloat?) -> Void

    init(note: @escaping (CGFloat?) -> Void) {
        self.note = note
        super.init(target: nil, action: nil)
        cancelsTouchesInView = false
        delaysTouchesEnded = false
        delegate = self
    }

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
        if let touch = touches.first { note(touch.location(in: view).y) }
    }

    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) { lift(event) }

    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) { lift(event) }

    /// It's done once no finger is left: another may still be resting on the list.
    private func lift(_ event: UIEvent) {
        note(nil)
        let left = event.touches(for: self)?.contains { $0.phase != .ended && $0.phase != .cancelled } ?? false
        if !left { state = .failed }
    }

    func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer,
                           shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { true }
}

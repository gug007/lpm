import Foundation

/// The seconds a change can still be undone in, before it is made for good.
@MainActor
final class UndoWindow {
    static let seconds: TimeInterval = 5

    private var closing: DispatchWorkItem?

    /// Opens it, or gives it its whole length again. `close` runs once it passes.
    func restart(_ close: @escaping () -> Void) {
        cancel()
        let work = DispatchWorkItem(block: close)
        closing = work
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.seconds, execute: work)
    }

    func cancel() {
        closing?.cancel()
        closing = nil
    }
}

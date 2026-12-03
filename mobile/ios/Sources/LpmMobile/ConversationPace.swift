import Foundation

/// How live the list is drawn, in step with what it holds. The agent's status and
/// its entries reach the phone apart: the status turns working a moment before the
/// new prompt is in, and done a moment before the last answer is. Drawn by the
/// status alone, a finished turn would open and fold again, and a turn would fold
/// on what it held before its answer and shift once more when it came.
struct ConversationPace {
    /// How long a changed status waits for entries before it's taken without them: a
    /// tick of the Mac's watch, which sends only what changed, and the way here.
    static let wait: Duration = .milliseconds(700)

    /// The agent's status as of the entries: taken with the first entries that come
    /// in after it changed, or once it's held for `wait` with none.
    private(set) var live = false
    private var items: [ConversationItem]?
    /// The last entry while the agent wasn't live.
    private var endedOn: String?

    /// The turns go on: live, and something came in since it last wasn't. Until then
    /// the turn the agent finished stays finished.
    var working: Bool { live && items?.last?.id != endedOn }

    /// The entries as they are, the status now, and the status once it's held for
    /// `wait` (nil while it's changing).
    mutating func read(_ items: [ConversationItem], status: Bool, settled: Bool?) {
        if self.items != items {
            self.items = items
            live = status
        } else if settled == status {
            live = status
        }
        if !live, let last = items.last?.id { endedOn = last }
    }
}

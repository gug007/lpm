import Foundation

/// A Claude Code prompt put back in the composer with Edit and Resend: Send has
/// Claude go back to before it, then sends what's typed in its place.
struct ComposerEditing: Equatable {
    /// The prompt's conversation entry.
    let item: String
    let at: Date?

    /// The line over the composer: which prompt, then what Send does.
    var title: String {
        at.map { "Editing your \($0.formatted(.dateTime.hour().minute())) prompt" } ?? "Editing your prompt"
    }
    static let note = "sending rewinds to here"
    var line: String { "\(title) · \(Self.note)" }

    /// The rewind Send makes; nil once the prompt is no longer in the conversation.
    func plan(_ items: [ConversationItem]) -> ConversationRewind.Plan? {
        ConversationRewind.plan(items, id: item)
    }
}

/// A Send that takes a sent prompt's place, from the composer tab `tab`.
struct ComposerResend: Equatable {
    let plan: ConversationRewind.Plan
    let tab: UUID
    var rewinding = false

    /// Files changed since, so it asks whether to restore them too.
    var asks: Bool { plan.changed > 0 }
}

extension ComposerStore {
    /// The sent prompt the prompt on screen takes the place of.
    var editing: ComposerEditing? {
        get { activeTab.editing }
        set { if tabs.indices.contains(activeIndex) { tabs[activeIndex].editing = newValue } }
    }
}

extension ComposerStore.SendState {
    /// Send sends something typed or attached.
    var sendsTyped: Bool {
        switch self {
        case .ready, .droppedFailures: return true
        case .pending, .empty: return false
        }
    }
}

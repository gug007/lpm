import Foundation

/// A message on its way out, by its tab: whatever that tab holds beyond it was never sent.
struct SentDraft {
    let tab: UUID
    let text: String
    let attachments: Set<UUID>

    init(_ tab: ComposerTab) {
        self.tab = tab.id
        text = tab.text
        attachments = Set(tab.attachments.map(\.id))
    }

    /// `tab`'s message with only the files that reached the Mac: one whose upload failed
    /// wasn't sent, so it stays.
    init(uploaded tab: ComposerTab) {
        self.tab = tab.id
        text = tab.text
        attachments = Set(tab.attachments.filter { $0.macPath != nil }.map(\.id))
    }
}

/// What a message box keeps once its message has gone: nothing when it still holds just
/// what was sent, else what was written meanwhile. A message changed anywhere but at its
/// end stays whole, since what's new in it can't be told apart (the desktop's
/// composerRemainder.ts).
func unsentRemainder(sent: String, now: String) -> String {
    let gone = sent.trimmingEnd()
    if now.trimmingEnd() == gone { return "" }
    guard now.hasPrefix(gone) else { return now }
    return String(now.dropFirst(gone.count).drop(while: \.isWhitespace))
}

private extension String {
    func trimmingEnd() -> String {
        guard let last = lastIndex(where: { !$0.isWhitespace }) else { return "" }
        return String(self[...last])
    }
}

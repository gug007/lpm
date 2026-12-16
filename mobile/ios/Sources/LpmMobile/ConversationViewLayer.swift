import SwiftUI

/// Another view picked in the "…" menu draws every fold its own way, and the reader
/// stays where they were.
struct ConversationViewLayer: ViewModifier {
    @AppStorage(ConversationViewMode.storageKey) private var mode = ConversationViewMode.standard
    let shown: ConversationShown
    let top: ConversationTopRow
    let seesEnd: Bool
    @Binding var opened: Set<String>
    @Binding var shut: Set<String>
    @Binding var reveal: ConversationReveal?

    func body(content: Content) -> some View {
        content
            .environment(\.detailedChat, mode == .detailed)
            .onChange(of: mode) { was, now in
                let before = ConversationRow.drawn(shown.rows, as: was, opened: opened, shut: shut)
                let after = ConversationRow.drawn(shown.rows, as: now)
                opened.removeAll()
                shut.removeAll()
                guard !seesEnd, let row = top.row,
                      let stand = after.standIn(for: row, was: before, of: shown.rows) else { return }
                reveal = ConversationReveal(stand, within: conversationRowTop(stand),
                                            at: stand == row ? top.y : nil)
            }
    }
}

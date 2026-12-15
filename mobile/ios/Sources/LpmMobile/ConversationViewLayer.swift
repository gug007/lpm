import SwiftUI

/// What picks how much of the agent's work a chat shows, over its top right corner.
/// Another view picked, here or elsewhere, draws every fold its own way, and the
/// reader stays where they were.
struct ConversationViewLayer: ViewModifier {
    @AppStorage(ConversationViewMode.storageKey) private var mode = ConversationViewMode.standard
    let shown: ConversationShown
    let top: ConversationTopRow
    /// The prompt being read is pinned across the top.
    let pinsPrompt: Bool
    let seesEnd: Bool
    let surface: Color
    @Binding var opened: Set<String>
    @Binding var shut: Set<String>
    @Binding var reveal: ConversationReveal?

    func body(content: Content) -> some View {
        content
            .environment(\.detailedChat, mode == .detailed)
            .overlay(alignment: .topTrailing) {
                if !shown.rows.isEmpty {
                    ConversationViewCorner(rows: pinsPrompt ? shown.viewed : [], top: top, surface: surface)
                }
            }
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

private struct ConversationViewCorner: View {
    /// What a pinned prompt is looked for in.
    let rows: [ConversationRow]
    let top: ConversationTopRow
    let surface: Color

    var body: some View {
        // On the pinned prompt's line when there is one, rather than across its edge.
        let pinned = ConversationPinnedPrompt.prompt(rows, top: top.row) != nil
        ConversationViewSwitch(surface: surface)
            .padding(.trailing, 12)
            .padding(.top, pinned ? 1 : 8)
    }
}

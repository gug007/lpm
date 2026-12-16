import SwiftUI

/// A row in the chat's list, `space` under the one above it, and in a turn's work
/// beside the line down from its own.
struct ConversationPlacedRow<Content: View>: View {
    let row: ConversationDrawnRow
    let above: ConversationDrawnRow?
    let space: CGFloat
    /// What came in since the reader last looked starts here.
    var startsNew = false
    @ViewBuilder let content: () -> Content

    var body: some View {
        // The line starts under its turn's, or under the "New" divider, and runs on
        // from one row to the next.
        let goesOn = row.inWork && above?.inWork == true && !startsNew
        VStack(alignment: .leading, spacing: 14) {
            if startsNew { ConversationNewDivider() }
            content()
                .padding(.top, goesOn ? space : 0)
                .modifier(ConversationWorkRail(shown: row.inWork))
        }
        .spaced(goesOn ? 0 : space)
        .overlay(alignment: .top) { Color.clear.frame(height: 1).id(conversationRowTop(row.id)) }
    }
}

/// The id of the top edge of a row, to bring it back to where it was on the screen.
func conversationRowTop(_ row: String) -> String { "row-top:\(row)" }

/// What a finished turn's work holds, beside the line down from its own.
struct ConversationWorkRail: ViewModifier {
    var shown = true

    func body(content: Content) -> some View {
        content
            .padding(.leading, shown ? 12 : 0)
            .overlay(alignment: .leading) {
                if shown {
                    Rectangle().fill(Color.primary.opacity(0.09)).frame(width: 1).accessibilityHidden(true)
                }
            }
            .padding(.leading, shown ? 6 : 0)
    }
}

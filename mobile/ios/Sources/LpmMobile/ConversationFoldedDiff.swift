import SwiftUI

/// A diff as lines with their numbers: unchanged lines away from any change folded
/// until asked for, and the words that changed within a line marked (the desktop's
/// ConversationDiff).
struct ConversationFoldedDiff: View {
    let text: String
    @State private var parsed = ConversationFoldedRows()
    @State private var opened: Set<Int> = []
    @Environment(\.readerToggles) private var readerToggles

    var body: some View {
        let (entries, words) = parsed.of(text)
        ConversationDiffFrame { wraps in
            ForEach(entries) { entry in
                switch entry {
                case .row(let line):
                    ConversationDiffLineView(row: line.row, span: words[line.index], wraps: wraps)
                case .fold(let id, let lines):
                    if opened.contains(id) {
                        ForEach(lines, id: \.index) { ConversationDiffLineView(row: $0.row, wraps: wraps) }
                    } else {
                        Button {
                            readerToggles(opens: true)
                            opened.insert(id)
                        } label: {
                            Text("⋯ \(conversationCount(lines.count, "unchanged line", "unchanged lines"))")
                                .foregroundStyle(.secondary)
                                .padding(.horizontal, 10)
                                .frame(maxWidth: .infinity, minHeight: 24, alignment: .leading)
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
    }
}

/// A diff's lines folded and the words that changed in them, kept for the text they're
/// of, so redrawing what holds the diff doesn't parse it again.
private final class ConversationFoldedRows {
    private var text: String?
    private var entries: [ConversationDiffEntry] = []
    private var words: [Int: Range<Int>] = [:]

    func of(_ text: String) -> (entries: [ConversationDiffEntry], words: [Int: Range<Int>]) {
        if text != self.text {
            let rows = ConversationDiffRow.parse(text)
            entries = ConversationDiffFold.fold(rows)
            words = ConversationDiffFold.wordChanges(rows)
            self.text = text
        }
        return (entries, words)
    }
}

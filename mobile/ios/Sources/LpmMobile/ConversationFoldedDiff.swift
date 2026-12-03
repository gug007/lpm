import SwiftUI

/// A diff as lines with their numbers: unchanged lines away from any change folded
/// until asked for, and the words that changed within a line marked. The lines keep
/// to one line each and scroll sideways together (the desktop's ConversationDiff).
struct ConversationFoldedDiff: View {
    let text: String
    @State private var parsed = ConversationFoldedRows()
    @State private var opened: Set<Int> = []

    var body: some View {
        let (entries, words) = parsed.of(text)
        ScrollView(.horizontal, showsIndicators: false) {
            VStack(alignment: .leading, spacing: 0) {
                // At least the visible width, so a row's tint reaches the edge when
                // every line is shorter than it.
                Color.clear.frame(height: 0).containerRelativeFrame(.horizontal)
                ForEach(entries) { entry in
                    switch entry {
                    case .row(let line):
                        ConversationDiffLineView(row: line.row, span: words[line.index])
                    case .fold(let id, let lines):
                        if opened.contains(id) {
                            ForEach(lines, id: \.index) { ConversationDiffLineView(row: $0.row) }
                        } else {
                            Button { opened.insert(id) } label: {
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
            .padding(.vertical, 4)
            .textSelection(.enabled)
        }
        .font(.system(.caption, design: .monospaced))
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

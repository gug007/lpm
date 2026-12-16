import SwiftUI

/// A block of a file's changes whose lines take comments for the agent: tap a line to
/// write one, and each shows under its line.
struct CommentableDiffBlock: View {
    let block: DiffBlock
    /// The file's lines, which the block's rows are numbered into.
    let lines: [DiffLine]
    let comments: [ReviewComment]
    let wrap: Bool
    let onLine: (DiffLine) -> Void
    let onEdit: (ReviewComment) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if wrap {
                ForEach(block.lines) { line in
                    let mine = ReviewComment.on(lines[line.id], in: comments)
                    Button { tap(line) } label: { DiffLineRow(line: line, noted: !mine.isEmpty) }
                        .buttonStyle(.plain)
                        .accessibilityHint(mine.isEmpty ? "Leaves a comment on this line" : "Edits your comment")
                    cards(mine)
                }
            } else {
                ForEach(pieces) { piece in
                    ScrolledDiffPiece(block: piece, onLine: tap)
                    cards(piece.lines.last.map { ReviewComment.on(lines[$0.id], in: comments) } ?? [])
                }
            }
        }
    }

    private func tap(_ line: DiffCodeLine) {
        if let mine = ReviewComment.on(lines[line.id], in: comments).first { onEdit(mine) } else { onLine(lines[line.id]) }
    }

    private var pieces: [DiffBlock] {
        block.split(after: Set(block.lines.map(\.id).filter { !ReviewComment.on(lines[$0], in: comments).isEmpty }))
    }

    private func cards(_ comments: [ReviewComment]) -> some View {
        ForEach(comments) { ReviewCommentCard(comment: $0, onEdit: onEdit) }
    }
}

/// Lines that scroll sideways together. They're one text, so a tap's height says which
/// line it was on.
private struct ScrolledDiffPiece: View {
    let block: DiffBlock
    let onLine: (DiffCodeLine) -> Void

    @State private var height: CGFloat = 0

    var body: some View {
        DiffCodeBlock(block: block)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
            .contentShape(Rectangle())
            .onTapGesture { at in
                guard height > 0 else { return }
                let row = Int(at.y / height * CGFloat(block.lines.count))
                if block.lines.indices.contains(row) { onLine(block.lines[row]) }
            }
    }
}

import SwiftUI

/// A step's diff drawn the way Git review draws one: each line's number in a pinned
/// gutter, the code kept to one line and scrolled sideways, syntax colours, and the
/// changed words marked inside changed lines.
struct ConversationDiffView: View {
    let parsed: ParsedDiff
    /// Lines shown before the fold; nil shows them all.
    var limit: Int?
    var find = ConversationFind()

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(shown) { block in
                if block.kind == .hunk {
                    HunkSeparator(label: block.hunkLabel, context: block.hunkContext, indent: block.indentHint)
                        .background(Color(.secondarySystemFill))
                        .id(block.id)
                } else {
                    DiffCodeBlock(block: find.query.isEmpty ? block : marked(block))
                        .id(block.id)
                }
            }
        }
        .frame(maxHeight: limit.map { CGFloat($0) * DiffTypography.codeFont.lineHeight + 28 }, alignment: .top)
        .clipped()
        .background(Color(.systemBackground))
        .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).stroke(Color.primary.opacity(0.08)))
    }

    /// Whole blocks up to the fold, so a long diff isn't laid out only to be cut off.
    private var shown: [DiffBlock] {
        guard let limit else { return parsed.blocks }
        var result: [DiffBlock] = []
        var lines = 0
        for block in parsed.blocks {
            if block.kind == .code {
                if lines >= limit { break }
                lines += block.lineCount
            }
            result.append(block)
        }
        return result
    }

    private func marked(_ block: DiffBlock) -> DiffBlock {
        var block = block
        block.code = find.marked(block.code, in: block.id)
        return block
    }
}

extension ParsedDiff {
    /// Parsed and coloured off the main thread, as Git review does.
    static func load(_ diff: String, ext: String) async -> ParsedDiff {
        await withCheckedContinuation { done in
            DispatchQueue.global(qos: .userInitiated).async { done.resume(returning: ParsedDiff(diff, ext: ext)) }
        }
    }
}

/// What's searched for in a step's output, and which match is the one shown.
struct ConversationFind: Equatable {
    struct Match: Equatable {
        /// The line, or a diff's block, the match is in.
        let unit: Int
        /// Which match within it.
        let nth: Int
    }

    var query = ""
    var current: Match?

    /// Every match of `query` in each unit's text, in order.
    func matches(_ units: [(id: Int, text: String)]) -> [Match] {
        units.flatMap { unit in ranges(in: unit.text).indices.map { Match(unit: unit.id, nth: $0) } }
    }

    /// The text with its matches marked, the current one stronger.
    func marked(_ text: AttributedString, in unit: Int) -> AttributedString {
        let plain = String(text.characters)
        var text = text
        for (nth, range) in ranges(in: plain).enumerated() {
            let offset = plain.distance(from: plain.startIndex, to: range.lowerBound)
            let start = text.index(text.startIndex, offsetByCharacters: offset)
            let end = text.index(start, offsetByCharacters: plain.distance(from: range.lowerBound, to: range.upperBound))
            let strong = current == Match(unit: unit, nth: nth)
            text[start..<end].uiKit.backgroundColor = UIColor.systemYellow.withAlphaComponent(strong ? 0.9 : 0.4)
            text[start..<end].uiKit.foregroundColor = strong ? .black : nil
        }
        return text
    }

    /// Where `query` is in `text`: the one search both counting and marking go by.
    private func ranges(in text: String) -> [Range<String.Index>] {
        guard !query.isEmpty else { return [] }
        var found: [Range<String.Index>] = []
        var from = text.startIndex
        while let range = text.range(of: query, options: .caseInsensitive, range: from..<text.endIndex) {
            found.append(range)
            from = range.upperBound
        }
        return found
    }
}

import Foundation

extension DiffBlock {
    /// The block cut after each of the lines `ids`, so something can be drawn under them.
    func split(after ids: Set<Int>) -> [DiffBlock] {
        guard kind == .code, !ids.isEmpty else { return [self] }
        let gutters = gutter.lineRanges, codes = code.lineRanges
        guard gutters.count == lines.count, codes.count == lines.count else { return [self] }
        var out: [DiffBlock] = []
        var start = 0
        for end in lines.indices where ids.contains(lines[end].id) || end == lines.count - 1 {
            out.append(DiffBlock(
                id: lines[start].id, kind: kind, gap: gap, hunkContext: hunkContext, indentHint: indentHint,
                gutter: AttributedString(gutter[gutters[start].lowerBound..<gutters[end].upperBound]),
                code: AttributedString(code[codes[start].lowerBound..<codes[end].upperBound]),
                rows: Array(rows[start...end]), lineCount: end - start + 1, lines: Array(lines[start...end])
            ))
            start = end + 1
        }
        return out
    }
}

private extension AttributedString {
    /// Each line of the text, without the newline that ends it.
    var lineRanges: [Range<AttributedString.Index>] {
        var out: [Range<AttributedString.Index>] = []
        var start = startIndex
        for at in characters.indices where characters[at] == "\n" {
            out.append(start..<at)
            start = characters.index(after: at)
        }
        out.append(start..<endIndex)
        return out
    }
}

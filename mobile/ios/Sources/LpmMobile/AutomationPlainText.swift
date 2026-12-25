import Foundation

/// Markdown as the plain text it says, for a line that shows no formatting. Only real
/// marks go: a "#" that opens a line, and "*", "_" or backticks that wrap something.
/// The same signs in "#431", "customer_id" or "2 * 3" are the words. The rules are the
/// desktop's (`markdownPlain.ts`); `read` bounds how much of a long text is worked through.
func automationPlainText(_ markdown: String, read: Int = .max) -> String {
    var code: [String] = []
    var text = markdown.replacingOccurrences(of: "\0", with: "")
    text = String(Marks.fence.replacing(text) { _ in " " }.prefix(read))
    text = Marks.code.replacing(text) { groups in
        code.append(groups[2])
        return "\0\(code.count - 1)\0"
    }
    for mark in [Marks.rule, Marks.quote, Marks.heading, Marks.starBullet] {
        text = mark.replacing(text) { _ in "" }
    }
    text = Marks.tableRow.replacing(text) { groups in
        Marks.tableDivider.matches(groups[1]) ? "" : groups[1].replacingOccurrences(of: "|", with: " ")
    }
    text = Marks.link.replacing(text) { $0[1] }
    // "*.ts or *.tsx": one star before a dot is a pattern, not emphasis.
    text = Marks.stars.replacing(text) { groups in
        groups[2] == "*" && groups[3].hasPrefix(".") ? groups[0] : groups[1] + groups[3]
    }
    // "__init__" and "__tests__" are names; bold has more than one word in it, or is
    // written with stars.
    text = Marks.underscores.replacing(text) { groups in
        groups[2] == "__" && Marks.word.matches(groups[3]) ? groups[0] : groups[1] + groups[3]
    }
    text = Marks.heldCode.replacing(text) { groups in
        Int(groups[1]).flatMap { code.indices.contains($0) ? code[$0] : nil } ?? ""
    }
    return Marks.space.replacing(text) { _ in " " }.trimmingCharacters(in: .whitespacesAndNewlines)
}

private struct Mark {
    private let regex: NSRegularExpression

    init(_ pattern: String, _ options: NSRegularExpression.Options = []) {
        // The patterns are the constants below.
        regex = try! NSRegularExpression(pattern: pattern, options: options)
    }

    func matches(_ text: String) -> Bool {
        regex.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)) != nil
    }

    /// `replace` gets the whole match, then each group of it.
    func replacing(_ text: String, _ replace: ([String]) -> String) -> String {
        let source = text as NSString
        var out = ""
        var end = 0
        for match in regex.matches(in: text, range: NSRange(location: 0, length: source.length)) {
            out += source.substring(with: NSRange(location: end, length: match.range.location - end))
            out += replace((0..<match.numberOfRanges).map {
                let range = match.range(at: $0)
                return range.location == NSNotFound ? "" : source.substring(with: range)
            })
            end = NSMaxRange(match.range)
        }
        return end == 0 ? text : out + source.substring(from: end)
    }
}

private enum Marks {
    static let fence = Mark(#"```[\s\S]*?(```|$)"#)
    static let rule = Mark(#"^[ \t]*([*_])([ \t]*\1){2,}[ \t]*$"#, .anchorsMatchLines)
    static let heading = Mark(#"^[ \t]*#{1,6}([ \t]+|$)"#, .anchorsMatchLines)
    static let quote = Mark(#"^[ \t]*(>[ \t]?)+"#, .anchorsMatchLines)
    static let starBullet = Mark(#"^[ \t]*\*[ \t]+"#, .anchorsMatchLines)
    static let tableRow = Mark(#"^[ \t]*\|(.*)\|[ \t]*$"#, .anchorsMatchLines)
    static let tableDivider = Mark(#"^[\s|:\-]*$"#)
    static let link = Mark(#"\[([^\]\n]*)\]\([^)\n]*\)"#)
    static let code = Mark(#"(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)"#)
    static let heldCode = Mark(#"\u0000(\d+)\u0000"#)
    // `\w` is spelled out: it takes in other scripts here, and only ASCII on the desktop.
    static let stars = Mark(#"(^|[^A-Za-z0-9_*/\\.])(\*{1,3})(?=[^\s*/])(.*?[^\s*])\2(?![A-Za-z0-9_*])"#,
                            .anchorsMatchLines)
    static let underscores = Mark(
        #"(^|[^\p{L}\p{N}_/\\.$@#\-])(_{1,3})(?=[^\s_/])(.*?[^\s_])\2(?!\S?[\p{L}\p{N}_])"#,
        .anchorsMatchLines)
    static let word = Mark(#"^[\p{L}\p{N}_]+$"#)
    static let space = Mark(#"\s+"#)
}

import Foundation

/// An answer in a row two lines tall: its headings left out, the lines after them
/// joined, without the marks for bold, lists and code. One that is only a heading
/// shows that. Mirrors the desktop's answerPreview.
enum AnswerPreview {
    /// More than two lines of any row's width; the row cuts the rest with "…".
    private static let enough = 240
    private static let fence = #"^\s*(```|~~~)"#
    private static let heading = #"^\s*(#{1,6}\s|(\*\*|__)[^*_]+(\*\*|__):?\s*$)"#
    private static let rule = #"^\s*([-*_]\s*){3,}$|^\s*\|?[\s:|-]+\|[\s:|-]*$"#

    static func of(_ text: String) -> String {
        let lines = text.components(separatedBy: "\n").filter {
            !$0.allSatisfy(\.isWhitespace) && !$0.matches(fence) && !$0.matches(rule)
        }
        let said = lines.filter { !$0.matches(heading) }
        var preview = ""
        for line in said.isEmpty ? lines : said {
            let words = plain(line.replacing(#"^\s*#{1,6}\s+"#, ""))
            if !words.isEmpty { preview += preview.isEmpty ? words : " " + words }
            if preview.count >= enough { break }
        }
        return preview.isEmpty ? text.trimmingCharacters(in: .whitespacesAndNewlines) : preview
    }

    private static func plain(_ line: String) -> String {
        line.replacing(#"^[\s>]*(?:[-*+]\s+|\d+[.)]\s+)?(?:\[[ xX]\]\s+)?"#, "")
            .replacing(#"!?\[([^\]]*)\]\([^)]*\)"#, "$1")
            .replacing(#"(\*\*|__)(.+?)\1"#, "$2")
            .replacing(#"(^|[\s(])[*_](\S(?:.*?\S)?)[*_](?=$|[\s).,:;!?])"#, "$1$2")
            .replacing(#"`+([^`]*)`+"#, "$1")
            .replacing(#"\s*\|\s*"#, " ")
            .trimmingCharacters(in: .whitespaces)
    }
}

private extension String {
    func matches(_ pattern: String) -> Bool { range(of: pattern, options: .regularExpression) != nil }
    func replacing(_ pattern: String, _ with: String) -> String {
        replacingOccurrences(of: pattern, with: with, options: .regularExpression)
    }
}

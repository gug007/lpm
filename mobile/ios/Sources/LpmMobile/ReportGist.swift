import Foundation

/// An agent's report in a line. The desktop's conversation/plainText.ts.
enum ReportGist {
    private static let fence = regex(#"```[\s\S]*?(?:```|$)"#)
    /// A heading, a table, a rule or HTML.
    private static let noWords = regex(#"^\s*(?:#{1,6}\s|\||[-=*_]{3,}\s*$|<)"#)
    private static let listItem = regex(#"^\s*(?:[-*+]|\d+[.)])\s"#)
    private static let sentenceEnd = regex(#"[.!?](?=\s+[^\s\p{Ll}])"#)
    private static let fullStop = regex(#"([^.])\.$"#)
    private static let markdown: [(NSRegularExpression, String)] = [
        (regex(#"`([^`]*)`"#), "$1"),
        (regex(#"!?\[([^\]]*)\]\([^)]*\)"#), "$1"),
        (regex(#"^\s{0,3}(#{1,6}\s+|>\s?|[-*+]\s+|\d+\.\s+)"#), ""),
        (regex(#"\*\*([^*]+)\*\*"#), "$1"),
        (regex(#"__([^_]+)__"#), "$1"),
        (regex(#"\*([^*\n]+)\*"#), "$1"),
        (regex(#"\s+"#), " "),
    ]

    private static func regex(_ pattern: String) -> NSRegularExpression { try! NSRegularExpression(pattern: pattern) }

    private static func matches(_ expression: NSRegularExpression, _ text: String) -> Bool {
        expression.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)) != nil
    }

    private static func replacing(_ expression: NSRegularExpression, in text: String, with template: String) -> String {
        expression.stringByReplacingMatches(in: text, range: NSRange(text.startIndex..., in: text), withTemplate: template)
    }

    /// Markdown as the words it reads as.
    private static func words(_ line: String) -> String {
        markdown.reduce(line) { replacing($1.0, in: $0, with: $1.1) }.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// The first thing a report says, on one line: past its headings and any line that
    /// only leads up to what comes next, up to its first full stop.
    static func firstSentence(_ report: String) -> String {
        let lines = replacing(fence, in: report, with: "\n\n").components(separatedBy: "\n")
            .map { matches(noWords, $0) ? "" : $0 }
        var lead = ""
        var i = 0
        while i < lines.count {
            defer { i += 1 }
            guard !words(lines[i]).isEmpty else { continue }
            // A paragraph goes on over the lines it was broken at; a list item is its own.
            var said = lines[i]
            while i + 1 < lines.count, !lines[i + 1].trimmingCharacters(in: .whitespaces).isEmpty,
                  !matches(listItem, lines[i + 1]) {
                i += 1
                said += " " + lines[i]
            }
            var sentence = words(said)
            if let end = sentenceEnd.firstMatch(in: sentence, range: NSRange(sentence.startIndex..., in: sentence)),
               let range = Range(end.range, in: sentence) {
                sentence = String(sentence[..<range.upperBound])
            }
            if !sentence.hasSuffix(":") { return replacing(fullStop, in: sentence, with: "$1") }
            if lead.isEmpty { lead = sentence }
        }
        return lead
    }
}

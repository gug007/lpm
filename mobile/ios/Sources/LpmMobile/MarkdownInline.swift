import SwiftUI

enum MarkdownInline {
    /// Emphasis and links are left to SwiftUI's own handling of the parsed
    /// presentation intents; only inline code needs painting, since a code span
    /// carries no font of its own.
    static func render(_ text: String, link: ((String) -> URL?)? = nil) -> AttributedString {
        var attributed = parse(text)
        let runs = attributed.runs.map { ($0.range, $0.inlinePresentationIntent ?? []) }
        for (range, intent) in runs {
            if intent.contains(.code) {
                attributed[range].font = .system(.callout, design: .monospaced)
                attributed[range].foregroundColor = SwiftUI.Color.accentColor
            }
            // A file a step touched, named in code or bold, opens it.
            if let link, intent.contains(.code) || intent.contains(.stronglyEmphasized),
               let url = link(String(attributed[range].characters)) {
                attributed[range].link = url
                attributed[range].underlineStyle = .single
            }
        }
        return attributed
    }

    /// Emphasis, code and links, as Foundation's own Markdown parser reads them.
    static func parse(_ text: String) -> AttributedString {
        let options = AttributedString.MarkdownParsingOptions(
            allowsExtendedAttributes: true,
            interpretedSyntax: .inlineOnlyPreservingWhitespace,
            failurePolicy: .returnPartiallyParsedIfPossible)
        return (try? AttributedString(markdown: keepingTildes(text), options: options)) ?? AttributedString(text)
    }

    /// Code, an escape or an address, whose tildes stay as they are, or a run of tildes.
    private static let tildes = #/(`+)(?!`)(?s:.*?[^`])\1(?!`)|`+|\\.|(?:https?://|www\.)\S+|~+/#

    /// Only `~~` crosses out: Foundation would also cross out from the "~" of "5~10 min"
    /// to the next one, so a lone one is escaped.
    private static func keepingTildes(_ text: String) -> String {
        guard text.contains("~") else { return text }
        return text.replacing(tildes) { $0.output.0 == "~" ? "\\~" : String($0.output.0) }
    }
}

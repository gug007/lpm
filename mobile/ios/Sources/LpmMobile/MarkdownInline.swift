import SwiftUI

enum MarkdownInline {
    /// Emphasis and links are left to SwiftUI's own handling of the parsed
    /// presentation intents; only inline code needs painting, since a code span
    /// carries no font of its own.
    static func render(_ text: String, link: ((String) -> URL?)? = nil) -> AttributedString {
        let options = AttributedString.MarkdownParsingOptions(
            allowsExtendedAttributes: true,
            interpretedSyntax: .inlineOnlyPreservingWhitespace,
            failurePolicy: .returnPartiallyParsedIfPossible)
        guard var attributed = try? AttributedString(markdown: text, options: options) else {
            return AttributedString(text)
        }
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
}

import Foundation

/// The next steps a reply ends on, which offer to be asked for: the list that's its
/// last block, or the one before a closing question, under words that offer them. A
/// list with lists in its items is the reply's own matter. The desktop's
/// remarkFollowUps.ts.
enum MarkdownFollowUps {
    /// Words that say a list is what to do next, rather than what was done.
    private static let leadIn = #/(?i)\b(next steps?|next up|follow[- ]?ups?|suggest\w*|recommend\w*|could also|you (?:might|may|could)|want me to|would you like|shall I|should I|options?|ideas?|consider|from here|if you(?:'d| would)? like)\b/#
    /// A closing question that offers the list above it points back at it; one that
    /// asks about something else leaves a list of what was done as it is.
    private static let pointsBack = #/(?i)\b(these|those|them|either|any|which|both|all of|one of|the above)\b/#
    private static let maxItems = 8
    private static let maxChars = 300

    /// Each next step's words, by its list item's block id.
    static func items(_ blocks: [MarkdownBlock]) -> [Int: String] {
        guard let last = blocks.last else { return [:] }
        let asks = last.isParagraph && plain(last.text).hasSuffix("?")
        let end = asks ? blocks.count - 1 : blocks.count
        var start = end
        while start > 0, blocks[start - 1].listDepth != nil { start -= 1 }
        let list = blocks[start..<end]
        guard !list.isEmpty, list.count <= maxItems, list.allSatisfy({ $0.listDepth == 0 }) else { return [:] }
        let lead = start > 0 ? blocks[start - 1] : nil
        let leads = lead.map { ($0.isParagraph || $0.isHeading) && offers(plain($0.text)) } ?? false
        let question = plain(last.text)
        let offered = asks && offers(question) && question.firstMatch(of: pointsBack) != nil
        guard leads || offered else { return [:] }
        var items: [Int: String] = [:]
        for item in list {
            let text = plain(item.text)
            if !text.isEmpty, text.count <= maxChars { items[item.id] = text }
        }
        return items
    }

    private static func offers(_ text: String) -> Bool { text.firstMatch(of: leadIn) != nil }

    /// An item's words on one line, its code spans still in backticks.
    static func plain(_ text: String) -> String {
        let options = AttributedString.MarkdownParsingOptions(
            interpretedSyntax: .inlineOnlyPreservingWhitespace, failurePolicy: .returnPartiallyParsedIfPossible)
        let parsed = (try? AttributedString(markdown: text, options: options)) ?? AttributedString(text)
        let words = parsed.runs.map { run in
            let said = String(parsed[run.range].characters)
            return run.inlinePresentationIntent?.contains(.code) == true ? "`\(said)`" : said
        }
        return words.joined().replacing(#/\s+/#, with: " ").trimmingCharacters(in: .whitespaces)
    }
}

private extension MarkdownBlock {
    var isParagraph: Bool { if case .paragraph = kind { return true }; return false }
    var isHeading: Bool { if case .heading = kind { return true }; return false }
    var listDepth: Int? { if case .listItem(_, let depth) = kind { return depth }; return nil }
}

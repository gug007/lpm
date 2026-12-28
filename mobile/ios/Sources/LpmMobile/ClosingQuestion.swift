import Foundation

/// A finished reply that ends on a question to the reader, and the answers it offers
/// when they can be told from its words: yes or no, or the two ways it names
/// ("Should I push it now, or wait for review?"), also when it offers with the bare verb
/// ("Push it?"). The desktop's src/conversation/closingQuestion.ts.
struct ClosingQuestion: Equatable {
    let question: String
    /// Two answers to send as they are, or none when the reader has to write one.
    let options: [String]

    private static let lead = #/(?i)(?:(?:so|ok(?:ay)?|now|then),?\s+)?(?:do you want me to|would you like me to|want me to|should i|shall i|should we|shall we|do you want to|would you like to|do you want|would you like|do you prefer|would you prefer|prefer|i can|we can)\s+/#
    private static let offer = #/(?i)(?:(?:so|ok(?:ay)?|now|then),?\s+)?(?:do you want me to|would you like me to|want me to|should i|shall i|should we|shall we)\s+(?=\S{2})/#
    private static let yesNo = #/(?i)(?:(?:so|ok(?:ay)?|now|then),?\s+)?(?:should|shall|do|does|did|can|could|would|will|is|are|was|were|want|may|have|has|ready|ok(?:ay)?)\b/#
    private static let wh = #/(?i)\b(?:which|what|how|where|when|who|whom|whose|why)\b/#
    /// What an agent offers to do. Verbs that ask the reader for something (send, tell,
    /// pick, name) are left out: yes or no wouldn't answer them.
    private static let offersTo = #/(?i)(?:(?:so|ok(?:ay)?|now|then|also),?\s+)?(?=(?:re-?)?(?:add|apply|archive|build|bump|check|clean|close|commit|continue|convert|copy|create|delete|deploy|disable|draft|drop|enable|expand|extend|extract|finish|fit|fix|generate|go|implement|include|install|investigate|keep|leave|make|merge|migrate|move|open|patch|proceed|publish|push|rebase|refactor|remove|rename|replace|reset|restart|restore|retry|revert|rewrite|roll|run|save|score|ship|simplify|skip|split|squash|start|stash|stop|swap|switch|tackle|test|tidy|trim|try|turn|undo|update|upgrade|use|verify|wait|wire|write)\b)/#
    /// Asks the reader for something said or sent, which yes or no wouldn't answer.
    private static let asks = #/(?i)(?:(?:so|ok(?:ay)?|now|then),?\s+)?(?:can|could|would|will)\s+you\s+(?:please\s+)?(?:tell|share|paste|send|give|show|provide|describe|explain|clarify|specify|name|pick|choose|list|say|point|upload|attach|let me know)\b/#
    /// A second question rather than the second way: "or is it fine as it is?".
    private static let asksAgain = #/(?i)(?:which|what|how|where|when|who|whom|whose|why|is|are|was|were|does|did|can|could|would|will|should|shall|do\s+(?:i|you|we|they))\b/#
    private static let shortened = ["e.g", "i.e", " vs"]
    private static let maxWords = 7
    private static let maxChars = 400

    /// The question in fewer words, where the reply already asks it whole: what the
    /// agent offers to do, "Push it?" for "Should I push it?".
    var short: String {
        let rest = Self.withoutOffer(question)
        return rest.prefix(1).uppercased() + rest.dropFirst()
    }

    private static func withoutOffer(_ text: String) -> String {
        text.prefixMatch(of: offer).map { String(text[$0.range.upperBound...]) } ?? text
    }

    /// Nil for a reply that doesn't end on a question.
    static func of(_ text: String) -> ClosingQuestion? {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.trimmingCharacters(in: CharacterSet(charactersIn: "*`)")).hasSuffix("?") else { return nil }
        let blocks = trimmed.split(separator: #/\n\s*\n/#, omittingEmptySubsequences: false).map(String.init)
        let last = blocks.last?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        guard !last.isEmpty, last.count <= maxChars,
              last.prefixMatch(of: #/(?:[-*+]\s|[>#|]|\d+[.)]\s|```)/#) == nil else { return nil }
        let words = plain(last)
        guard words.hasSuffix("?") else { return nil }
        let ends = words.ranges(of: #/[.!?]\s+(?=\S)/#)
        let start = ends.last { end in !shortened.contains { words[..<end.lowerBound].lowercased().hasSuffix($0) } }?.upperBound
            ?? words.startIndex
        let question = String(words[start...])
        let afterList = blocks.count > 1
            && blocks[blocks.count - 2].firstMatch(of: #/^\s*(?:[-*+]|\d+[.)])\s/#.anchorsMatchLineEndings()) != nil
        return ClosingQuestion(question: question, options: afterList ? [] : options(question))
    }

    private static func options(_ question: String) -> [String] {
        let body = String(question.dropLast()).trimmingCharacters(in: .whitespaces)
        let ors = body.split(separator: #/(?i),?\s+or\s+/#, omittingEmptySubsequences: false)
            .map { $0.trimmingCharacters(in: .whitespaces) }
        guard ors.count == 2 else { return ors.count == 1 ? yesOrNo(body) : [] }
        let first = ors[0]
        if ors[1].lowercased() == "not" { return yesOrNo(first) }
        let second = withoutOffer(ors[1])
        let lead = first.prefixMatch(of: lead)?.range ?? first.prefixMatch(of: offersTo)?.range
        let a = lead.map { String(first[$0.upperBound...]) } ?? ""
        return !a.isEmpty && fits(a) && fits(second) && a.firstMatch(of: wh) == nil && second.prefixMatch(of: asksAgain) == nil
            ? [capital(a), capital(second)] : []
    }

    private static func yesOrNo(_ body: String) -> [String] {
        (body.prefixMatch(of: yesNo) != nil || body.prefixMatch(of: offersTo) != nil)
            && body.prefixMatch(of: asks) == nil && body.firstMatch(of: wh) == nil ? ["Yes", "No"] : []
    }

    private static func fits(_ part: String) -> Bool {
        !part.isEmpty && !part.contains(",") && part.filter { $0 == "(" }.count == part.filter { $0 == ")" }.count
            && part.split(whereSeparator: \.isWhitespace).count <= maxWords
    }

    private static func capital(_ part: String) -> String {
        var rest = String(part.dropFirst())
        while let end = rest.last, ".,;:".contains(end) { rest.removeLast() }
        return part.prefix(1).uppercased() + rest
    }

    /// The words as read: no emphasis marks or code ticks, links as their text.
    private static func plain(_ markdown: String) -> String {
        markdown
            .replacing(#/!?\[([^\]]*)\]\([^)]*\)/#) { String($0.1) }
            .replacing(#/(?s)`(?=\S)(.*?\S)`/#) { String($0.1) }
            .replacing(#/(?s)\*\*(?=\S)(.*?\S)\*\*/#) { String($0.1) }
            .replacing(#/(?s)\*(?=\S)(.*?\S)\*/#) { String($0.1) }
            .replacing(#/\s+/#, with: " ")
            .trimmingCharacters(in: .whitespaces)
    }
}

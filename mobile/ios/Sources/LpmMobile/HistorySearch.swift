import Foundation

/// The words of a History search, as the Mac takes them: a prompt has to have all of them,
/// in any order, and words in quotes are one phrase.
enum HistorySearch {
    static func terms(_ search: String) -> [String] {
        let isQuote = { (letter: Character) in "\"“”".contains(letter) }
        var terms: [String] = []
        var rest = search.drop(while: \.isWhitespace)
        while let first = rest.first {
            let term: Substring
            if isQuote(first) {
                rest = rest.dropFirst()
                term = rest.prefix { !isQuote($0) }
                rest = rest.dropFirst(term.count + 1)
            } else {
                term = rest.prefix { !$0.isWhitespace }
                rest = rest.dropFirst(term.count)
            }
            let word = term.trimmingCharacters(in: .whitespacesAndNewlines)
            if !word.isEmpty { terms.append(word) }
            rest = rest.drop(while: \.isWhitespace)
        }
        return terms
    }

    /// Whether each word is in one of the `fields`.
    static func matches(_ search: String, _ fields: [String]) -> Bool {
        terms(search).allSatisfy { term in
            fields.contains { find(term, in: $0, from: $0.startIndex) != nil }
        }
    }

    /// Where `term` comes next, telling capitals apart only outside A–Z, as the Mac does.
    static func find(_ term: String, in text: String, from: String.Index) -> Range<String.Index>? {
        let wanted = term.utf8.map(folded)
        guard !wanted.isEmpty else { return nil }
        let letters = text.utf8
        var at = from
        while at < letters.endIndex {
            if folded(letters[at]) == wanted[0] {
                var end = at
                if wanted.allSatisfy({ letter in
                    guard end < letters.endIndex, folded(letters[end]) == letter else { return false }
                    end = letters.index(after: end)
                    return true
                }) { return at..<end }
            }
            at = letters.index(after: at)
        }
        return nil
    }

    private static func folded(_ letter: UInt8) -> UInt8 {
        (65...90).contains(letter) ? letter + 32 : letter
    }
}

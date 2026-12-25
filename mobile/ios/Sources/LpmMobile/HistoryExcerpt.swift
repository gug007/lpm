import SwiftUI

/// What a History row shows of a prompt while searching: how it begins, or what surrounds
/// the words searched for when those come further down than the row reaches.
struct HistoryExcerpt: Equatable {
    struct Piece: Equatable {
        let text: String
        let match: Bool
    }

    let pieces: [Piece]

    /// More than a row's three lines ever hold.
    private static let drawn = 600
    /// About the letters a line of the row holds on a phone, and its lines.
    private static let line = 36
    private static let lines = 3
    /// How much is shown ahead of a match further down.
    private static let lead = 30

    init(_ text: String, search: String) {
        let phrase = search.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let first = Self.find(phrase, in: text, from: text.startIndex) else {
            pieces = [Piece(text: String(text.prefix(Self.drawn)), match: false)]
            return
        }
        let near = !Self.shows(text, upTo: first.upperBound)
        let start = near ? Self.start(of: text, near: first.lowerBound) : text.startIndex
        let end = text.index(start, offsetBy: Self.drawn, limitedBy: text.endIndex) ?? text.endIndex
        var pieces = start > text.startIndex ? [Piece(text: "… ", match: false)] : []
        func add(_ range: Range<String.Index>, match: Bool) {
            guard !range.isEmpty else { return }
            let part = String(text[range])
            pieces.append(Piece(text: near ? Self.flat(part) : part, match: match))
        }
        var at = start
        var next: Range<String.Index>? = first
        while let found = next, found.lowerBound < end {
            add(at..<found.lowerBound, match: false)
            add(found, match: true)
            at = found.upperBound
            next = Self.find(phrase, in: text, from: at)
        }
        if at < end { add(at..<end, match: false) }
        self.pieces = pieces
    }

    var attributed: AttributedString {
        pieces.reduce(into: AttributedString()) { whole, piece in
            var part = AttributedString(piece.text)
            if piece.match { part.backgroundColor = SwiftUI.Color.yellow.opacity(0.4) }
            whole += part
        }
    }

    /// Found as the Mac's search finds it: the words as one phrase, telling capitals apart
    /// only outside A–Z.
    private static func find(_ phrase: String, in text: String, from: String.Index) -> Range<String.Index>? {
        let wanted = phrase.utf8.map(folded)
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

    /// Whether the row, showing the prompt from its start, reaches `end`.
    private static func shows(_ text: String, upTo end: String.Index) -> Bool {
        var taken = 1, column = 0
        var at = text.startIndex
        while at < end {
            if text[at].isNewline {
                taken += 1
                column = 0
            } else {
                column += 1
                if column > line {
                    taken += 1
                    column = 1
                }
            }
            if taken > lines { return false }
            at = text.index(after: at)
        }
        return true
    }

    /// From a word's start, `lead` letters or less ahead of the match.
    private static func start(of text: String, near match: String.Index) -> String.Index {
        guard let from = text.index(match, offsetBy: -lead, limitedBy: text.startIndex),
              from > text.startIndex else { return text.startIndex }
        guard let gap = text[from..<match].firstIndex(where: \.isWhitespace) else { return from }
        return text[gap..<match].firstIndex { !$0.isWhitespace } ?? match
    }

    private static func flat(_ part: String) -> String {
        part.replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression)
    }
}

import SwiftUI

/// What a History row shows of a prompt while searching: how it begins, or what surrounds
/// each of the words searched for when one comes further down than the row reaches.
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
    /// How much is shown ahead of a match further down, at most.
    private static let lead = 30
    /// What the mark between two parts takes: less than that left out is shown.
    private static let gap = 3

    init(_ text: String, search: String) {
        let terms = HistorySearch.terms(search)
        let places = terms.compactMap { HistorySearch.find($0, in: text, from: text.startIndex) }
            .sorted { $0.lowerBound < $1.lowerBound }
        let near = places.contains { !Self.shows(text, upTo: $0.upperBound) }
        let start = text.startIndex
        let parts = near ? Self.parts(of: text, around: places)
            : [start..<(text.index(start, offsetBy: Self.drawn, limitedBy: text.endIndex) ?? text.endIndex)]
        var pieces: [Piece] = []
        var shownTo = start
        for part in parts {
            if part.lowerBound > shownTo { pieces.append(Piece(text: pieces.isEmpty ? "… " : " … ", match: false)) }
            shownTo = part.upperBound
            func add(_ range: Range<String.Index>, match: Bool) {
                guard !range.isEmpty else { return }
                let words = String(text[range])
                pieces.append(Piece(text: near ? Self.flat(words) : words, match: match))
            }
            var at = part.lowerBound
            for found in Self.marks(terms, in: text, part) {
                add(at..<found.lowerBound, match: false)
                add(found, match: true)
                at = found.upperBound
            }
            if at < part.upperBound { add(at..<part.upperBound, match: false) }
        }
        self.pieces = pieces
    }

    var attributed: AttributedString {
        pieces.reduce(into: AttributedString()) { whole, piece in
            var part = AttributedString(piece.text)
            if piece.match { part.backgroundColor = SwiftUI.Color.yellow.opacity(0.4) }
            whole += part
        }
    }

    /// Every place one of the words starts in `part`, in order, those that meet as one.
    private static func marks(_ terms: [String], in text: String, _ part: Range<String.Index>) -> [Range<String.Index>] {
        var found: [Range<String.Index>] = []
        for term in terms {
            var next = HistorySearch.find(term, in: text, from: part.lowerBound)
            while let place = next, place.lowerBound < part.upperBound {
                found.append(place)
                next = HistorySearch.find(term, in: text, from: place.upperBound)
            }
        }
        return found.sorted { $0.lowerBound < $1.lowerBound }.reduce(into: []) { joined, place in
            if let last = joined.last, place.lowerBound <= last.upperBound {
                joined[joined.count - 1] = last.lowerBound..<max(last.upperBound, place.upperBound)
            } else {
                joined.append(place)
            }
        }
    }

    /// What surrounds each word, sharing the row's lines between them. The last part runs on,
    /// for the row to cut where its lines end.
    private static func parts(of text: String, around places: [Range<String.Index>]) -> [Range<String.Index>] {
        let share = line * lines / places.count
        let lead = min(Self.lead, share * 2 / 5)
        var parts: [Range<String.Index>] = []
        for place in places {
            let from = start(of: text, near: place.lowerBound, lead: lead)
            let tail = share - lead - text.distance(from: place.lowerBound, to: place.upperBound)
            let to = end(of: text, near: place.upperBound, tail: max(0, tail))
            if let last = parts.last,
               from <= text.index(last.upperBound, offsetBy: gap, limitedBy: text.endIndex) ?? text.endIndex {
                parts[parts.count - 1] = last.lowerBound..<max(last.upperBound, to)
            } else {
                parts.append(from..<to)
            }
        }
        let last = parts.removeLast().lowerBound
        parts.append(last..<(text.index(last, offsetBy: drawn, limitedBy: text.endIndex) ?? text.endIndex))
        return parts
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
    private static func start(of text: String, near match: String.Index, lead: Int) -> String.Index {
        guard let from = text.index(match, offsetBy: -lead, limitedBy: text.startIndex),
              from > text.startIndex else { return text.startIndex }
        guard let gap = text[from..<match].firstIndex(where: \.isWhitespace) else { return from }
        return text[gap..<match].firstIndex { !$0.isWhitespace } ?? match
    }

    /// To a word's end, `tail` letters or less past the match.
    private static func end(of text: String, near match: String.Index, tail: Int) -> String.Index {
        guard let to = text.index(match, offsetBy: tail, limitedBy: text.endIndex),
              to < text.endIndex else { return text.endIndex }
        return text[match...to].lastIndex(where: \.isWhitespace) ?? match
    }

    private static func flat(_ part: String) -> String {
        part.replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression)
    }
}

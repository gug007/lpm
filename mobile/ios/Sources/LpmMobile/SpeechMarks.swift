import Foundation

/// What a reply marks while it's read: the sentence and the word, in the words of
/// one block as `MarkdownProse` draws them.
struct SpokenMark: Equatable {
    let block: Int
    let sentence: NSRange
    let word: NSRange?
}

/// Where each sentence read aloud shows on screen, found once per reading. Reading
/// drops what isn't said — a link's address, symbols, Markdown — and the words left
/// are spelled as shown, so each sentence's words are found again in its block, in
/// order.
struct SpeechMarks {
    private struct Word {
        /// The word in the sentence as read.
        let spoken: NSRange
        /// Its letters on screen; nil when they couldn't be found.
        let shown: NSRange?
    }

    private struct Sentence {
        let block: Int
        let shown: NSRange
        let words: [Word]
    }

    /// By segment; nil where none of a sentence's words could be found.
    private let sentences: [Sentence?]

    init(_ markdown: String, segments: [SpeechSegment]) {
        var sentences = [Sentence?](repeating: nil, count: segments.count)
        let read = Dictionary(grouping: segments.indices) { segments[$0].blockID }
        for block in MarkdownBlock.parse(markdown, labels: true) {
            guard let indices = read[block.id] else { continue }
            let shown = MarkdownProse.plain(block.text) as NSString
            for (i, words) in zip(indices, Self.align(shown, indices.map { segments[$0].text })) {
                let found = words.compactMap(\.shown)
                guard let first = found.first, let last = found.last else { continue }
                let end = Self.tokenEnd(shown, last)
                sentences[i] = Sentence(block: block.id, shown: NSRange(location: first.location, length: end - first.location),
                                        words: words)
            }
        }
        self.sentences = sentences
    }

    /// Segment `segment` as shown, with the word at `word` in its text when the voice
    /// says which.
    func mark(segment: Int, word: NSRange?) -> SpokenMark? {
        guard sentences.indices.contains(segment), let sentence = sentences[segment] else { return nil }
        let shown = word.flatMap { said in sentence.words.first { NSLocationInRange(said.location, $0.spoken) }?.shown }
        return SpokenMark(block: sentence.block, sentence: sentence.shown, word: shown)
    }

    /// The segment to read on from at `offset` in block `block`'s words: the last of its
    /// sentences that starts there or before, else its first; nil where none of it is read.
    func segment(block: Int, at offset: Int) -> Int? {
        var first: Int?
        var before: Int?
        for (i, sentence) in sentences.enumerated() {
            guard let sentence, sentence.block == block else { continue }
            if first == nil { first = i }
            if sentence.shown.location <= offset { before = i }
        }
        return before ?? first
    }

    /// Each sentence's words and where they show in `shown`, the sentences in the order read.
    private static func align(_ shown: NSString, _ sentences: [String]) -> [[Word]] {
        var cursor = 0
        return sentences.map { sentence in
            let said = sentence as NSString
            return tokens(said).map { token in
                let core = core(of: token, in: said)
                guard core.length > 0, let at = find(said.substring(with: core), in: shown, from: cursor) else {
                    return Word(spoken: token, shown: nil)
                }
                cursor = NSMaxRange(at)
                return Word(spoken: token, shown: at)
            }
        }
    }

    /// How far a word looks ahead for itself: past what reading dropped, not into another sentence.
    private static let reach = 300

    private static func find(_ word: String, in shown: NSString, from start: Int) -> NSRange? {
        var from = start
        let end = min(shown.length, start + reach)
        while from < end {
            let at = shown.range(of: word, options: [.literal], range: NSRange(location: from, length: end - from))
            if at.location == NSNotFound { return nil }
            if !isWordCharacter(shown, at.location - 1), !isWordCharacter(shown, NSMaxRange(at)) { return at }
            from = at.location + 1
        }
        return nil
    }

    private static func tokens(_ text: NSString) -> [NSRange] {
        var out: [NSRange] = []
        var start: Int?
        for i in 0...text.length {
            let space = i == text.length || isSpace(text.character(at: i))
            if space, let s = start {
                out.append(NSRange(location: s, length: i - s))
                start = nil
            } else if !space, start == nil {
                start = i
            }
        }
        return out
    }

    /// The token without the punctuation around it.
    private static func core(of token: NSRange, in text: NSString) -> NSRange {
        var a = token.location
        var b = NSMaxRange(token)
        while a < b, !isWordCharacter(text, a) { a += 1 }
        while b > a, !isWordCharacter(text, b - 1) { b -= 1 }
        return NSRange(location: a, length: b - a)
    }

    /// Where the word ends on screen with the punctuation after it, which the sentence takes in.
    private static func tokenEnd(_ shown: NSString, _ word: NSRange) -> Int {
        var end = NSMaxRange(word)
        while end < shown.length, !isSpace(shown.character(at: end)) { end += 1 }
        return end
    }

    private static func isSpace(_ c: unichar) -> Bool {
        guard let scalar = Unicode.Scalar(c) else { return false }
        return CharacterSet.whitespacesAndNewlines.contains(scalar) || scalar == "\u{2028}"
    }

    private static func isWordCharacter(_ text: NSString, _ i: Int) -> Bool {
        guard i >= 0, i < text.length, let scalar = Unicode.Scalar(text.character(at: i)) else { return false }
        return CharacterSet.alphanumerics.contains(scalar)
    }
}

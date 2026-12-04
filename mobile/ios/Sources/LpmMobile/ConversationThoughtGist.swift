import Foundation

/// A thought in its first sentence, to read beside its time: the title it opens with
/// when it has one, as a summarised thought does, or else its first sentence. Nil for a
/// thought with no words. The desktop's conversation/thoughtGist.ts. Read once for a
/// thought's words, however often the line it joins and the line it's drawn on are drawn.
func thoughtGist(_ thinking: String) -> String? {
    let key = thinking as NSString
    if let known = thoughtGists.object(forKey: key) { return known.gist }
    let gist = readGist(thinking)
    thoughtGists.setObject(KnownGist(gist), forKey: key)
    return gist
}

private final class KnownGist {
    let gist: String?

    init(_ gist: String?) { self.gist = gist }
}

private let thoughtGists: NSCache<NSString, KnownGist> = {
    let cache = NSCache<NSString, KnownGist>()
    cache.countLimit = 500
    return cache
}()

private func readGist(_ thinking: String) -> String? {
    let maxChars = 140
    guard let first = firstParagraph(thinking) else { return nil }
    let opening = first.components(separatedBy: "\n")[0].trimmingCharacters(in: .whitespaces)
    let title = opening.wholeMatch(of: #/#{1,6}\s+(?<a>.+)|\*\*(?<b>[^*\n]+)\*\*|__(?<c>[^_\n]+)__/#)
        .map { String($0.a ?? $0.b ?? $0.c ?? "") }
    let words = MarkdownText.plainText(title ?? first)
        .replacing(#/\s+/#, with: " ").trimmingCharacters(in: .whitespaces)
    var sentence = words.firstMatch(of: #/^.+?[.!?](?=\s|$)/#).map { String($0.output) } ?? words
    if sentence.hasSuffix(".") || sentence.hasSuffix(":") { sentence.removeLast() }
    guard !sentence.isEmpty else { return nil }
    guard sentence.count > maxChars else { return sentence }
    let cut = String(sentence.prefix(maxChars))
    let end = cut.lastIndex(of: " ") ?? cut.endIndex
    return cut[..<end].trimmingCharacters(in: .whitespaces) + "…"
}

/// The text's first paragraph that isn't blank, trimmed, without parting the rest.
private func firstParagraph(_ text: String) -> String? {
    var rest = text[...]
    while true {
        let gap = rest.range(of: "\n\n")
        let paragraph = rest[..<(gap?.lowerBound ?? rest.endIndex)].trimmingCharacters(in: .whitespacesAndNewlines)
        if !paragraph.isEmpty { return paragraph }
        guard let gap else { return nil }
        rest = rest[gap.upperBound...]
    }
}

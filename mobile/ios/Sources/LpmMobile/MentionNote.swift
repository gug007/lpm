import Foundation

/// One of the project's notes, as the "@" list offers it and the prompt carries it
/// (the desktop's noteMentions.ts).
struct MentionNote: Identifiable, Equatable {
    let id: String
    let chatTitle: String
    let ts: Int          // unix millis
    let text: String

    static let maxFound = 5
    private static let labelChars = 120
    private static let chipChars = 22

    init(_ o: [String: Any]) {
        id = o["id"] as? String ?? ""
        chatTitle = o["chatTitle"] as? String ?? ""
        ts = (o["ts"] as? NSNumber)?.intValue ?? 0
        text = o["text"] as? String ?? ""
    }

    var start: String { Self.start(of: text) }

    /// The note, whole, under the line `PromptPieces` reads it back by. Its fence is
    /// longer than any inside it.
    var block: String {
        let longest = text.matches(of: #/`+/#).map { $0.output.count }.max() ?? 0
        let fence = String(repeating: "`", count: max(3, longest + 1))
        return "Project note:\n\(fence)\n\(text.trimmingCharacters(in: .whitespacesAndNewlines))\n\(fence)\n"
    }

    /// A note's first words, for its chip.
    static func name(_ text: String) -> String {
        let lines = text.components(separatedBy: "\n")
        let line = start(of: lines.first { !$0.allSatisfy(\.isWhitespace) } ?? "")
        guard line.count > chipChars else { return line }
        let cut = line.prefix(chipChars)
        return String(cut[..<(cut.lastIndex(of: " ") ?? cut.endIndex)]) + "…"
    }

    private static func start(of text: String) -> String {
        let words = text
            .replacing(#/(?m)^ {0,3}(?:#{1,6}\s+|>\s?|[-*+]\s+|\d+\.\s+)/#, with: "")
            .replacing(#/!?\[([^\]]*)\]\([^)]*\)/#) { $0.output.1 }
            .replacing(#/\*\*([^*]+)\*\*/#) { $0.output.1 }
            .replacing("`", with: "")
            .split(whereSeparator: \.isWhitespace).joined(separator: " ")
        return String(words.prefix(labelChars))
    }
}

extension Array where Element == MentionNote {
    /// The newest for a bare "@"; those with what's typed after it otherwise.
    func matching(_ fragment: String) -> [MentionNote] {
        var seen = Set<String>()
        let notes = filter { seen.insert($0.id).inserted }.sorted { $0.ts > $1.ts }
        let hits = fragment.isEmpty ? notes : notes.found(by: fragment, word: .notes) {
            $0.text.localizedCaseInsensitiveContains(fragment)
        }
        return Array(hits.prefix(MentionNote.maxFound))
    }
}

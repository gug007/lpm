import Foundation

/// Where a session's work stands, as `remote_memory/stage.rs` reads it: the "Next:"
/// line of the newest timeline entry, else the first sentence of Current state.
func demoMemoryStage(_ content: String) -> [String: Any]? {
    if let next = nextStep(content) { return ["next": true, "text": next] }
    return firstSentence(section(content, "Current state")).map { ["next": false, "text": $0] }
}

private func plain(_ line: String) -> String {
    line.trimmingCharacters(in: .whitespaces)
        .replacingOccurrences(of: #"^(?:[#>*+-]+|\d+\.)\s+|\*\*|`"#, with: "", options: .regularExpression)
}

private func section(_ content: String, _ title: String) -> [String] {
    let lines = content.components(separatedBy: "\n")
    guard let at = lines.firstIndex(where: { $0.lowercased().hasPrefix("## " + title.lowercased()) }) else { return [] }
    return Array(lines[(at + 1)...].prefix { !$0.hasPrefix("## ") && !$0.hasPrefix("# ") })
}

private func nextStep(_ content: String) -> String? {
    let timeline = section(content, "Timeline")
    guard let newest = timeline.lastIndex(where: { $0.hasPrefix("### ") }) else { return nil }
    let entry = timeline[(newest + 1)...].map(plain)
    guard let at = entry.firstIndex(where: { $0.lowercased().hasPrefix("next:") }) else { return nil }
    let said = entry[at].dropFirst("next:".count).trimmingCharacters(in: .whitespaces)
    let text = said.isEmpty && at + 1 < entry.count ? entry[at + 1] : said
    return text.isEmpty ? nil : text
}

private func firstSentence(_ lines: [String]) -> String? {
    let paragraph = lines.drop { $0.trimmingCharacters(in: .whitespaces).isEmpty }.enumerated().prefix { i, line in
        i == 0 || !line.trimmingCharacters(in: .whitespaces).isEmpty
            && line.range(of: #"^\s*(?:[*+-]|\d+\.)\s"#, options: .regularExpression) == nil
    }
    let text = paragraph.map { plain($0.element) }.joined(separator: " ")
    guard !text.isEmpty else { return nil }
    guard let end = text.range(of: #"[.!?](?=\s|$)"#, options: .regularExpression) else { return text }
    return String(text[..<end.upperBound])
}

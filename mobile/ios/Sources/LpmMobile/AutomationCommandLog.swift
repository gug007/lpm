import Foundation

/// What an automation's command printed, as a terminal would leave it: spaces and
/// line breaks as they are, without colors, and a line written over itself as what
/// it said last (the desktop's jobCommandLog.ts). Nil when nothing is left of it.
func automationCommandLog(_ raw: String) -> String? {
    var text = raw.replacingOccurrences(of: "\r\n", with: "\n")
        .components(separatedBy: "\n").map { AnsiText.plain(lastWritten($0)) }.joined(separator: "\n")
    text.unicodeScalars.removeAll {
        $0.properties.generalCategory == .control && $0 != "\t" && $0 != "\n"
    }
    var lines = text.split(separator: "\n", omittingEmptySubsequences: false)[...]
    while let first = lines.first, first.allSatisfy(\.isWhitespace) { lines = lines.dropFirst() }
    while let last = lines.last, last.allSatisfy(\.isWhitespace) { lines = lines.dropLast() }
    return lines.isEmpty ? nil : lines.joined(separator: "\n")
}

private func lastWritten(_ line: String) -> String {
    guard line.contains("\r") else { return line }
    return line.split(separator: "\r").last.map(String.init) ?? ""
}

/// The last few lines of it, for a run that is still going.
func automationCommandTail(_ raw: String, maxLines: Int = 12) -> String? {
    automationCommandLog(raw)?.split(separator: "\n", omittingEmptySubsequences: false)
        .suffix(maxLines).joined(separator: "\n")
}

/// Whether the entry holds what a command printed, not an agent's message from before
/// the job ran a command, nor lpm's own words on why it didn't run.
func automationIsCommandOutput(_ entry: AutomationHistoryEntry, runKind: String) -> Bool {
    guard runKind == "cmd", !entry.output.isEmpty, entry.session.isEmpty, entry.costUsd == nil,
          entry.question.isEmpty, !entry.result.hasPrefix("skipped-"), !entry.result.hasPrefix("pending-")
    else { return false }
    return entry.result != "error" || entry.durationSecs != nil
        || entry.output.trimmingCharacters(in: .whitespacesAndNewlines).contains("\n")
}

/// `text` in pieces short enough to draw whole: a `Text` goes blank once it's a few
/// thousand lines tall, or a line of it a few thousand letters wide.
func automationCommandPieces(_ text: String, maxWidth: Int = 400) -> [String] {
    let lines = text.split(separator: "\n", omittingEmptySubsequences: false).flatMap { line -> [Substring] in
        var rows: [Substring] = []
        var rest = line
        while rest.count > maxWidth {
            rows.append(rest.prefix(maxWidth))
            rest = rest.dropFirst(maxWidth)
        }
        return rows + [rest]
    }
    return LogText.slices(lines.joined(separator: "\n"))
}

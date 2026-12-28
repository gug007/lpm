import Foundation

/// Undoing an agent's turn from the files lpm saved as it started and ended
/// (PROTOCOL.md, Undoing an agent's turn), and what the question that asks first
/// says: the desktop's undoTurn/undoTurn.ts.

/// A turn the tab's agent took that lpm can undo.
struct TurnCheckpoint: Equatable, Identifiable {
    let id: String
    /// When the turn started.
    let at: Date
    /// Files it changed; nil while it runs.
    let files: Int?
}

extension TurnCheckpoint {
    init?(_ o: [String: Any]) {
        guard let id = o["id"] as? String, !id.isEmpty else { return nil }
        self.id = id
        at = Date(timeIntervalSince1970: ((o["at"] as? NSNumber)?.doubleValue ?? 0) / 1000)
        files = (o["files"] as? NSNumber)?.intValue
    }
}

/// A file an undo puts back, with what the agent did to it.
struct UndoFile: Equatable {
    let path: String
    var added = 0
    var removed = 0
    /// It wasn't there before: undoing deletes it.
    var created = false
    /// The agent deleted it: undoing brings it back.
    var deleted = false
    /// The name it had before the agent renamed it: undoing gives it back.
    var from: String?
}

extension UndoFile {
    init?(_ o: [String: Any]) {
        guard let path = o["path"] as? String, !path.isEmpty else { return nil }
        self.path = path
        added = (o["added"] as? NSNumber)?.intValue ?? 0
        removed = (o["removed"] as? NSNumber)?.intValue ?? 0
        created = o["created"] as? Bool ?? false
        deleted = o["deleted"] as? Bool ?? false
        from = o["from"] as? String
    }

    /// Each file by its name, or by its path where two have the same one.
    static func names(_ files: [UndoFile]) -> [String] {
        let names = files.map { ($0.path as NSString).lastPathComponent }
        let taken = Dictionary(names.map { ($0, 1) }, uniquingKeysWith: +)
        return zip(files, names).map { taken[$1] == 1 ? $1 : $0.path }
    }
}

/// What undoing a turn would do.
struct UndoPlan: Equatable {
    /// How many files it changes.
    var files = 0
    /// The first of them; none from an older Mac.
    var list: [UndoFile] = []
    /// Its changes can be taken back alone; otherwise only every file going back to before the turn can.
    var applies = true
    /// Turns since that changed files too.
    var later = 0
    /// Commits were made since.
    var headMoved = false
    /// Another tab's agent has worked in the folder since.
    var others = false
    /// lpm keeps every one of the paths asked about.
    var covered = true
    /// Those it doesn't, which stay as they are.
    var uncovered: [String] = []
    /// It is of every turn the chat took from this one on, as asked: an older Mac answers
    /// for this turn alone.
    var since = false
}

extension UndoPlan {
    init(_ o: [String: Any]) {
        files = (o["files"] as? NSNumber)?.intValue ?? 0
        list = (o["list"] as? [[String: Any]] ?? []).compactMap(UndoFile.init)
        applies = o["applies"] as? Bool ?? false
        later = (o["later"] as? NSNumber)?.intValue ?? 0
        headMoved = o["headMoved"] as? Bool ?? false
        others = o["others"] as? Bool ?? false
        covered = o["covered"] as? Bool ?? false
        uncovered = o["uncovered"] as? [String] ?? []
        since = o["since"] as? Bool ?? false
    }
}

/// A finished turn lpm can undo: its checkpoint and its prompt's first line.
struct TurnUndo: Equatable {
    let checkpoint: String
    let prompt: String
    /// The files the agent says it edited, of which lpm may not have a copy.
    let paths: [String]

    /// The undo a turn starting at `item` offers, when lpm saved the files before it.
    init?(_ item: ConversationItem?, paths: @autoclosure () -> [String] = []) {
        guard let item, let text = item.prompt, let checkpoint = item.checkpoint else { return nil }
        self.checkpoint = checkpoint
        prompt = UndoTurnText.firstLine(text)
        self.paths = paths()
    }
}

/// A turn to undo, in the tab it ran in. `prompt` is nil where no chat shows it.
struct UndoTarget: Equatable {
    /// One file of the turn: as its edits name it, its name, and it from the project's folder.
    struct File: Equatable {
        let path: String
        let name: String
        let from: String
    }

    let project: String
    let terminal: String
    let checkpoint: String
    var prompt: String?
    /// The files the turn's edits name.
    var paths: [String] = []
    /// The one file to undo; nil for the whole turn.
    var file: File?
}

/// An undo waiting on the reader's yes.
struct UndoTurnAsk: Identifiable, Equatable {
    let id = UUID()
    let target: UndoTarget
    let plan: UndoPlan
}

enum UndoTurnText {
    private static let quoted = 60

    static let label = "Undo this turn"
    static let waitForAgent = "Wait for the agent to finish"
    static let pickTitle = "Undo a turn"
    static let pickText = "Pick a turn to take back what it changed."
    static let noTurns = "lpm has no turns of this agent to undo. It saves the files as each turn starts, in a Git repository."
    static let bringingBack = "Bringing the files back…"
    static let filesBack = "Files are back"

    static func firstLine(_ text: String) -> String {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        let line = (trimmed.split(separator: "\n", maxSplits: 1, omittingEmptySubsequences: false).first.map(String.init) ?? "")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        guard line.count > quoted else { return line }
        let cut = String(line.prefix(quoted - 1))
        return cut.replacingOccurrences(of: "\\s+$", with: "", options: .regularExpression) + "…"
    }

    /// A turn in the list to pick from: what it changed.
    static func turnLabel(_ turn: TurnCheckpoint) -> String {
        guard let files = turn.files else { return "Still working" }
        return files == 1 ? "1 file" : "\(files) files"
    }

    static func title(_ plan: UndoPlan, file: UndoTarget.File? = nil) -> String {
        if file != nil { return "Undo this file?" }
        return plan.applies ? "Undo this turn?" : "Rewind files to before this turn?"
    }

    static func confirm(_ plan: UndoPlan, file: UndoTarget.File? = nil) -> String {
        if file != nil { return "Undo file" }
        return plan.applies ? "Undo turn" : "Rewind files"
    }

    private static func before(_ prompt: String?) -> String {
        prompt.map { "before “\($0)”" } ?? "before this turn"
    }

    /// A renamed file's old name, with its folder when only that changed.
    private static func oldName(_ name: String, _ from: String) -> String {
        let old = (from as NSString).lastPathComponent
        return old == name ? from : old
    }

    /// The files the turn changed that lpm can't put back.
    private static func uncovered(_ names: [String]) -> String {
        if names.count == 1 { return "lpm has no copy of \(names[0]), so it stays as it is." }
        let more = names.count - 2
        let all = more > 0 ? "\(names[0]), \(names[1]) and \(more) more" : "\(names[0]) and \(names[1])"
        return "lpm has no copy of \(all), so they stay as they are."
    }

    /// What the question says, a sentence or two to a line.
    static func text(_ plan: UndoPlan, prompt: String?, file: UndoTarget.File? = nil) -> [String] {
        let kept = "lpm keeps a copy, so you can bring it back."
        if let file {
            if let from = plan.list.first?.from {
                return ["\(file.name) goes back to being \(oldName(file.name, from)), as it was \(before(prompt)). The turn's other files stay as they are. \(kept)"]
            }
            return [plan.list.first?.created == true
                ? "\(file.name) wasn't there \(before(prompt)), so it's deleted. \(kept)"
                : "\(file.name) goes back to how it was \(before(prompt)). The turn's other files stay as they are. \(kept)"]
        }
        let go = plan.files == 1 ? "1 file goes back to how it was" : "\(plan.files) files go back to how they were"
        var lines = [plan.applies
            ? "\(go) \(before(prompt)). \(kept)"
            : "Files this turn changed were changed again since, so it can't be undone alone. Every file goes back to how it was \(before(prompt)). \(kept)"]
        if !plan.applies, plan.later > 0 {
            lines.append(plan.later == 1
                ? "1 later turn changed files too. Its changes go as well."
                : "\(plan.later) later turns changed files too. Their changes go as well.")
        }
        if plan.others {
            lines.append("Another agent has worked in this folder since. \(plan.applies ? "Its changes stay." : "Its changes go too.")")
        }
        if !plan.uncovered.isEmpty { lines.append(uncovered(plan.uncovered)) }
        if plan.headMoved { lines.append("Commits made since stay on the branch.") }
        return lines
    }

    static func busy(_ plan: UndoPlan, file: UndoTarget.File? = nil) -> String {
        if let file { return "Undoing \(file.name)…" }
        return plan.applies ? "Undoing the turn…" : "Rewinding files…"
    }

    static func done(_ plan: UndoPlan, file: UndoTarget.File? = nil) -> String {
        if let file { return "\(file.name) undone" }
        return plan.applies ? "Turn undone" : "Files rewound"
    }

    static func failed(_ file: UndoTarget.File) -> String { "Couldn't undo \(file.name)" }

    /// For the composer, so an agent that remembers the turn knows its changes are gone.
    static func tellAgent(_ prompt: String, file: String? = nil) -> String {
        "I undid the changes\(file.map { " to \($0)" } ?? "") from the turn starting “\(prompt)”."
    }
}

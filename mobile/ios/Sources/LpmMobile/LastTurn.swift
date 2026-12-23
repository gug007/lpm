import Foundation

/// What the last turn an agent took changed (`gitTurnFiles`): the files as it left
/// them (`head`) against the files as it started (`base`), two copies the Mac saves
/// around every turn.
struct LastTurn: Equatable {
    let base: String
    let head: String
    let at: Date
    let agent: String
    /// Still going: `head` is the files now.
    let running: Bool
    let files: [GitFile]

    init?(_ o: [String: Any]) {
        guard let base = o["base"] as? String, let head = o["head"] as? String else { return nil }
        self.base = base
        self.head = head
        at = Date(timeIntervalSince1970: (o["at"] as? Double ?? 0) / 1000)
        agent = o["agent"] as? String ?? ""
        running = o["running"] as? Bool ?? false
        files = (o["files"] as? [[String: Any]] ?? []).map(GitFile.init)
    }

    /// "Claude Code’s turn, 5m ago"
    var heading: String {
        let whose = agent.isEmpty ? "The turn" : "\(agentName(agent))’s turn"
        return "\(whose), \(running ? "still going" : relativeAgo(Int(at.timeIntervalSince1970)))"
    }

    static func == (a: LastTurn, b: LastTurn) -> Bool {
        a.base == b.base && a.head == b.head && a.running == b.running && a.files.map(\.path) == b.files.map(\.path)
    }
}

struct TurnFilesReply {
    let project: String
    /// nil when there's no turn to show.
    let turn: LastTurn?
    let error: String?

    init(_ o: [String: Any]) {
        project = o["project"] as? String ?? ""
        let ok = o["ok"] as? Bool ?? false
        turn = ok ? (o["turn"] as? [String: Any]).flatMap(LastTurn.init) : nil
        error = ok ? nil : (o["error"] as? String ?? "Couldn't read the last turn.")
    }
}

struct TurnDiffsReply {
    let project: String
    let base: String
    let head: String
    let entries: [GitDiffEntry]

    init(_ o: [String: Any]) {
        project = o["project"] as? String ?? ""
        base = o["base"] as? String ?? ""
        head = o["head"] as? String ?? ""
        entries = (o["files"] as? [[String: Any]] ?? []).map(GitDiffEntry.init)
    }
}

extension Wire {
    static func gitTurnFiles(project: String) -> String { json(["t": "gitTurnFiles", "project": project]) }
    static func gitTurnDiffs(project: String, turn: LastTurn, paths: [String]) -> String {
        json(["t": "gitTurnDiffs", "project": project, "base": turn.base, "head": turn.head, "paths": paths])
    }
}

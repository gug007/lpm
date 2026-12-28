import Foundation

/// Comments on a project's changes waiting to go to an agent as one message,
/// reached as `model.reviewComments`. Kept by the key a scope's diffs are kept
/// under (the project, or its branch), so a line number always means the file that
/// scope shows. A sent comment stays until the terminal's screen took the message.
@Observable @MainActor
final class ReviewCommentsStore {
    @ObservationIgnored weak var model: AppModel?

    private var byKey: [String: [ReviewComment]] = [:]
    /// The tab each project's comments last went to, which the next ones start on.
    private(set) var lastSentTo: [String: String] = [:]
    /// What's on its way to a terminal, until its screen takes it.
    @ObservationIgnored private var sending: [String: (project: String, comments: [ReviewComment])] = [:]

    func comments(_ key: String, path: String) -> [ReviewComment] {
        byKey[key]?.filter { $0.path == path } ?? []
    }

    /// Every comment on the project's changes, in either scope.
    func all(_ project: String) -> [ReviewComment] {
        GitExtrasStore.reviewKeys(project).flatMap { byKey[$0] ?? [] }
    }

    /// Keeps `comment`, written on `diff`, or takes it away when its words are empty.
    /// The file may have changed while it was typed.
    func save(_ comment: ReviewComment, in key: String, on diff: String?) {
        var list = byKey[key] ?? []
        let at = list.firstIndex { $0.id == comment.id }
        let body = comment.body.trimmingCharacters(in: .whitespacesAndNewlines)
        if let at {
            if body.isEmpty { list.remove(at: at) } else { list[at].body = body }
        } else if !body.isEmpty {
            var new = comment
            new.body = body
            if let diff, let git = model?.git, let now = git.diffs[git.diffKey(key, comment.path)]?.diff {
                new.follow(from: diff, to: now)
            }
            list.append(new)
        }
        byKey[key] = list.isEmpty ? nil : list
    }

    func clear(_ project: String) {
        for key in GitExtrasStore.reviewKeys(project) { byKey[key] = nil }
    }

    /// The file's diff changed: its comments stay on the code they're about.
    func follow(_ key: String, path: String, from old: String, to new: String) {
        guard old != new, byKey[key]?.contains(where: { $0.path == path }) == true else { return }
        byKey[key] = byKey[key]?.map { comment in
            guard comment.path == path else { return comment }
            var moved = comment
            moved.follow(from: old, to: new)
            return moved
        }
    }

    /// The project's comments as one message for `terminal`, whose screen submits it.
    func take(_ project: String, for terminal: String) -> String? {
        let list = all(project)
        guard !list.isEmpty else { return nil }
        // Sent again to another tab before the first one's screen came up: only the last goes.
        for (other, sent) in sending where sent.project == project && other != terminal {
            model?.pendingAgentPrompt[other] = nil
            sending[other] = nil
        }
        sending[terminal] = (project, list)
        lastSentTo[project] = terminal
        return ReviewComment.prompt(list)
    }

    /// The agent in `terminal` was sent `text`: the comments go once it is their message.
    func went(_ text: String, in terminal: String) {
        guard let sent = sending[terminal],
              text.trimmingCharacters(in: .whitespacesAndNewlines) == ReviewComment.prompt(sent.comments)
                .trimmingCharacters(in: .whitespacesAndNewlines) else { return }
        delivered(terminal)
    }

    /// The terminal's agent has the message: what went in it goes, and a comment
    /// changed since stays.
    func delivered(_ terminal: String) {
        guard let sent = sending.removeValue(forKey: terminal) else { return }
        for key in GitExtrasStore.reviewKeys(sent.project) {
            let left = byKey[key]?.filter { !sent.comments.contains($0) } ?? []
            byKey[key] = left.isEmpty ? nil : left
        }
    }
}

private extension ReviewComment {
    mutating func follow(from old: String, to new: String) {
        line = line.flatMap { PrNotePlacing.line($0, side, from: old, to: new) }
    }
}

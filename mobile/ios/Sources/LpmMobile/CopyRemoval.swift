import Foundation

/// What removing a duplicate deletes, and the work that exists only in it, in the
/// words of the desktop's delete dialog (DeleteCopyBody, unsavedWork.ts).
enum CopyRemoval {
    /// A copy about to be removed, as `message(for:)` takes it.
    struct Going {
        let project: Project
        let snapshot: GitSnapshot?
        let checking: Bool
        let cleanup: String
    }

    static func title(_ total: Int) -> String {
        total > 1 ? "Remove \(total) duplicates?" : "Remove duplicate?"
    }

    /// For copies whose pull requests have merged, so commits a squash left off the
    /// base aren't lost and go unsaid. Those on another branch still are.
    static func message(forMerged copies: [Going]) -> String {
        if copies.count == 1, let copy = copies.first {
            return message(for: copy.project, snapshot: copy.snapshot, checking: copy.checking,
                           cleanup: copy.cleanup, merged: true)
        }
        var text = "This deletes \(copies.count) copies and their folders from disk. This can't be undone.\n\n"
        text += copies.map { copy in
            let branch = copy.project.worktree ? " and its branch \(branch(of: copy.project))" : ""
            let left = copy.snapshot.map { unsavedWorkLines($0, merged: true) } ?? []
            return "• \(copy.project.label)\(branch)" + (left.isEmpty ? "" : ": " + left.joined(separator: ", "))
        }.joined(separator: "\n")
        let scripts = copies.map(\.cleanup).filter { !$0.isEmpty }
        if !scripts.isEmpty {
            let each = scripts.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
            text += "\n\nTheir cleanup script runs first: \(each.joined(separator: ", "))"
        }
        if copies.contains(where: \.checking) { text += "\n\nChecking for unsaved work…" }
        return text
    }

    /// The confirmation's message. `snapshot` is the copy's git status, nil while
    /// it's still being read, and `cleanup` the script that runs before it goes.
    static func message(for project: Project, snapshot: GitSnapshot?, checking: Bool,
                        cleanup: String = "", merged: Bool = false) -> String {
        var text = project.worktree
            ? "This deletes “\(project.label)”: its worktree folder, everything inside it, and its branch \(branch(of: project)). This can't be undone."
            : "This deletes “\(project.label)” and its folder from disk. This can't be undone."
        if !cleanup.isEmpty { text += "\n\nIts cleanup script runs first: \(cleanup)" }
        if checking {
            text += "\n\nChecking for unsaved work…"
        } else if let snapshot {
            let lines = unsavedWorkLines(snapshot, merged: merged)
            if !lines.isEmpty {
                text += "\n\nWork that exists only here:\n" + lines.map { "• \($0)" }.joined(separator: "\n")
            }
        }
        return text
    }

    /// Uncommitted and untracked files, and the commits nothing else has. A Mac
    /// that doesn't count those sends the ones not pushed, or without an upstream
    /// the ones not on the default branch as `aheadOfDefault`.
    static func unsavedWorkLines(_ s: GitSnapshot, merged: Bool = false) -> [String] {
        guard s.isRepo else { return [] }
        let untracked = s.files.filter { $0.status == "untracked" }.count
        let changed = Set(s.files.filter { $0.status != "untracked" }.map(\.path)).count
        var lines: [String] = []
        if changed > 0 { lines.append("\(count(changed, "changed file", "changed files")) not committed") }
        if untracked > 0 { lines.append(count(untracked, "untracked file", "untracked files")) }
        if let only = s.onlyHere {
            let commits = merged ? only.offHead : only.commits
            if commits > 0 { lines.append("\(count(commits, "commit", "commits")) found nowhere else") }
            return lines
        }
        if merged { return lines }
        if s.hasUpstream {
            if s.ahead > 0 { lines.append("\(count(s.ahead, "commit", "commits")) not pushed") }
        } else if let ahead = s.aheadOfDefault, ahead > 0, !s.defaultBranch.isEmpty {
            lines.append("\(count(ahead, "commit", "commits")) not on \(s.defaultBranch)")
        }
        return lines
    }

    private static func branch(of project: Project) -> String {
        project.worktreeBranch ?? worktreeBranchName(project.name)
    }

    /// The branch lpm made for a worktree, deleted with it, unless the project
    /// names another. Mirrors projects_crud.rs worktree_branch_name.
    static func worktreeBranchName(_ name: String) -> String {
        var component = ""
        for ch in name {
            let normalized: Character = ch.isASCII && (ch.isLetter || ch.isNumber || ch == "-" || ch == "_") ? ch : "-"
            if normalized != "-" || !component.hasSuffix("-") { component.append(normalized) }
        }
        let trimmed = component.trimmingCharacters(in: CharacterSet(charactersIn: "-"))
        return "lpm/\(trimmed.isEmpty ? "worktree" : trimmed)"
    }

    private static func count(_ n: Int, _ one: String, _ many: String) -> String {
        "\(n) \(n == 1 ? one : many)"
    }
}

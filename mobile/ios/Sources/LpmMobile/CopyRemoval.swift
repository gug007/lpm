import Foundation

/// What removing a duplicate deletes, and the work that exists only in it, in the
/// words of the desktop's delete dialog (DeleteCopyBody, unsavedWork.ts).
enum CopyRemoval {
    /// Whether the Mac was asked for a copy's pull request, for the commits only it has.
    enum PullRequest {
        /// Not needed, or a Mac that can't say enough: `merged` tells.
        case unasked
        case asking
        /// The merged one that has every commit checked out in the copy; nil without one.
        case answered(MergedCopy?)
    }

    /// A copy about to be removed, as `message(for:)` takes it.
    struct Going {
        let project: Project
        let snapshot: GitSnapshot?
        let checking: Bool
        let cleanup: String
        var pullRequest = PullRequest.unasked
        /// The last look got no answer, so `snapshot` is from before it.
        var failed = false

        /// The look is over, and nobody could tell what's in the copy now.
        var isUnknown: Bool { !checking && (failed || snapshot?.unreadable ?? true) }
    }

    /// Something only the copy has, and the files it counts.
    struct Work: Equatable {
        let text: String
        var paths: [String] = []
    }

    static func title(_ total: Int) -> String {
        total > 1 ? "Remove \(total) duplicates?" : "Remove duplicate?"
    }

    /// For copies whose pull requests have merged, so commits a squash left off the
    /// base aren't lost and go unsaid. Those on another branch still are.
    static func message(forMerged copies: [Going]) -> String {
        if copies.count == 1, let copy = copies.first { return message(for: copy, merged: true) }
        var text = "This deletes \(copies.count) copies and their folders from disk. This can't be undone.\n\n"
        let (sorted, atRisk) = byRisk(copies)
        if atRisk > 0 {
            let have = copies.contains(where: \.isUnknown) ? "may have" : atRisk == 1 ? "has" : "have"
            text += "\(atRisk) of \(copies.count) \(have) unsaved work:\n"
        }
        text += sorted.map { copy in
            let branch = copy.project.worktree ? " and its branch \(branch(of: copy.project))" : ""
            var left = lost(with: copy, merged: true).map(\.text).joined(separator: ", ")
            if copy.isUnknown { left = "couldn't check" + (left.isEmpty ? "" : ", last seen with \(left)") }
            return "• \(copy.project.label)\(branch)" + (left.isEmpty ? "" : ": \(left)")
        }.joined(separator: "\n")
        let scripts = copies.map(\.cleanup).filter { !$0.isEmpty }
        if !scripts.isEmpty {
            let each = scripts.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
            text += "\n\nTheir cleanup script runs first: \(each.joined(separator: ", "))"
        }
        if copies.contains(where: isBeingChecked) { text += "\n\nChecking for unsaved work…" }
        return text
    }

    /// Copies with work to lose first, then those that couldn't be checked, and how many
    /// both are, once every one has been looked at by a Mac that counts all of it.
    static func byRisk(_ copies: [Going]) -> (copies: [Going], atRisk: Int) {
        let known = copies.allSatisfy { copy in
            guard !isBeingChecked(copy) else { return false }
            return copy.isUnknown || copy.snapshot?.isRepo == false || copy.snapshot?.onlyHere?.head != nil
        }
        guard known else { return (copies, 0) }
        let risky = copies.filter { !lost(with: $0, merged: true).isEmpty }
        let rest = copies.filter { lost(with: $0, merged: true).isEmpty }
        let unknown = rest.filter(\.isUnknown)
        return (risky + unknown + rest.filter { !$0.isUnknown }, risky.count + unknown.count)
    }

    /// The confirmation's message. `cleanup` is the script that runs before the copy goes.
    static func message(for copy: Going, merged: Bool = false) -> String {
        let project = copy.project
        var text = project.worktree
            ? "This deletes “\(project.label)”: its worktree folder, everything inside it, and its branch \(branch(of: project)). This can't be undone."
            : "This deletes “\(project.label)” and its folder from disk. This can't be undone."
        if !copy.cleanup.isEmpty { text += "\n\nIts cleanup script runs first: \(copy.cleanup)" }
        if copy.checking { return text + "\n\nChecking for unsaved work…" }
        let work = lost(with: copy, merged: merged)
        let lines = work.flatMap { ["• \($0.text)"] + shown($0.paths) }.joined(separator: "\n")
        if copy.isUnknown {
            return text + "\n\nCouldn't check for unsaved work." + (work.isEmpty ? "" : " Last seen here:\n\(lines)")
        }
        if !work.isEmpty { text += "\n\nWork that exists only here:\n\(lines)" }
        if let note = pullRequestNote(copy, nothingLost: work.isEmpty) { text += "\n\n\(note)" }
        return text
    }

    static func message(for project: Project, snapshot: GitSnapshot?, checking: Bool,
                        cleanup: String = "", merged: Bool = false) -> String {
        message(for: Going(project: project, snapshot: snapshot, checking: checking, cleanup: cleanup), merged: merged)
    }

    /// The calm line in place of a warning about commits a merged pull request has.
    private static func pullRequestNote(_ copy: Going, nothingLost: Bool) -> String? {
        guard let commits = copy.snapshot?.onlyHere?.headCommits, commits > 0 else { return nil }
        switch copy.pullRequest {
        case .unasked, .answered(nil): return nil
        case .asking: return "Checking whether its \(count(commits, "commit is", "commits are")) merged…"
        case .answered(let pr?):
            let all = commits == 1 ? "its commit" : "all \(commits) commits"
            return "\(pr.named) is merged with \(all)." + (nothingLost ? " Nothing is lost." : "")
        }
    }

    private static func isBeingChecked(_ copy: Going) -> Bool {
        if case .asking = copy.pullRequest { return true }
        return copy.checking
    }

    /// What's known to go with the copy: commits still being looked up are left out.
    private static func lost(with copy: Going, merged: Bool) -> [Work] {
        guard let snapshot = copy.snapshot else { return [] }
        switch copy.pullRequest {
        case .unasked: return unsavedWork(snapshot, merged: merged)
        case .asking: return unsavedWork(snapshot, merged: true)
        case .answered(let pr): return unsavedWork(snapshot, merged: pr != nil)
        }
    }

    /// Uncommitted and untracked files, stashes, and the commits nothing else has. A Mac
    /// that doesn't count those sends the ones not pushed, or without an upstream
    /// the ones not on the default branch as `aheadOfDefault`.
    static func unsavedWork(_ s: GitSnapshot, merged: Bool = false) -> [Work] {
        guard s.isRepo else { return [] }
        let untracked = s.files.filter { $0.status == "untracked" }.map(\.path)
        var seen = Set<String>()
        let changed = s.files.filter { $0.status != "untracked" }.map(\.path).filter { seen.insert($0).inserted }
        var work: [Work] = []
        if !changed.isEmpty {
            work.append(Work(text: "\(count(changed.count, "changed file", "changed files")) not committed", paths: changed))
        }
        if !untracked.isEmpty {
            work.append(Work(text: count(untracked.count, "untracked file", "untracked files"), paths: untracked))
        }
        if let only = s.onlyHere {
            if only.stashes > 0 { work.append(Work(text: count(only.stashes, "stash", "stashes"))) }
            let commits = merged ? only.offHead : only.commits
            if commits > 0 { work.append(Work(text: "\(count(commits, "commit", "commits")) found nowhere else")) }
            return work
        }
        if merged { return work }
        if s.hasUpstream {
            if s.ahead > 0 { work.append(Work(text: "\(count(s.ahead, "commit", "commits")) not pushed")) }
        } else if let ahead = s.aheadOfDefault, ahead > 0, !s.defaultBranch.isEmpty {
            work.append(Work(text: "\(count(ahead, "commit", "commits")) not on \(s.defaultBranch)"))
        }
        return work
    }

    /// The first files behind a count, so junk can be told from real work.
    private static func shown(_ paths: [String]) -> [String] {
        let more = paths.count - 5
        return paths.prefix(5).map { cutPath($0, to: 33) } + (more > 0 ? ["and \(more) more"] : [])
    }

    /// Cuts a path's folders and keeps the file's name, as the desktop's `middleTruncatePath`.
    static func cutPath(_ path: String, to max: Int) -> String {
        guard path.count > max else { return path }
        let name = path.split(separator: "/", omittingEmptySubsequences: false).last.map(String.init) ?? path
        let room = max - name.count - 2
        if room >= 1 { return "\(path.prefix(room))…/\(name)" }
        guard name.count > max else { return name }
        let keep = max - 1, head = keep * 45 / 100
        return "\(name.prefix(head))…\(name.suffix(keep - head))"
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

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

    /// A copy about to be removed, as the sheet shows it.
    struct Going {
        let project: Project
        let snapshot: GitSnapshot?
        let checking: Bool
        let cleanup: String
        /// What the project it was made from is called.
        var original = ""
        var pullRequest = PullRequest.unasked
        /// Its pull request has merged, by a Mac that can't say with which commits.
        var merged = false
        /// The worktree's branch, and the commits on it, stay.
        var keepsBranch = false
        /// The last look got no answer, so `snapshot` is from before it.
        var failed = false

        /// The look is over, and nobody could tell what's in the copy now.
        var isUnknown: Bool { !checking && (failed || snapshot?.unreadable ?? true) }
    }

    /// Something only the copy has, and the files it counts.
    struct Work: Equatable {
        let text: String
        var paths: [String] = []
        /// Review Changes has them.
        var reviewable = false
    }

    static func title(_ total: Int) -> String {
        total > 1 ? "Remove \(total) duplicates?" : "Remove duplicate?"
    }

    /// Copies with work to lose first, then those that couldn't be checked, and how many
    /// both are, once every one has been looked at by a Mac that counts all of it.
    static func byRisk(_ copies: [Going]) -> (copies: [Going], atRisk: Int) {
        let known = copies.allSatisfy { copy in
            guard !isBeingChecked(copy) else { return false }
            return copy.isUnknown || copy.snapshot?.isRepo == false || copy.snapshot?.onlyHere?.head != nil
        }
        guard known else { return (copies, 0) }
        let risky = copies.filter { !lost(with: $0).isEmpty }
        let rest = copies.filter { lost(with: $0).isEmpty }
        let unknown = rest.filter(\.isUnknown)
        return (risky + unknown + rest.filter { !$0.isUnknown }, risky.count + unknown.count)
    }

    /// "1 of 2 has unsaved work"; nil while nothing is known to be at risk.
    static func riskNote(_ copies: [Going]) -> String? {
        let atRisk = byRisk(copies).atRisk
        guard atRisk > 0 else { return nil }
        let have = copies.contains(where: \.isUnknown) ? "may have" : atRisk == 1 ? "has" : "have"
        return "\(atRisk) of \(copies.count) \(have) unsaved work"
    }

    /// What goes, for one copy.
    static func deletes(_ project: Project, keepsBranch: Bool = false) -> String {
        guard project.worktree else {
            return "This deletes “\(project.label)” and its folder from disk. This can't be undone."
        }
        if keepsBranch {
            return "This deletes “\(project.label)”: its worktree folder and everything inside it. This can't be undone."
        }
        return "This deletes “\(project.label)”: its worktree folder, everything inside it, and its branch \(branch(of: project)). This can't be undone."
    }

    /// What goes, for several.
    static func deletes(_ total: Int) -> String {
        "This deletes \(total) copies and their folders from disk. This can't be undone."
    }

    /// The scripts that run before the copies go.
    static func cleanupNote(_ scripts: [String]) -> String? {
        let each = scripts.filter { !$0.isEmpty }.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
        guard !each.isEmpty else { return nil }
        return "\(scripts.count == 1 ? "Its" : "Their") cleanup script runs first: \(each.joined(separator: ", "))"
    }

    /// What a copy has that would be lost, on its row among several.
    static func rowNote(_ copy: Going) -> String? {
        let left = lost(with: copy).map(\.text).joined(separator: ", ")
        if copy.isUnknown { return "Couldn't check" + (left.isEmpty ? "" : ", last seen with \(left)") }
        return left.isEmpty ? nil : left
    }

    /// The calm line in place of a warning about commits a merged pull request has.
    static func pullRequestNote(_ copy: Going) -> String? {
        guard !copy.keepsBranch, let commits = copy.snapshot?.onlyHere?.headCommits, commits > 0 else { return nil }
        switch copy.pullRequest {
        case .unasked, .answered(nil): return nil
        case .asking: return "Checking whether its \(count(commits, "commit is", "commits are")) merged…"
        case .answered(let pr?):
            let all = commits == 1 ? "its commit" : "all \(commits) commits"
            return "\(pr.named) is merged with \(all)." + (lost(with: copy).isEmpty ? " Nothing is lost." : "")
        }
    }

    /// Whether a worktree's branch stays unless it's chosen otherwise: it has commits
    /// found nowhere else, and no pull request has merged them.
    static func keepsBranchByItself(_ copy: Going) -> Bool {
        guard let only = copy.snapshot?.onlyHere, only.branchCommits > 0 else { return false }
        if case .answered(.some) = copy.pullRequest { return false }
        return true
    }

    /// Under Keep its branch: what stays, and where. `keeper` has the branch.
    static func branchNote(_ only: OnlyHere, keeper: String, keeps: Bool) -> String {
        let commits = only.branchCommits
        let what = commits > 0 ? "\(count(commits, "commit", "commits")) found nowhere else" : "The branch and its commits"
        return "\(what) \(keeps ? (commits == 1 ? "stays" : "stay") : "would stay") in \(only.branchIn ?? keeper)."
    }

    static func isBeingChecked(_ copy: Going) -> Bool {
        if case .asking = copy.pullRequest { return true }
        return copy.checking
    }

    /// What's known to go with the copy: commits still being looked up are left out.
    static func lost(with copy: Going) -> [Work] {
        guard let snapshot = copy.snapshot else { return [] }
        let merged = switch copy.pullRequest {
        case .unasked: copy.merged
        case .asking: true
        case .answered(let pr): pr != nil
        }
        return unsavedWork(snapshot, merged: merged, keepsBranch: copy.keepsBranch, original: copy.original)
    }

    /// Uncommitted and untracked files, stashes, and the commits nothing else has. A Mac
    /// that doesn't count those sends the ones not pushed, or without an upstream
    /// the ones not on the default branch as `aheadOfDefault`.
    static func unsavedWork(_ s: GitSnapshot, merged: Bool = false, keepsBranch: Bool = false,
                            original: String = "") -> [Work] {
        guard s.isRepo else { return [] }
        let untracked = s.files.filter { $0.status == "untracked" }.map(\.path)
        var seen = Set<String>()
        let changed = s.files.filter { $0.status != "untracked" }.map(\.path).filter { seen.insert($0).inserted }
        var work: [Work] = []
        if !changed.isEmpty {
            work.append(Work(text: "\(count(changed.count, "changed file", "changed files")) not committed", paths: changed, reviewable: true))
        }
        if !untracked.isEmpty {
            work.append(Work(text: count(untracked.count, "untracked file", "untracked files"), paths: untracked, reviewable: true))
        }
        if let only = s.onlyHere {
            if !only.ignored.isEmpty {
                let than = original.isEmpty ? "" : " from \(original)'s"
                let files = count(only.ignored.count, "ignored file differs", "ignored files differ")
                work.append(Work(text: files + than, paths: only.ignored))
            }
            if only.stashes > 0 { work.append(Work(text: count(only.stashes, "stash", "stashes"))) }
            let commits = keepsBranch ? only.offBranch : merged ? only.offHead : only.commits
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
    static func shown(_ paths: [String]) -> [String] {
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

    static func branch(of project: Project) -> String {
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

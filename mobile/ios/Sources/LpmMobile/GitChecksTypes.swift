import Foundation

/// One CI check, as the desktop footer's checks menu lists it.
struct CiCheck: Equatable, Identifiable {
    enum State: String {
        case fail, pending, pass, skipped

        var order: Int {
            switch self {
            case .fail: 0
            case .pending: 1
            case .pass: 2
            case .skipped: 3
            }
        }
    }

    let name: String
    let workflow: String
    let state: State
    let url: String
    /// The earlier push this result is from, when the branch's newest didn't run it.
    let commit: String?
    let time: CiCheckTime

    var id: String { "\(workflow)/\(name)" }

    /// How each recent commit did by itself (`gitCommitChecks`), by full hash.
    static func commitStates(_ commits: [[String: Any]]) -> [String: State] {
        var states: [String: State] = [:]
        for commit in commits {
            guard let sha = commit["sha"] as? String,
                  let state = State(rawValue: commit["state"] as? String ?? "") else { continue }
            states[sha] = state
        }
        return states
    }

    /// "Passed in 22s · on fcb454f": what the menu shows after the name.
    func detail(now: Date) -> String {
        [time.text(state, now: now), commit.map { "on \($0)" } ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")
    }

    /// A failed GitHub Actions or GitLab CI job, whose log the Mac can read.
    var hasLog: Bool { state == .fail && runId != nil }

    /// The GitHub Actions run, or the GitLab job, the Mac runs again.
    var runId: String? {
        guard let range = url.range(of: "/actions/runs/") ?? url.range(of: "/-/jobs/") else { return nil }
        let id = url[range.upperBound...].prefix { $0.isNumber }
        return id.isEmpty ? nil : String(id)
    }

    init?(_ o: [String: Any]) {
        guard let name = o["name"] as? String, !name.isEmpty else { return nil }
        self.name = name
        workflow = o["workflow"] as? String ?? ""
        state = State(rawValue: o["state"] as? String ?? "") ?? .pending
        url = o["url"] as? String ?? ""
        commit = (o["commit"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        time = CiCheckTime(o)
    }

    init(name: String, workflow: String, state: State, url: String, commit: String? = nil,
         time: CiCheckTime = CiCheckTime()) {
        self.name = name
        self.workflow = workflow
        self.state = state
        self.url = url
        self.commit = commit
        self.time = time
    }
}

/// How a project's branch stands on CI (`gitChecks`): its open pull request's
/// checks, else those of the commit it last pushed.
struct GitChecks: Equatable {
    struct PullRequest: Equatable, ForgeRef {
        let number: Int
        let url: String
        let title: String
        var isDraft = false
        /// How GitHub stands on merging it; nil from a Mac that can't merge.
        var merge: GitMergeOffer?

        var isGitLab: Bool { url.contains("/-/merge_requests/") }
    }

    struct Commit: Equatable {
        let sha: String
        let title: String
        let url: String
        var short: String { String(sha.prefix(7)) }
    }

    let branch: String
    let pr: PullRequest?
    let commit: Commit?
    var checks: [CiCheck]
    let fixPrompt: String?
    /// `fixPrompt` asking for a push, for an agent Keep fixing until green follows.
    var fixLoopPrompt: String?
    /// The project's Keep fixing until green loop, running or lately ended.
    var fixLoop: CiFixLoop?
    /// What an agent is told to resolve the pull request's conflicts.
    var resolvePrompt: String?
    /// The Mac's wait to merge the pull request once its checks pass, if armed.
    var mergeWatch: GitMergeWatch?

    init?(_ o: [String: Any]) {
        branch = o["branch"] as? String ?? ""
        fixPrompt = (o["fixPrompt"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        fixLoopPrompt = (o["fixLoopPrompt"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        fixLoop = (o["fixLoop"] as? [String: Any]).flatMap(CiFixLoop.init)
        resolvePrompt = (o["resolvePrompt"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        mergeWatch = GitMergeWatch(o["mergeWatch"] as? [String: Any]).flatMap { $0.waiting ? $0 : nil }
        if let p = o["pr"] as? [String: Any], let number = p["number"] as? Int {
            pr = PullRequest(number: number, url: p["url"] as? String ?? "", title: p["title"] as? String ?? "",
                             isDraft: p["isDraft"] as? Bool ?? false,
                             merge: (p["merge"] as? [String: Any]).map(GitMergeOffer.init))
            commit = nil
            checks = (p["checks"] as? [[String: Any]] ?? []).compactMap(CiCheck.init)
        } else if let c = o["commit"] as? [String: Any], let sha = c["sha"] as? String, !sha.isEmpty {
            pr = nil
            commit = Commit(sha: sha, title: c["title"] as? String ?? "", url: c["url"] as? String ?? "")
            checks = (c["checks"] as? [[String: Any]] ?? []).compactMap(CiCheck.init)
        } else {
            return nil
        }
    }

    init(branch: String, pr: PullRequest?, commit: Commit?, checks: [CiCheck], fixPrompt: String?) {
        self.branch = branch
        self.pr = pr
        self.commit = commit
        self.checks = checks
        self.fixPrompt = fixPrompt
    }

    private var counted: [CiCheck] { checks.filter { $0.state != .skipped } }
    var failed: Int { counted.filter { $0.state == .fail }.count }
    var pending: Int { counted.filter { $0.state == .pending }.count }
    private var passed: Int { counted.filter { $0.state == .pass }.count }
    /// "1 of 3 passed", beside the heading.
    var passedLabel: String {
        passed == counted.count ? "All passed" : "\(passed) of \(counted.count) passed"
    }
    /// The checks come from more than one workflow, so each names its own.
    var manyWorkflows: Bool { Set(checks.map(\.workflow).filter { !$0.isEmpty }).count > 1 }

    /// How they stand together: failing, running or passed; nil when there's
    /// nothing to show (no checks, or only skipped ones).
    var verdict: CiCheck.State? {
        if counted.isEmpty { return nil }
        if failed > 0 { return .fail }
        return pending > 0 ? .pending : .pass
    }

    var label: String {
        switch verdict {
        case .fail: "\(failed) failing"
        case .pending: "\(pending) running"
        default: "Checks passed"
        }
    }

    /// Failing first, then running, passed and skipped; by name within each.
    var sorted: [CiCheck] {
        checks.sorted {
            $0.state.order != $1.state.order
                ? $0.state.order < $1.state.order
                : $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending
        }
    }

    var failingRunIds: [String] {
        var ids: [String] = []
        for id in checks.filter({ $0.state == .fail }).compactMap(\.runId) where !ids.contains(id) {
            ids.append(id)
        }
        return ids
    }

    var heading: String {
        if let pr { return "Checks on \(pr.ref)" }
        return "Checks on \(branch) · \(commit?.short ?? "")"
    }

    var subheading: String? { pr?.title ?? commit?.title }

    var githubURL: URL? {
        let base = pr?.url ?? commit?.url ?? ""
        return base.isEmpty ? nil : URL(string: base + (pr?.isGitLab == true ? "/pipelines" : "/checks"))
    }

    /// The failed jobs of `runIds` running again, until the Mac says how they went.
    func rerunning(_ runIds: [String]) -> GitChecks {
        var next = self
        next.checks = checks.map { check in
            guard check.state == .fail, let id = check.runId, runIds.contains(id) else { return check }
            return CiCheck(name: check.name, workflow: check.workflow, state: .pending, url: check.url,
                           commit: check.commit, time: CiCheckTime(usual: check.time.usual))
        }
        return next
    }

    /// "2 commits not pushed yet. These checks are for e8ddefe, the last one you pushed."
    func unpushedNote(ahead: Int) -> String? {
        guard pr == nil, ahead > 0, let commit else { return nil }
        let count = ahead == 1 ? "1 commit" : "\(ahead) commits"
        return "\(count) not pushed yet. These checks are for \(commit.short), the last one you pushed."
    }
}

/// Keep fixing until green on a project (`ciFixLoop`): the agent a Fix with …
/// opened gets each new failure after it pushes, until the checks pass.
struct CiFixLoop: Equatable {
    let project: String
    let agent: String
    let branch: String
    /// 0 while nothing has failed yet: a loop armed as its pull request opened.
    let round: Int
    let maxRounds: Int
    /// "starting", "fixing", "watching", then "passed", "stopped" or "cancelled".
    let state: String
    let sha: String
    /// Where it stands, in one line, as the Mac words it.
    let detail: String
    let progress: Double

    var running: Bool { ["starting", "fixing", "watching"].contains(state) }
    var roundLabel: String { round == 0 ? "Nothing has failed" : "Round \(round) of \(maxRounds)" }

    init?(_ o: [String: Any]) {
        guard let project = o["project"] as? String, !project.isEmpty,
              let state = o["state"] as? String, !state.isEmpty else { return nil }
        self.project = project
        self.state = state
        agent = o["agent"] as? String ?? ""
        branch = o["branch"] as? String ?? ""
        round = o["round"] as? Int ?? 1
        maxRounds = o["maxRounds"] as? Int ?? 3
        sha = o["sha"] as? String ?? ""
        detail = o["detail"] as? String ?? ""
        progress = (o["progress"] as? NSNumber)?.doubleValue ?? 0
    }
}

/// A pull request as its forge names it: a GitLab merge request goes by !N.
protocol ForgeRef {
    var number: Int { get }
    var isGitLab: Bool { get }
}

extension ForgeRef {
    var ref: String { isGitLab ? "!\(number)" : "#\(number)" }
    var site: String { isGitLab ? "GitLab" : "GitHub" }
    var noun: String { isGitLab ? "merge request" : "pull request" }
}

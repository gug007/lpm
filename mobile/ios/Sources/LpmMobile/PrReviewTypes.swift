import Foundation

/// Which pull request of which project.
struct PrKey: Hashable, Identifiable {
    let project: String
    let number: Int

    var id: Self { self }
}

/// A pull request waiting on your review (`prReviewRequests`).
struct WaitingPr: Identifiable, Equatable {
    let number: Int
    let title: String
    let author: String
    let additions: Int
    let deletions: Int
    let changedFiles: Int
    let isDraft: Bool
    let checks: PrChecks
    let stack: PrStack?

    var id: Int { number }

    init?(_ o: [String: Any]) {
        guard let number = o["number"] as? Int, number > 0 else { return nil }
        self.number = number
        title = o["title"] as? String ?? ""
        author = o["author"] as? String ?? ""
        additions = o["additions"] as? Int ?? 0
        deletions = o["deletions"] as? Int ?? 0
        changedFiles = o["changedFiles"] as? Int ?? 0
        isDraft = o["isDraft"] as? Bool ?? false
        checks = PrChecks(rawValue: o["checks"] as? String ?? "") ?? .none
        stack = (o["stack"] as? [String: Any]).flatMap(PrStack.init)
    }
}

/// Where a pull request stands among the open ones built on one another. The Mac
/// leaves it out for one that stands alone, and an older Mac for all of them.
struct PrStack: Equatable {
    /// 1 for the one to merge first.
    let place: Int
    let of: Int
    /// The pull request it's built on; nil for the first.
    let on: Int?
    /// The branch it merges into.
    let base: String

    init?(_ o: [String: Any]) {
        guard let place = o["place"] as? Int, let of = o["of"] as? Int else { return nil }
        self.place = place
        self.of = of
        on = o["on"] as? Int
        base = o["base"] as? String ?? ""
    }

    var label: String { "\(place) of \(of) · " + (on.map { "on #\($0)" } ?? "merges into \(base)") }
}

/// How a pull request's checks stand, all of them together.
enum PrChecks: String {
    case pass, fail, pending, none

    var label: String {
        switch self {
        case .pass: "checks passed"
        case .fail: "checks failed"
        case .pending: "checks running"
        case .none: ""
        }
    }

    var ciState: CiCheck.State? {
        switch self {
        case .pass: .pass
        case .fail: .fail
        case .pending: .pending
        case .none: nil
        }
    }
}

/// Someone asked to review, or who has, by their latest verdict.
struct PrReviewer: Identifiable, Equatable {
    enum State: String { case approved, changes, commented, waiting }
    let login: String
    let state: State

    var id: String { login }

    var label: String {
        switch state {
        case .approved: "Approved"
        case .changes: "Asked for changes"
        case .commented: "Commented"
        case .waiting: "Waiting"
        }
    }

    init?(_ o: [String: Any]) {
        guard let login = o["login"] as? String, !login.isEmpty else { return nil }
        self.login = login
        state = State(rawValue: o["state"] as? String ?? "") ?? .waiting
    }
}

/// One pull request opened for review (`prReview`).
struct PrDetails: Equatable {
    let number: Int
    let title: String
    let url: String
    let body: String
    let author: String
    let additions: Int
    let deletions: Int
    let changedFiles: Int
    let isDraft: Bool
    let state: String
    /// The commit the review is left on.
    let headSha: String
    let base: String
    let head: String
    let checks: PrChecks
    /// You opened it: GitHub lets you only comment.
    let mine: Bool
    let reviewers: [PrReviewer]

    var isOpen: Bool { state.isEmpty || state == "OPEN" }

    init?(_ o: [String: Any]) {
        guard let number = o["number"] as? Int, number > 0 else { return nil }
        self.number = number
        title = o["title"] as? String ?? ""
        url = o["url"] as? String ?? ""
        body = o["body"] as? String ?? ""
        author = o["author"] as? String ?? ""
        additions = o["additions"] as? Int ?? 0
        deletions = o["deletions"] as? Int ?? 0
        changedFiles = o["changedFiles"] as? Int ?? 0
        isDraft = o["isDraft"] as? Bool ?? false
        state = o["state"] as? String ?? ""
        headSha = o["headSha"] as? String ?? ""
        base = o["base"] as? String ?? ""
        head = o["head"] as? String ?? ""
        checks = PrChecks(rawValue: o["checks"] as? String ?? "") ?? .none
        mine = o["mine"] as? Bool ?? false
        reviewers = (o["reviewers"] as? [[String: Any]] ?? []).compactMap(PrReviewer.init)
    }
}

/// One file a pull request changes, with its hunks (`prFiles`).
struct PrFile: Identifiable, Equatable {
    let path: String
    let previousPath: String?
    let status: String
    let additions: Int
    let deletions: Int
    let diff: String
    let binary: Bool
    let truncated: Bool
    let tooBig: Bool
    /// Names what the file holds; nil from a Mac that doesn't say.
    let contents: String?

    var id: String { path }
    var name: String { (path as NSString).lastPathComponent }
    var directory: String { (path as NSString).deletingLastPathComponent }

    init?(_ o: [String: Any]) {
        guard let path = o["path"] as? String, !path.isEmpty else { return nil }
        self.path = path
        previousPath = o["previousPath"] as? String
        status = o["status"] as? String ?? "modified"
        additions = o["additions"] as? Int ?? 0
        deletions = o["deletions"] as? Int ?? 0
        diff = o["diff"] as? String ?? ""
        binary = o["binary"] as? Bool ?? false
        truncated = o["truncated"] as? Bool ?? false
        tooBig = o["tooBig"] as? Bool ?? false
        contents = o["contents"] as? String
    }
}

/// A note left on one line of a pull request's diff, sent with the review.
struct PrLineNote: Identifiable, Equatable {
    enum Side: String { case left = "LEFT", right = "RIGHT" }
    let path: String
    let line: Int
    let side: Side
    var body: String

    var id: String { "\(path)\u{0}\(side.rawValue)\u{0}\(line)" }

    var wire: [String: Any] { ["path": path, "line": line, "side": side.rawValue, "body": body] }
}

/// What the review says of the pull request.
enum PrVerdict: String, CaseIterable, Identifiable {
    case comment, approve, changes

    var id: String { rawValue }

    var title: String {
        switch self {
        case .comment: "Comment"
        case .approve: "Approve"
        case .changes: "Request changes"
        }
    }

    var submitted: String {
        switch self {
        case .comment: "Review sent"
        case .approve: "Approved"
        case .changes: "Changes requested"
        }
    }
}

/// The review being written: its verdict and summary.
struct PrReviewDraft: Equatable {
    var verdict: PrVerdict = .approve
    var body = ""
}

/// Who reviews your pull request, and who else could (`prReviewers`).
struct PrReviewerChoices: Equatable {
    let requested: [String]
    let reviewed: [PrReviewer]
    let candidates: [String]

    init(_ o: [String: Any]) {
        requested = o["requested"] as? [String] ?? []
        reviewed = (o["reviewed"] as? [[String: Any]] ?? []).compactMap(PrReviewer.init)
        candidates = o["candidates"] as? [String] ?? []
    }

    /// Who's checked once these take `old`'s place: what was changed by hand stays,
    /// and everyone else is as GitHub has them now.
    func keeping(_ picked: Set<String>?, from old: PrReviewerChoices?) -> Set<String> {
        let now = Set(requested)
        guard let picked, let old else { return now }
        let was = Set(old.requested)
        return now.union(picked.subtracting(was)).subtracting(was.subtracting(picked))
    }
}

/// Any `pr…` reply: which pull request, whether it went through, and the rest.
struct PrReply {
    let verb: String
    let project: String
    let number: Int
    let error: String?
    let body: [String: Any]

    var key: PrKey { PrKey(project: project, number: number) }

    init(_ o: [String: Any]) {
        verb = o["t"] as? String ?? ""
        project = o["project"] as? String ?? ""
        number = o["number"] as? Int ?? 0
        let ok = o["ok"] as? Bool ?? false
        error = ok ? nil : (o["error"] as? String ?? "GitHub didn't answer. Try again.")
        body = o
    }
}

extension Wire {
    static func prReviewRequests(project: String) -> String {
        json(["t": "prReviewRequests", "project": project])
    }
    static func pr(_ verb: String, project: String, number: Int, _ extra: [String: Any] = [:]) -> String {
        json(["t": verb, "project": project, "number": number].merging(extra) { a, _ in a })
    }
}

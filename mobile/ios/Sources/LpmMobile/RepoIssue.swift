import Foundation

/// An open issue of a project's repository (`gitIssues`), as the composer's @ menu
/// and the Issues list offer it.
struct RepoIssue: Identifiable, Equatable, Hashable {
    let number: Int
    let title: String
    let labels: [String]
    let author: String
    let url: String
    /// What a worktree started from it calls its branch.
    let branch: String

    var id: Int { number }

    init?(_ o: [String: Any]) {
        guard let number = o["number"] as? Int else { return nil }
        self.number = number
        title = o["title"] as? String ?? ""
        labels = o["labels"] as? [String] ?? []
        author = o["author"] as? String ?? ""
        url = o["url"] as? String ?? ""
        branch = o["branch"] as? String ?? ""
    }

    /// "bug · opened by dana": its labels and who opened it.
    var byline: String {
        let opener = author.isEmpty ? "" : "opened by \(author)"
        return (labels + [opener]).filter { !$0.isEmpty }.joined(separator: " · ")
    }

    /// The Issues list's search: every word, in the number, the title, the labels or
    /// who opened it, as the desktop's picker searches.
    func found(by query: String) -> Bool {
        let text = "#\(number) \(title) \(labels.joined(separator: " ")) \(author)"
        return query.split(whereSeparator: \.isWhitespace).allSatisfy {
            text.localizedCaseInsensitiveContains($0)
        }
    }

    /// By number, with or without the #, or by part of the title, as the desktop's
    /// menu searches.
    func matches(_ fragment: String) -> Bool {
        "#\(number) \(title)".localizedCaseInsensitiveContains(fragment)
    }
}

extension Array where Element == RepoIssue {
    /// What the @ menu shows: the newest few for an empty fragment, else the matches.
    func matching(_ fragment: String) -> [RepoIssue] {
        fragment.isEmpty ? Array(prefix(5)) : Array(found(by: fragment, word: .issues) { $0.matches(fragment) }.prefix(20))
    }
}

struct RepoIssuesReply {
    let project: String
    let reqId: String
    let issues: [RepoIssue]?
    let error: String?

    init(_ o: [String: Any]) {
        project = o["project"] as? String ?? ""
        reqId = o["reqId"] as? String ?? ""
        let ok = o["ok"] as? Bool == true
        issues = ok ? (o["issues"] as? [[String: Any]] ?? []).compactMap(RepoIssue.init) : nil
        error = ok ? nil : (o["error"] as? String ?? "Couldn't read the issues.")
    }
}

/// One issue, its comments with it: as the @ menu puts it in the message, and as an
/// agent started on it is told.
struct RepoIssueText {
    let mention: String
    let prompt: String
}

/// One issue read (`gitIssue`).
struct RepoIssueReply {
    let reqId: String
    let issue: RepoIssueText?
    let error: String?

    init(_ o: [String: Any]) {
        reqId = o["reqId"] as? String ?? ""
        let ok = o["ok"] as? Bool ?? false
        let issue = ok ? o["issue"] as? [String: Any] : nil
        self.issue = issue.flatMap { i in
            (i["mention"] as? String).map { RepoIssueText(mention: $0, prompt: i["prompt"] as? String ?? "") }
        }
        error = ok ? nil : (o["error"] as? String ?? "Couldn't read the issue.")
    }
}

extension Wire {
    static func gitIssues(project: String, fresh: Bool = false, reqId: String? = nil) -> String {
        var o: [String: Any] = ["t": "gitIssues", "project": project]
        if fresh { o["fresh"] = true }
        if let reqId { o["reqId"] = reqId }
        return json(o)
    }
    static func gitIssue(project: String, number: Int, reqId: String) -> String {
        json(["t": "gitIssue", "project": project, "number": number, "reqId": reqId])
    }
}

import Foundation

/// Where an agent started on an issue works: a new worktree on the issue's own
/// branch, or the project's own checkout.
enum IssueStartPlace: String, CaseIterable, Identifiable {
    case worktree, here

    var id: String { rawValue }

    var label: String {
        switch self {
        case .worktree: return "New worktree"
        case .here: return "This checkout"
        }
    }
}

/// An agent asked for on an issue (`startFromIssue`): `launch.prompt` is its first
/// prompt, the issue's text as the user left it.
struct IssueStartRequest {
    let project: String
    let issue: RepoIssue
    let launch: AgentLaunch
    let place: IssueStartPlace
    /// The worktree's branch is linked to the issue, so its pull request closes it.
    let closesIssue: Bool
    /// The branch the worktree starts from; nil for the commit the project is on.
    var from: GitBranch?
}

/// The project the agent started in, or why it didn't start.
struct IssueStartReply {
    let reqId: String
    let project: String?
    let error: String?

    init(_ o: [String: Any]) {
        reqId = o["reqId"] as? String ?? ""
        let ok = o["ok"] as? Bool ?? false
        project = ok ? o["project"] as? String : nil
        error = ok ? nil : (o["error"] as? String ?? "Couldn't start the agent.")
    }
}

extension Wire {
    static func startFromIssue(_ r: IssueStartRequest, reqId: String) -> String {
        var o: [String: Any] = [
            "t": "startFromIssue", "project": r.project, "number": r.issue.number, "title": r.issue.title,
            "agent": r.launch.agent, "model": r.launch.model, "effort": r.launch.effort,
            "prompt": r.launch.prompt, "where": r.place.rawValue, "closeIssue": r.closesIssue, "reqId": reqId,
        ]
        if !r.issue.url.isEmpty { o["url"] = r.issue.url }
        if let from = r.from { o["from"] = from.id }
        return json(o)
    }
}

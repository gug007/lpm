import Foundation

/// The repository's open issues: for the composer's @ menu, and for the Issues list
/// that starts an agent on one.
extension GitExtrasStore {
    var canReadIssues: Bool { has(LpmClient.gitIssuesFeature) }
    var canStartFromIssue: Bool { canReadIssues && has(LpmClient.startFromIssueFeature) }
    var canBranchFromIssue: Bool { canReadIssues && has(LpmClient.gitBranchIssueFeature) }
    var canPickStart: Bool { has(LpmClient.worktreeFromFeature) }

    /// Asks again at most once a minute; the Mac keeps its own answer for two.
    func loadIssues(_ project: String) {
        guard canReadIssues else { return }
        if let at = issuesAsked[project], Date().timeIntervalSince(at) < 55 { return }
        issuesAsked[project] = Date()
        client?.requestIssues(project: project)
    }

    /// The Issues list, asked for now: it opened, or was pulled down. Done once the
    /// Mac answers; a failure is kept to show where the list would be.
    func refreshIssues(_ project: String) async {
        guard canReadIssues else { return }
        issuesAsked[project] = Date()
        do {
            _ = try await issueLists.request {
                client?.requestIssues(project: project, fresh: true, reqId: $0)
            }
        } catch {
            issueErrors[project] = error.localizedDescription
        }
    }

    /// A failure just leaves the menu without issues.
    func applyIssues(_ reply: RepoIssuesReply) {
        if !reply.reqId.isEmpty {
            issueLists.deliver(reqId: reply.reqId, reply.issues, error: reply.error)
        }
        guard let list = reply.issues else { return }
        issues[reply.project] = list
        issueErrors[reply.project] = nil
    }

    /// The issue as it goes in the message, its comments with it.
    func readIssue(_ project: String, number: Int) async throws -> String {
        try await issueText(project, number: number).mention
    }

    func issueText(_ project: String, number: Int) async throws -> RepoIssueText {
        try await issueReads.request {
            client?.requestIssue(project: project, number: number, reqId: $0)
        }
    }

    func applyIssue(_ reply: RepoIssueReply) {
        issueReads.deliver(reqId: reply.reqId, reply.issue, error: reply.error)
    }

    static let startUnanswered = "Your Mac didn't say whether the agent started. Check your projects for it before you start it again."

    /// Starts the agent and answers with the project it works in. A worktree with
    /// its dependencies to install can take minutes, so the wait is long.
    func startFromIssue(_ request: IssueStartRequest) async throws -> String {
        do {
            return try await issueStarts.request { client?.startFromIssue(request, reqId: $0) }
        } catch let error as MacRequestError where error.unanswered {
            throw MacRequestError.mac(Self.startUnanswered)
        }
    }

    func applyIssueStart(_ reply: IssueStartReply) {
        issueStarts.deliver(reqId: reply.reqId, reply.project, error: reply.error)
    }
}

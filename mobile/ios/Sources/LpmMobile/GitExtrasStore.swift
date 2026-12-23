import Foundation

/// The review's extras, reached as `model.gitExtras`: the look for secrets before
/// a commit, the last turn's changes, the branch's own, the review on its pull request and the
/// comments still open on it, why a check failed, and saving an edit from the
/// file preview. Each asks the Mac only
/// when its `features` says it answers.
@Observable @MainActor
final class GitExtrasStore {
    @ObservationIgnored weak var model: AppModel?
    var client: LpmClient? { model?.client }

    // The commit sheet's look for secrets: what's in the way of the commit asked
    // for, the lines the user waved through, and the commit waiting on the answer.
    var scanning: Set<String> = []
    var findings: [String: [SecretFinding]] = [:]
    @ObservationIgnored var ignoredFindings: [String: Set<String>] = [:]
    @ObservationIgnored var pendingCommits: [String: PendingCommit] = [:]

    // The branch's changes since its base, per project; a project loaded with
    // nothing to compare with is in `branchLoaded` without a scope.
    var branchScopes: [String: BranchScope] = [:]
    var branchLoaded: Set<String> = []
    var branchLoading: Set<String> = []
    var branchErrors: [String: String] = [:]

    // What the last turn an agent took changed, per project; one loaded with no turn
    // to show is in `turnLoaded` without one. `turnAgain` holds those to read again
    // once the answer on its way is in.
    var turns: [String: LastTurn] = [:]
    var turnLoaded: Set<String> = []
    var turnLoading: Set<String> = []
    var turnErrors: [String: String] = [:]
    @ObservationIgnored var turnAgain: Set<String> = []

    var discussions: [String: PrDiscussion] = [:]
    @ObservationIgnored var discussionAsked: [String: Date] = [:]

    // The review comments still open on each project's pull request, the ones
    // waiting on the Mac, and why the last answer didn't go through.
    var reviewThreads: [String: ReviewThreads] = [:]
    var threadsBusy: [String: ReviewThreadWork] = [:]
    var threadErrors: [String: String] = [:]
    /// Replies that didn't go through, by thread, to send again.
    @ObservationIgnored var threadDrafts: [String: String] = [:]

    // The repository's open issues, for the composer's @ menu and the Issues list.
    var issues: [String: [RepoIssue]] = [:]
    /// Why the Issues list couldn't be read when it was last asked for, per project.
    var issueErrors: [String: String] = [:]
    @ObservationIgnored var issuesAsked: [String: Date] = [:]

    // Failed checks' logs, by `logKey`.
    var checkLogs: [String: CheckLog] = [:]
    var checkLogLoading: Set<String> = []
    var checkLogErrors: [String: String] = [:]

    @ObservationIgnored let issueLists = MacRequests<[RepoIssue]>(timeout: .seconds(45))
    @ObservationIgnored let issueReads = MacRequests<RepoIssueText>(timeout: .seconds(45))
    @ObservationIgnored let issueStarts = MacRequests<String>(timeout: .seconds(600))
    @ObservationIgnored let saves = MacRequests<FileWriteReply>(timeout: .seconds(30))
    @ObservationIgnored let partReads = MacRequests<FilePartsReply>(timeout: .seconds(30))
    /// The last look at a project's picked files, which the next one waits for.
    @ObservationIgnored var following: [String: Task<Void, Never>] = [:]
    @ObservationIgnored let timeout = GenerationTimeout<String>()

    func has(_ feature: String) -> Bool { client?.hostFeatures.contains(feature) == true }

    func handleConnectionReset() {
        timeout.cancelAll()
        scanning = []
        pendingCommits = [:]
        branchLoading = []
        turnLoading = []
        turnAgain = []
        checkLogLoading = []
        threadsBusy = [:]
        issueLists.failAll()
        issueReads.failAll()
        issueStarts.failAll()
        saves.failAll()
        partReads.failAll()
    }
}

extension AppModel {
    func wireGitExtras(_ c: LpmClient) {
        c.onGitScanSecrets = { [weak self] in self?.gitExtras.applyScan($0) }
        c.onGitFileParts = { [weak self] in
            self?.gitExtras.partReads.deliver(reqId: $0.reqId, $0.error == nil ? $0 : nil, error: $0.error)
        }
        c.onGitBranchFiles = { [weak self] in self?.gitExtras.applyBranchFiles($0) }
        c.onGitTurnFiles = { [weak self] in self?.gitExtras.applyTurnFiles($0) }
        c.onGitTurnDiffs = { [weak self] in self?.gitExtras.applyTurnDiffs($0) }
        c.onGitPrDiscussion = { [weak self] in self?.gitExtras.applyDiscussion($0) }
        c.onGitReviewThreads = { [weak self] in self?.gitExtras.applyThreads($0) }
        c.onGitReviewThread = { [weak self] in self?.gitExtras.applyThreadChange($0) }
        c.onGitIssues = { [weak self] in self?.gitExtras.applyIssues($0) }
        c.onGitIssue = { [weak self] in self?.gitExtras.applyIssue($0) }
        c.onStartFromIssue = { [weak self] in self?.gitExtras.applyIssueStart($0) }
        c.onGitCheckLog = { [weak self] in self?.gitExtras.applyCheckLog($0) }
        c.onWriteFile = { [weak self] in self?.gitExtras.saves.deliver(reqId: $0.reqId, $0, error: nil) }
    }
}

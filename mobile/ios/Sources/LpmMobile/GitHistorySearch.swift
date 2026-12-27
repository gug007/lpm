import Foundation

/// The History screen's search: the branch's commits the Mac finds for what's typed.
struct GitHistorySearch: Equatable {
    /// As it was asked for, so an answer to an earlier one is told apart.
    let query: String
    /// What an earlier search found stays up until this one's answer.
    var commits: [HistoryCommit]?
    var hasMore = false
    var error: String?
    var searching = true

    /// "12 commits", "200+ commits"; nil while there's nothing to count.
    var count: String? {
        guard let commits, !commits.isEmpty else { return nil }
        return commits.count == 1 && !hasMore ? "1 commit" : "\(commits.count)\(hasMore ? "+" : "") commits"
    }
}

extension GitHistoryStore {
    var canSearch: Bool { model?.client?.hostFeatures.contains(LpmClient.gitHistorySearchFeature) == true }

    func search(_ project: String, _ text: String) {
        let query = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !query.isEmpty else {
            searches[project] = nil
            return
        }
        let before = searches[project]
        searches[project] = GitHistorySearch(query: query, commits: before?.commits, hasMore: before?.hasMore ?? false)
        model?.client?.searchGitHistory(project: project, query: query)
        searchTimeout.arm(project, seconds: 30) { [weak self] in
            self?.applySearch(project, query: query, page: nil, error: Self.lateAnswer)
        }
    }

    func applySearch(_ project: String, query: String, page: HistoryPage?, error: String?) {
        guard searches[project]?.query == query else { return }
        searchTimeout.cancel(project)
        searches[project] = GitHistorySearch(query: query, commits: page?.commits, hasMore: page?.hasMore ?? false,
                                             error: page == nil ? error : nil, searching: false)
    }
}

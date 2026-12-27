import SwiftUI

/// What History's search found, in place of the branch's commits while something is typed.
struct CommitSearchResults: View {
    @Environment(AppModel.self) private var model
    let project: String
    let search: GitHistorySearch
    let checks: [String: CiCheck.State]

    var body: some View {
        if let commits = search.commits, !commits.isEmpty {
            Section {
                ForEach(commits) { commit in
                    NavigationLink {
                        CommitDetailScreen(project: project, commit: commit)
                    } label: {
                        HistoryCommitRow(commit: commit, ci: checks[commit.hash])
                    }
                }
            } header: {
                if let count = search.count { Text(count).monospacedDigit() }
            }
        } else if let error = search.error {
            InlineDiffError(message: error) { model.gitHistory.search(project, search.query) }
                .listRowInsets(EdgeInsets())
        } else if search.searching {
            HStack(spacing: 10) {
                ProgressView().controlSize(.small)
                Text("Searching…")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
        } else {
            Text("No commits match “\(search.query)”.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
    }
}

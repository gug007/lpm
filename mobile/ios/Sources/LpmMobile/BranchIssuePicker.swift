import SwiftUI

/// The repository's open issues, to pick the one a new branch is for.
struct BranchIssuePicker: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let project: String
    let onPick: (RepoIssue) -> Void

    @State private var query = ""

    private var issues: [RepoIssue]? { model.gitExtras.issues[project] }
    private var shown: [RepoIssue] {
        let trimmed = query.trimmingCharacters(in: .whitespaces)
        return (issues ?? []).filter { trimmed.isEmpty || $0.found(by: trimmed) }
    }

    var body: some View {
        List(shown) { issue in
            Button {
                onPick(issue)
                dismiss()
            } label: {
                RepoIssueRow(issue: issue, opens: false)
            }
            .buttonStyle(.plain)
        }
        .overlay { RepoIssuesPlaceholder(issues: issues, error: model.gitExtras.issueErrors[project], query: query, shown: shown.count) }
        .navigationTitle("From Issue")
        .navigationBarTitleDisplayMode(.inline)
        .searchable(text: $query, prompt: "Search issues")
        .refreshable { await model.gitExtras.refreshIssues(project) }
        .task { await model.gitExtras.refreshIssues(project) }
    }
}

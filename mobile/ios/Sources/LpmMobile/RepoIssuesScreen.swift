import SwiftUI

/// The repository's open issues, newest first, read fresh as the list opens and
/// when it's pulled down. Picking one starts an agent on it.
struct RepoIssuesScreen: View {
    @Environment(AppModel.self) private var model
    let project: Project

    @State private var query = ""
    @State private var picked: RepoIssue?

    private var issues: [RepoIssue]? { model.gitExtras.issues[project.name] }
    private var shown: [RepoIssue] {
        let trimmed = query.trimmingCharacters(in: .whitespaces)
        return (issues ?? []).filter { trimmed.isEmpty || $0.found(by: trimmed) }
    }

    var body: some View {
        List {
            if let issues, !issues.isEmpty {
                ForEach(shown) { issue in
                    Button { picked = issue } label: { RepoIssueRow(issue: issue) }
                        .buttonStyle(.plain)
                }
            }
        }
        .overlay {
            RepoIssuesPlaceholder(issues: issues, error: model.gitExtras.issueErrors[project.name],
                                  query: query, shown: shown.count)
        }
        .navigationTitle("Issues")
        .navigationBarTitleDisplayMode(.inline)
        .searchable(text: $query, prompt: "Search issues")
        .refreshable { await model.gitExtras.refreshIssues(project.name) }
        .task { await model.gitExtras.refreshIssues(project.name) }
        .sheet(item: $picked) { IssueStartSheet(project: project, issue: $0).environment(model) }
    }
}

/// "#431 Payout retries give up too early", and under it its labels and who opened it.
struct RepoIssueRow: View {
    let issue: RepoIssue
    /// Picking it goes on to another screen.
    var opens = true

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            Text("#\(issue.number)")
                .font(.subheadline.monospacedDigit())
                .foregroundStyle(.secondary)
            VStack(alignment: .leading, spacing: 3) {
                Text(issue.title)
                    .foregroundStyle(.primary)
                    .lineLimit(3)
                if !issue.byline.isEmpty {
                    Text(issue.byline)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .lineLimit(2)
                }
            }
            Spacer(minLength: 8)
            if opens {
                Image(systemName: "chevron.right")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(.tertiary)
            }
        }
        .padding(.vertical, 2)
        .contentShape(Rectangle())
    }
}

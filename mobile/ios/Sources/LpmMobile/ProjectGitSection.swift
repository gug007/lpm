import SwiftUI

/// The project's Git under its tabs: the branch and how far it is from its
/// upstream, the uncommitted changes, CI, and the repository's open issues, each
/// opening what the ⋯ menu's items open or the Issues list. Nothing shows for a
/// folder that isn't a repository.
struct ProjectGitSection: View {
    @Environment(AppModel.self) private var model
    let project: String
    let screens: ProjectGitScreens

    private var snapshot: GitSnapshot? { model.git.snapshots[project] }
    private var checks: GitChecks? { model.gitChecks.available ? model.gitChecks.checks(project) : nil }
    /// The open issues, where the Mac can start an agent on one and could read them.
    private var issues: [RepoIssue]? {
        model.gitExtras.canStartFromIssue ? model.gitExtras.issues[project] : nil
    }
    private var copy: Project? { model.projects.first { $0.name == project && $0.isDuplicate && !$0.isRemote } }
    private var canReview: Bool { model.prReview.canReview(project) }
    /// Pull requests asking for your review; nil while there are none.
    private var waiting: [WaitingPr]? {
        guard canReview, let prs = model.prReview.waiting[project], !prs.isEmpty else { return nil }
        return prs
    }
    private var review: PrDiscussion? {
        guard let pr = checks?.pr, let discussion = model.gitExtras.discussions[project],
              discussion.number == pr.number, !discussion.comments.isEmpty else { return nil }
        return discussion
    }

    var body: some View {
        if let snapshot, snapshot.isRepo {
            Section {
                GitSectionRow(symbol: "arrow.trianglehead.branch",
                              title: snapshot.detached ? "Detached HEAD" : snapshot.branch,
                              monospaced: !snapshot.detached, action: { screens.branch = true }) {
                    UpstreamCounts(ahead: snapshot.ahead, behind: snapshot.behind)
                }
                GitSectionRow(symbol: "checklist", title: "Changes", action: { screens.changes = true }) {
                    ChangeCounts(snapshot: snapshot)
                }
                if model.gitChecks.readyForPr(project) {
                    GitSectionRow(symbol: "arrow.triangle.pull", title: "Create Pull Request",
                                  action: { screens.createPr = true }) {
                        let commits = snapshot.ownCommits ?? 0
                        Text(commits == 1 ? "1 commit" : "\(commits) commits").foregroundStyle(.secondary)
                    }
                }
                if let merge = model.copyWork.merges[project], let copy {
                    GitSectionRow(symbol: "arrow.turn.up.left", title: "Merge into \(model.projectLabel(copy.parentName))",
                                  action: { screens.mergeInto = true }) {
                        Text(model.copyWork.merging.contains(project) ? "Merging…" : merge.note)
                            .foregroundStyle(.secondary)
                    }
                    .disabled(merge.commits == 0 || model.copyWork.merging.contains(project))
                }
                if let review {
                    GitSectionRow(symbol: "text.bubble", title: "Review on #\(review.number)",
                                  action: { screens.review = true }) {
                        let count = review.comments.count
                        Text(count == 1 ? "1 comment" : "\(count) comments")
                            .foregroundStyle(review.changesRequested ? Color.orange : Color.secondary)
                    }
                }
                if let waiting {
                    GitSectionRow(symbol: "person.crop.circle.badge.clock", title: "Waiting for your review",
                                  action: { screens.waiting = true }) {
                        Text(waiting.count == 1 ? "1 pull request" : "\(waiting.count) pull requests")
                            .foregroundStyle(.secondary)
                    }
                }
                if let checks, let verdict = checks.verdict {
                    GitSectionRow(ciState: verdict,
                                  title: checks.pr.map { "CI on #\($0.number)" } ?? "CI",
                                  action: { screens.checks = true }) {
                        Text(checks.label)
                            .foregroundStyle(verdict == .fail ? Color.red : Color.secondary)
                    }
                }
                if let issues {
                    GitSectionRow(symbol: "smallcircle.filled.circle", title: "Issues",
                                  action: { screens.issues = true }) {
                        Text(openIssuesCount(issues.count)).foregroundStyle(.secondary)
                    }
                }
            } header: {
                SectionTitle(text: "Git")
            }
            .task(id: checks) {
                if checks?.pr != nil { model.gitExtras.loadDiscussion(project) }
            }
            .task(id: snapshot.mergeKey) {
                if copy != nil { model.copyWork.look(project) }
            }
            .task(id: canReview) {
                if canReview { model.prReview.loadWaiting(project) }
            }
            .task(id: model.gitExtras.canStartFromIssue) {
                if model.gitExtras.canStartFromIssue { model.gitExtras.loadIssues(project) }
            }
        }
    }
}

/// A row of the section. At the largest text sizes, or when they don't fit beside each
/// other, the value goes under the title, each on lines of its own, so neither is cut to
/// an ellipsis. A long branch name is cut in its middle instead.
private struct GitSectionRow<Trailing: View>: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    var symbol = ""
    var ciState: CiCheck.State?
    let title: String
    var monospaced = false
    let action: () -> Void
    @ViewBuilder let trailing: Trailing

    private var stacked: Bool { typeSize.isAccessibilitySize }

    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Group {
                    if let ciState {
                        CiStateIcon(state: ciState)
                    } else {
                        Image(systemName: symbol).foregroundStyle(.secondary)
                    }
                }
                .font(.system(size: 15))
                .frame(width: 24)
                if stacked {
                    column
                } else if monospaced {
                    line
                } else {
                    ViewThatFits(in: .horizontal) {
                        line
                        column
                    }
                }
                Image(systemName: "chevron.right")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(.tertiary)
            }
            .frame(minHeight: 36)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .compactRow()
    }

    private var line: some View {
        HStack(spacing: 12) {
            titleText
                .lineLimit(1)
                .truncationMode(.middle)
            Spacer(minLength: 8)
            trailing
                .font(.subheadline)
                .monospacedDigit()
                .lineLimit(1)
                .layoutPriority(1)
        }
    }

    private var column: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                titleText.lineLimit(3)
                trailing
                    .font(.subheadline)
                    .monospacedDigit()
                    .lineLimit(2)
            }
            Spacer(minLength: 8)
        }
    }

    private var titleText: some View {
        Text(title)
            .font(monospaced ? .body.monospaced() : .body)
            .foregroundStyle(.primary)
    }
}

/// "12 open", or "None"; the Mac lists 100 at most.
func openIssuesCount(_ count: Int) -> String {
    switch count {
    case 0: return "None"
    case 100...: return "100+ open"
    default: return "\(count) open"
    }
}

/// "↑2 ↓1": commits to push and to pull; nothing while the branch is even.
private struct UpstreamCounts: View {
    let ahead: Int
    let behind: Int

    var body: some View {
        HStack(spacing: 6) {
            if ahead > 0 { Text("↑\(ahead)") }
            if behind > 0 { Text("↓\(behind)") }
        }
        .foregroundStyle(.secondary)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
    }

    private var label: String {
        [ahead > 0 ? "\(ahead) to push" : "", behind > 0 ? "\(behind) to pull" : ""]
            .filter { !$0.isEmpty }.joined(separator: ", ")
    }
}

/// "+52 −5 · 4 files", or "None" for a clean tree.
private struct ChangeCounts: View {
    let snapshot: GitSnapshot

    var body: some View {
        Group {
            if snapshot.files.isEmpty {
                Text("None")
            } else {
                ChangesLine.summary(snapshot, spacing: 4)
            }
        }
        .foregroundStyle(.secondary)
    }
}

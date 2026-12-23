import SwiftUI

/// Changes' Branch scope: every file the branch's own commits changed since it
/// left its base, each with its whole diff and a Viewed mark of its own, read
/// only, ending in its pull request: the open one, or Create Pull Request.
struct GitBranchReviewList: View {
    @Environment(AppModel.self) private var model
    @Environment(\.openURL) private var openURL
    let project: Project
    let onCreatePr: () -> Void
    let onAsk: (AskContext) -> Void
    let onComment: (ReviewCommentDraft) -> Void
    /// The bar that sends the comments, over the pull request's.
    let commentsBar: ReviewCommentsBar

    private var name: String { project.name }
    private var scope: BranchScope? { model.gitExtras.branchScopes[name] }
    private var loaded: Bool { model.gitExtras.branchLoaded.contains(name) }
    private var openPr: GitChecks.PullRequest? { model.gitChecks.checks(name)?.pr }

    var body: some View {
        ReadOnlyReviewList(project: project, key: GitExtrasStore.branchKey(name), title: scope?.heading ?? "",
                           files: scope?.files ?? [], review: .branch, onAsk: onAsk, onComment: onComment,
                           reload: { model.gitExtras.loadBranch(name) }) {
            stateOverlay
        } footer: {
            commentsBar
            if scope?.files.isEmpty == false, model.git.snapshots[name]?.ghCli == true { prBar }
        }
        .onChange(of: model.git.commitTick[name]) { _, _ in model.gitExtras.loadBranch(name) }
        .onChange(of: model.git.snapshots[name]?.branch) { _, _ in model.gitExtras.loadBranch(name) }
    }

    private var prBar: some View {
        Button {
            if let pr = openPr, let url = URL(string: pr.url) { openURL(url) } else { onCreatePr() }
        } label: {
            Label(openPr.map { "Open Pull Request #\($0.number)" } ?? "Create Pull Request",
                  systemImage: "arrow.triangle.pull")
                .fontWeight(.semibold)
                .frame(maxWidth: .infinity)
        }
        .buttonStyle(.borderedProminent)
        .controlSize(.large)
        .bottomBar()
    }

    @ViewBuilder
    private var stateOverlay: some View {
        if let scope, scope.files.isEmpty {
            ContentUnavailableView {
                Label(scope.range == .since ? "No commits since \(scope.base)" : "Everything is pushed",
                      systemImage: "checkmark.circle")
            } description: {
                Text(scope.range == .since ? "This branch has no changes of its own yet."
                                           : "No commits are waiting to be pushed.")
            }
        } else if loaded && scope == nil {
            ContentUnavailableView {
                Label("Nothing to compare", systemImage: "arrow.triangle.branch")
            } description: {
                Text("This branch has no upstream and no base branch to compare it with.")
            }
        } else if !loaded {
            if let error = model.gitExtras.branchErrors[name], !model.gitExtras.branchLoading.contains(name) {
                ReviewLoadError(title: "Can't read the branch", message: error) { model.gitExtras.loadBranch(name) }
            } else {
                GitReviewSkeleton()
            }
        }
    }
}

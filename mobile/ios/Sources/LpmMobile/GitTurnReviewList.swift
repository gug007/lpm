import SwiftUI

/// Changes' Last Turn scope: every file the last turn an agent took changed, as it
/// started against as it left them, so what was there before it isn't in the way.
/// Follows a turn that's still going.
struct GitTurnReviewList: View {
    @Environment(AppModel.self) private var model
    let project: Project
    let onAsk: (AskContext) -> Void
    let onComment: (ReviewCommentDraft) -> Void
    let commentsBar: ReviewCommentsBar

    private var name: String { project.name }
    private var turn: LastTurn? { model.gitExtras.turns[name] }

    var body: some View {
        ReadOnlyReviewList(project: project, key: GitExtrasStore.turnKey(name), title: turn?.heading ?? "",
                           files: turn?.files ?? [],
                           review: .turn(base: turn?.base ?? "", head: turn?.head ?? ""),
                           onAsk: onAsk, onComment: onComment, reload: { model.gitExtras.loadTurn(name) }) {
            stateOverlay
        } footer: {
            commentsBar
        }
        .onChange(of: model.git.changeTick[name]) { _, _ in model.gitExtras.loadTurn(name) }
        .onChange(of: project.statusEntries.map(\.value)) { _, _ in model.gitExtras.loadTurn(name) }
    }

    @ViewBuilder
    private var stateOverlay: some View {
        if model.gitExtras.turnLoaded.contains(name) {
            ContentUnavailableView {
                Label("No turn to review yet", systemImage: "sparkles")
            } description: {
                Text("Once an agent you run in lpm changes files here, they show up on their own.")
            }
        } else if let error = model.gitExtras.turnErrors[name], !model.gitExtras.turnLoading.contains(name) {
            ReviewLoadError(title: "Can't read the last turn", message: error) { model.gitExtras.loadTurn(name) }
        } else {
            GitReviewSkeleton()
        }
    }
}

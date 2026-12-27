import SwiftUI

/// The buttons under a failed Git operation's alert: OK, for a commit that is in without
/// its push, the way on that only pushes, and for a pull's conflicts, the way to them and
/// back out of the pull.
struct GitOpErrorButtons: View {
    let git: GitReviewStore
    let project: String
    /// Shows the conflicts; nil where they already are.
    var onResolve: (() -> Void)?
    /// The alert was answered, whichever way.
    var onAnswer: () -> Void = {}

    var body: some View {
        if let repush = git.opError[project]?.repush {
            Button(repush.label) {
                git.pushAgain(project, repush)
                onAnswer()
            }
        }
        if git.canResolveConflicts, let conflicts = git.opError[project]?.conflicts {
            if let onResolve {
                Button("Resolve Conflicts…") {
                    onResolve()
                    onAnswer()
                }
            }
            if conflicts == .stopped {
                Button("Undo the Pull") {
                    git.runConflictOp(project, .abort(.pull))
                    onAnswer()
                }
            }
        }
        Button("OK", role: .cancel) {
            git.opError[project] = nil
            onAnswer()
        }
    }
}

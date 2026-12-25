import SwiftUI

/// The buttons under a failed Git operation's alert: OK, and for a commit that is in
/// without its push, the way on that only pushes.
struct GitOpErrorButtons: View {
    let git: GitReviewStore
    let project: String
    /// The alert was answered, whichever way.
    var onAnswer: () -> Void = {}

    var body: some View {
        if let repush = git.opError[project]?.repush {
            Button(repush.label) {
                git.pushAgain(project, repush)
                onAnswer()
            }
        }
        Button("OK", role: .cancel) {
            git.opError[project] = nil
            onAnswer()
        }
    }
}

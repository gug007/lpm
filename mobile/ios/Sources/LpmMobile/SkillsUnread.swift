import SwiftUI

/// What stands in for a project's skills until they're read: a spinner, or why they
/// couldn't be and another go at it. The desktop's SkillsReadFailed.
struct SkillsUnread: View {
    @Environment(AppModel.self) private var model

    let project: String

    var body: some View {
        if let failure = model.lpmCommands.loadError[project] {
            ContentUnavailableView {
                Label("Couldn't read the skills", systemImage: "exclamationmark.triangle")
            } description: {
                Text(failure)
            } actions: {
                Button("Try again") { model.lpmCommands.load(project) }
                    .buttonStyle(.borderedProminent)
            }
        } else {
            ProgressView()
        }
    }

    /// Why the skills couldn't be read, as one plain sentence: never the Mac's raw error.
    nonisolated static func reason(_ error: Error) -> String {
        guard case MacRequestError.mac(let raw) = error else { return error.localizedDescription }
        let refused = raw.range(of: "permission denied|access is denied|operation not permitted",
                                options: [.regularExpression, .caseInsensitive]) != nil
        return refused ? "lpm isn't allowed to open the folder they're in."
            : "Something went wrong while opening their files."
    }
}

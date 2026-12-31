import SwiftUI

/// A to-do to review: how its run ended, what its agent said last and how much it changed,
/// with the way to the changes. The desktop's TodoResultCard.
struct TodoResultSection: View {
    @Environment(AppModel.self) private var model
    let todo: TodoItem
    /// Opens Review Changes of a project, by its name.
    let onReview: (String) -> Void

    private var result: TodoResult? { model.todos.results[todo.id] }

    /// The copy it ran in, by the name the list shows it by.
    private var elsewhere: String? {
        guard let project = result?.project, !project.isEmpty, project != todo.project else { return nil }
        return model.todoProjectTitle(project)
    }

    var body: some View {
        Section {
            VStack(alignment: .leading, spacing: 8) {
                TodoRunLine(todo: todo)
                if let elsewhere {
                    Text("Ran in \(elsewhere)")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
                if let answer = result?.answer {
                    TodoAnswer(text: answer)
                } else if result == nil && model.todos.tellsResults {
                    Text("Reading its answer…")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .padding(.vertical, 2)
            if let changes = result?.changes { row(changes) }
        }
    }

    @ViewBuilder private func row(_ changes: TodoResult.Changes) -> some View {
        if changes.files == 0 {
            Text(changes.ofRun ? "This run changed no files." : "No uncommitted changes.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
        } else if changes.uncommitted, let project = result?.project,
                  model.projects.contains(where: { $0.name == project }) {
            Button {
                Haptics.tap()
                onReview(project)
            } label: {
                HStack(spacing: 8) {
                    counts(changes)
                    Image(systemName: "chevron.right")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(.tertiary)
                        .accessibilityHidden(true)
                }
            }
            .tint(.primary)
        } else {
            counts(changes)
        }
    }

    private func counts(_ changes: TodoResult.Changes) -> some View {
        LabeledContent(changes.ofRun ? "Changes" : "Uncommitted changes") {
            ChangesLine.summary(added: changes.added, removed: changes.removed, files: changes.files)
                .font(.subheadline)
                .monospacedDigit()
        }
    }
}

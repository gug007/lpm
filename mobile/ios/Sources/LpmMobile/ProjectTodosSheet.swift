import SwiftUI

/// A project's to-dos over whatever is on screen.
struct ProjectTodosSheet: View {
    @Environment(\.dismiss) private var dismiss
    let project: String

    var body: some View {
        NavigationStack {
            TodosScreen(scope: project.isEmpty ? .inbox : .project(project))
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Done") { dismiss() }
                    }
                }
        }
    }
}

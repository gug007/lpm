import SwiftUI

/// Go to File from a preview whose file is gone, starting from the file's name. The
/// one picked opens in the preview's place.
struct FindFileScreen: View {
    @Environment(AppModel.self) private var model
    let project: Project
    let onOpen: (String) -> Void
    @State private var query: String

    init(project: Project, name: String, onOpen: @escaping (String) -> Void) {
        self.project = project
        self.onOpen = onOpen
        _query = State(initialValue: name)
    }

    var body: some View {
        let search = query.trimmingCharacters(in: .whitespacesAndNewlines)
        ZStack {
            Color(.systemGroupedBackground).ignoresSafeArea()
            if !search.isEmpty { GoToFileResults(project: project, query: search, onOpen: onOpen) }
        }
        .navigationTitle("Go to File")
        .navigationBarTitleDisplayMode(.inline)
        .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Go to File")
        .onAppear { model.loadMentions(project.name) }
    }
}

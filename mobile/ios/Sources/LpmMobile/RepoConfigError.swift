import SwiftUI

/// Why a repo's .lpm.yml doesn't load. The Mac then counts it as empty, so what it
/// holds is missing from the project.
struct RepoConfigError: Equatable {
    /// The problem in words, naming its line.
    let error: String
    /// The file still gives its actions; only its services and profiles are lost.
    let actions: Bool

    init?(_ o: [String: Any]?) {
        guard let error = o?["error"] as? String, !error.isEmpty else { return nil }
        self.error = error
        actions = o?["actions"] as? Bool ?? false
    }

    var title: String {
        "This repo's .lpm.yml doesn't load, so its \(actions ? "services and profiles" : "services and actions") are missing."
    }
}

/// Says why a repo's services and actions are gone, with the way to its file.
/// Nothing while the file loads.
struct RepoConfigErrorSection: View {
    @Environment(AppModel.self) private var model
    let project: Project

    @State private var editing = false

    var body: some View {
        if let problem = project.repoConfigError {
            Section {
                Label {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(problem.title).font(.subheadline)
                        Text(problem.error)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .textSelection(.enabled)
                    }
                } icon: {
                    Image(systemName: "exclamationmark.circle").foregroundStyle(.red)
                }
                Button("Open the File") { editing = true }
                    .sheet(isPresented: $editing) {
                        YamlConfigEditorSheet(project: project, shared: true).environment(model)
                    }
            }
        }
    }
}

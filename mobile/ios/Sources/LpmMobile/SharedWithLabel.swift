import SwiftUI

/// Over a copy's notes or memory: whose they are, its original's. A view of its own so
/// the screen under it doesn't redraw with every change to the projects.
struct SharedWithLabel: View {
    @Environment(AppModel.self) private var model
    let project: String
    /// The project they belong to, where the Mac says it; else the one `project` copies.
    var owner: String?

    private var original: String {
        owner ?? model.projects.first { $0.name == project }?.parentName ?? ""
    }

    var body: some View {
        if !original.isEmpty, original != project {
            Label("Shared with \(model.projectLabel(original))", systemImage: "arrow.triangle.branch")
                .font(.caption)
                .foregroundStyle(.secondary)
                .listRowSeparator(.hidden)
        }
    }
}

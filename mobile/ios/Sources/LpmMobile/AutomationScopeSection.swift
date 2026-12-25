import SwiftUI

/// The projects an automation runs in, one tap each; none is standalone. A long
/// list can be searched, as on the desktop.
struct AutomationScopeSection: View {
    @Binding var targets: [String]
    let projects: [Project]

    @State private var query = ""

    /// How many fit without a search, as on the desktop.
    private static let withoutSearch = 8

    var body: some View {
        let searchable = projects.count > Self.withoutSearch
        let shown = searchable ? AutomationRunRules.matching(projects, query) : projects
        Section {
            if searchable {
                HStack(spacing: 8) {
                    Image(systemName: "magnifyingglass")
                        .foregroundStyle(.secondary)
                        .accessibilityHidden(true)
                    TextField("Find a project", text: $query)
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                }
            }
            ForEach(shown) { project in
                Button { toggle(project.name) } label: {
                    HStack {
                        Text(project.label).foregroundStyle(.primary)
                        Spacer()
                        if targets.contains(project.name) {
                            Image(systemName: "checkmark").foregroundStyle(.tint)
                        }
                    }
                }
            }
            if shown.isEmpty, !projects.isEmpty {
                Text("Nothing matches “\(query.trimmingCharacters(in: .whitespacesAndNewlines))”.")
                    .foregroundStyle(.secondary)
            }
        } header: {
            Text("Runs in")
        } footer: {
            Text(targets.isEmpty
                 ? "No project selected — runs on its own in your home folder."
                 : "Runs in the selected project\(targets.count == 1 ? "" : "s").")
        }
    }

    private func toggle(_ name: String) {
        if targets.contains(name) { targets.removeAll { $0 == name } } else { targets.append(name) }
    }
}

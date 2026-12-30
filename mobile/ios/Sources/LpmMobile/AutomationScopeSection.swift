import SwiftUI

/// The projects an automation runs in, one tap each, or every one of them; none is
/// standalone. A long list can be searched, as on the desktop.
struct AutomationScopeSection: View {
    @Binding var targets: [String]
    @Binding var everyProject: Bool
    /// Why it can't run in every project; nil when it can.
    let everyProjectProblem: String?
    let projects: [Project]

    @State private var query = ""

    /// How many fit without a search, as on the desktop.
    private static let withoutSearch = 8

    var body: some View {
        let searchable = projects.count > Self.withoutSearch
        let shown = searchable ? AutomationRunRules.matching(projects, query) : projects
        Section {
            Toggle(isOn: $everyProject) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Every project")
                    Text(everyProjectProblem ?? "Also the ones you add later")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .disabled(everyProjectProblem != nil)
            .onChange(of: everyProject) { _, on in if on { targets = [] } }
            if !everyProject { list(shown, searchable: searchable) }
        } header: {
            Text("Runs in")
        } footer: {
            Text(everyProject ? "Runs in every project."
                 : targets.isEmpty
                 ? "No project selected — runs on its own in your home folder."
                 : "Runs in the selected project\(targets.count == 1 ? "" : "s").")
        }
    }

    @ViewBuilder private func list(_ shown: [Project], searchable: Bool) -> some View {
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
    }

    private func toggle(_ name: String) {
        if targets.contains(name) { targets.removeAll { $0 == name } } else { targets.append(name) }
    }
}

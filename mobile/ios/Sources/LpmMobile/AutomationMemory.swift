import SwiftUI

/// What an automation's runs remember: the session they read and save, in each
/// project they run in.
struct AutomationMemory: Equatable {
    let session: String
    /// When a run last saved it, by project, unix seconds.
    let saved: [String: Int]

    init?(_ value: Any?) {
        guard let o = value as? [String: Any], let session = o["session"] as? String, !session.isEmpty else { return nil }
        self.session = session
        saved = Dictionary((o["saved"] as? [[String: Any]] ?? []).compactMap { row in
            (row["at"] as? Int).map { (row["project"] as? String ?? "", $0) }
        }) { max($0, $1) }
    }

    func savedText(in project: String, now: Date = Date()) -> String {
        saved[project].map { "Saved \(relativeAgo($0, now: now))" } ?? "Nothing saved yet"
    }
}

/// Under an automation's task: its runs build on what earlier ones wrote down. It
/// opens the session once one has saved it. An automation in no project has no
/// memory page here to open.
struct AutomationMemoryRow: View {
    @Environment(AppModel.self) private var model
    let memory: AutomationMemory
    let project: String
    let title: String

    var body: some View {
        if !project.isEmpty, memory.saved[project] != nil {
            NavigationLink {
                MemorySessionView(project: project, name: memory.session, title: title)
                    .environment(model)
            } label: { line }
        } else {
            line
        }
    }

    private var line: some View {
        HStack(spacing: 10) {
            Image(systemName: "brain")
                .font(.subheadline)
                .foregroundStyle(.cyan)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text("Remembers earlier runs")
                Text(memory.savedText(in: project))
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
        }
        .accessibilityElement(children: .combine)
    }
}

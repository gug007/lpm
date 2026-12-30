import SwiftUI

/// What Update would change in a skill: the lines of its SKILL.md, and the names of
/// its other files that differ. Reading it changes nothing. The desktop's
/// SkillChangesPanel.
struct SkillChangesScreen: View {
    @Environment(AppModel.self) private var model
    let project: String
    let name: String

    @State private var changes: LpmSkillChanges?
    @State private var parsed: ParsedDiff?
    @State private var failed: String?

    private var problem: String? { failed ?? changes?.problem }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                header
                if let problem {
                    Text(problem).foregroundStyle(.secondary)
                }
                if let parsed, !parsed.blocks.isEmpty {
                    ConversationDiffView(parsed: parsed)
                } else if problem == nil {
                    Text(changes == nil ? "Reading the new version…" : "Its instructions stay the same.")
                        .foregroundStyle(.secondary)
                }
                if let changes, let url = changes.url {
                    Link(destination: url) {
                        Label(changes.siteTitle, systemImage: "arrow.up.right.square")
                    }
                }
            }
            .font(.subheadline)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(16)
        }
        .navigationTitle("What changed")
        .navigationBarTitleDisplayMode(.inline)
        .task { await read() }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 8) {
                Text("SKILL.md").font(.system(.subheadline, design: .monospaced))
                if let parsed, !parsed.blocks.isEmpty {
                    DiffStat(added: parsed.addedCount, removed: parsed.removedCount)
                }
            }
            if let more = changes?.othersLine {
                Text(more).font(.footnote).foregroundStyle(.secondary)
            }
        }
    }

    private func read() async {
        guard changes == nil else { return }
        failed = nil
        do {
            let found = try await model.lpmCommands.changes(project, name: name)
            if let diff = found.diff, !diff.isEmpty { parsed = await ParsedDiff.load(diff, ext: "md") }
            changes = found
        } catch {
            failed = error.localizedDescription
        }
    }
}

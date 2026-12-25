import SwiftUI

/// The composer's memory picker: ask the agent to remember this conversation, or
/// hand it a saved session to continue from. Mirrors the desktop composer's brain
/// panel — what it writes into the field is the terminal CLI's own invocation, so
/// the agent runs the lpm-memory skill exactly as it would on the Mac.
struct ComposerMemorySheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss

    let project: String
    /// The AI CLI the target terminal runs, as the Mac detected it. Only Claude
    /// Code takes a slash command; every other agent gets the skill-mention form.
    let cli: String
    let onPick: (String) -> Void

    @State private var query = ""
    @State private var deleting: MemorySession?

    private var memory: MemoryStore { model.memory }
    private var sessions: [MemorySession] { memory.sessions(project) }
    private var searchable: Bool { sessions.count >= MemorySearch.from }

    private var visible: [MemorySearchRow] {
        MemorySearch.rows(sessions, query: query, hits: memory.search.hits(project, query))
    }

    var body: some View {
        NavigationStack {
            List {
                Section { rememberRow }
                if !sessions.isEmpty {
                    Section(searchable ? "" : "Continue a session") {
                        ForEach(visible) { sessionRow($0) }
                    }
                }
            }
            .listStyle(.insetGrouped)
            .navigationTitle("Memory")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
            }
            .memorySearchable(project, query: $query, sessions: sessions.count, prompt: "Search sessions")
            .overlay { emptyState }
            .task { memory.load(project) }
            .confirmationDialog(
                "Delete session?",
                isPresented: Binding(get: { deleting != nil },
                                     set: { if !$0 { deleting = nil } }),
                titleVisibility: .visible,
                presenting: deleting
            ) { session in
                Button("Delete", role: .destructive) {
                    Haptics.warning()
                    memory.delete(project, name: session.name)
                }
                Button("Cancel", role: .cancel) {}
            } message: { session in
                Text(MemorySharing.message("\(session.title) will be gone for good — agents won't be able to pick this work up again.",
                                       deletingFrom: project, in: model.projects))
            }
        }
    }

    private var rememberRow: some View {
        Button {
            Haptics.tap()
            onPick(invocation(for: ""))
            dismiss()
        } label: {
            HStack(alignment: .top, spacing: 12) {
                Image(systemName: "brain")
                    .font(.system(size: 18))
                    .foregroundStyle(SwiftUI.Color.accentColor)
                    .frame(width: 24)
                VStack(alignment: .leading, spacing: 3) {
                    Text("Remember this conversation")
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(.primary)
                    Text("The agent writes down the goal, decisions, and next steps — and keeps it updated as you work. Any agent can continue from it later.")
                        .font(.system(size: 12))
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.leading)
                }
            }
            .padding(.vertical, 2)
        }
    }

    /// The eye sits beside the row's button, not in its label: a control inside a
    /// button's label never gets the touch. Borderless, so the button takes only its
    /// own taps rather than the whole row's, and the eye keeps the tint it had inside it.
    private func sessionRow(_ row: MemorySearchRow) -> some View {
        let session = row.session
        return HStack(spacing: 10) {
            Button {
                Haptics.tap()
                onPick(invocation(for: session.name))
                dismiss()
            } label: {
                VStack(alignment: .leading, spacing: 2) {
                    Text(session.title)
                        .font(.system(size: 15))
                        .foregroundStyle(.primary)
                        .lineLimit(1)
                    Text(relativeMemoryTime(session.updatedAt))
                        .font(.system(size: 11))
                        .foregroundStyle(.secondary)
                    if !row.found.isEmpty { MemoryFoundLine(line: row.found, query: query) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.borderless)
            NavigationLink {
                MemorySessionView(project: project, name: session.name, title: session.title, continues: false)
                    .environment(model)
            } label: {
                Image(systemName: "eye")
                    .font(.system(size: 13))
                    .foregroundStyle(.tint.opacity(0.5))
            }
            .buttonStyle(.plain)
            .fixedSize()
            .accessibilityLabel("Preview")
        }
        .swipeActions(edge: .trailing) {
            Button(role: .destructive) { deleting = session } label: {
                Label("Delete", systemImage: "trash")
            }
        }
    }

    @ViewBuilder private var emptyState: some View {
        if sessions.isEmpty, !memory.listLoading.contains(project) {
            ContentUnavailableView(
                "Nothing saved yet",
                systemImage: "brain",
                description: Text("Sessions you save show up here.")
            )
            .allowsHitTesting(false)
        } else if !visible.isEmpty || sessions.isEmpty {
            EmptyView()
        } else {
            MemorySearchEmpty(project: project, query: query)
        }
    }

    /// `/lpm-memory <id>` runs the skill in Claude Code; every other agent gets
    /// the skill-mention form `$lpm-memory <id>` (Codex's syntax, and inert but
    /// self-describing text elsewhere). The bare command means "remember this
    /// conversation" and is complete on its own, so it keeps no trailing space.
    private func invocation(for session: String) -> String {
        let cmd = cli == "claude" ? "/lpm-memory" : "$lpm-memory"
        return session.isEmpty ? cmd : "\(cmd) \(session) "
    }
}

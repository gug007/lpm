import SwiftUI

/// The server an edit screen is for: a new one in a group, or one by its row key.
enum McpEditing: Identifiable, Equatable {
    case new(McpGroup)
    case server(String)

    var id: String {
        switch self {
        case .new(let group): return "new:\(group.rawValue)"
        case .server(let key): return key
        }
    }
}

/// One MCP server's edit screen: its name, how it's started or reached, its
/// environment or headers, where it's kept and which agents get it. Save writes it
/// into each agent's own file. The desktop's McpServerForm, with what
/// McpServersView does around it.
struct McpServerFormScreen: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let project: String
    let projectLabel: String
    let editing: McpEditing

    @State private var draft: McpDraft?
    @State private var saving = false
    @State private var pasting = false
    @State private var filled: Bool
    @State private var confirm: McpConfirm?
    @State private var asking = false
    /// The save being asked about closes the form once it worked.
    @State private var leaving = false

    init(project: String, projectLabel: String, editing: McpEditing) {
        self.project = project
        self.projectLabel = projectLabel
        self.editing = editing
        var isNew = false
        if case .new = editing { isNew = true }
        _filled = State(initialValue: !isNew)
    }

    private var store: McpServersStore { model.mcpServers }
    private var list: McpServerList? { store.lists[project] }
    private var unsaved: UnsavedEdit? {
        guard let draft, draft.isDirty else { return nil }
        return UnsavedEdit(name: draft.original?.name, noun: "server", blocked: draft.issue(in: list)?.text)
    }

    var body: some View {
        NavigationStack {
            Group {
                if let binding = Binding($draft) {
                    McpServerFormFields(draft: binding, pasting: $pasting, filled: $filled, list: list,
                                        projectLabel: projectLabel, onAllow: allow)
                        .mcpToast(store)
                        .safeAreaInset(edge: .bottom, spacing: 0) { footer(binding.wrappedValue) }
                } else {
                    ProgressView()
                }
            }
            .navigationTitle(draft.map { $0.original?.name ?? "New MCP server" } ?? "")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { close() }
                        .disabled(saving)
                }
                if filled {
                    ToolbarItem(placement: .primaryAction) {
                        Button { withAnimation { pasting.toggle() } } label: {
                            Label("Paste JSON", systemImage: "doc.on.clipboard")
                        }
                        .disabled(draft == nil)
                    }
                }
            }
        }
        .asksToSave(unsaved, busy: saving, asking: $asking, onSwipe: close, onDiscard: { dismiss() },
                    onSave: { save(leaving: true) })
        .task { await start() }
        .onChange(of: list) { follow() }
        .mcpConfirm($confirm) { c in
            switch c {
            case .remove(let row): remove(row)
            case .secret: if let draft { write(draft) }
            }
        }
    }

    private func footer(_ draft: McpDraft) -> some View {
        let dirty = draft.isDirty
        let canSave = (dirty || draft.missingAccounts(in: list)) && draft.issue(in: list) == nil && !saving
        return HStack(spacing: 10) {
            Text(draft.savedIn)
                .font(.system(.caption2, design: .monospaced))
                .foregroundStyle(.secondary)
                .lineLimit(1)
                .truncationMode(.middle)
            Spacer(minLength: 0)
            if dirty {
                Text("Unsaved")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
            }
            if let original = draft.original {
                Button {
                    if let row = list?.servers.first(where: { $0.key == original.key }) { confirm = .remove(row) }
                } label: {
                    Image(systemName: "trash")
                        .frame(width: 32, height: 32)
                        .contentShape(Rectangle())
                }
                .foregroundStyle(.secondary)
                .accessibilityLabel("Remove server")
            }
            Button(saving ? "Saving…" : "Save") { save(leaving: false) }
                .buttonStyle(.borderedProminent)
                .disabled(!canSave)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
        .background(.bar)
    }

    private func start() async {
        guard draft == nil else { return }
        switch editing {
        case .new(let group):
            var fresh = McpDraft.new(hasProject: list?.hasProject == true)
            fresh.group = group
            draft = fresh
        case .server(let key):
            do {
                draft = McpDraft(try await store.form(project, key: key))
            } catch {
                store.show(McpServersStore.errorText(error), failed: true)
                dismiss()
            }
        }
    }

    /// Reads `key` again as saved, or closes when it can't be.
    private func reopen(_ key: String) async {
        do {
            draft = McpDraft(try await store.form(project, key: key))
        } catch {
            dismiss()
        }
    }

    /// An untouched form follows its server when the list is read again (an agent,
    /// the desktop or another phone changed it), and closes once it's gone.
    private func follow() {
        guard let list, let draft, let original = draft.original, !draft.isDirty else { return }
        guard let row = list.servers.first(where: { $0.key == original.key }) else {
            dismiss()
            return
        }
        let moved = row.sources.count != original.base.count
            || row.sources.contains { original.base[$0.id] != $0.fingerprint }
        if moved { Task { await reopen(original.key) } }
    }

    private func close() {
        if unsaved != nil { asking = true } else { dismiss() }
    }

    private func save(leaving: Bool) {
        guard let draft else { return }
        self.leaving = leaving
        let secrets = draft.committedSecrets
        if secrets.isEmpty { write(draft) } else { confirm = .secret(secrets) }
    }

    private func write(_ d: McpDraft) {
        saving = true
        let input = d.input
        Task {
            defer { saving = false }
            do {
                try await store.save(project, input)
                store.saySaved(project, input, had: d.original)
                if leaving { dismiss() } else { await reopen("\(input.group.rawValue):\(input.name)") }
            } catch {
                let text = McpServersStore.errorText(error)
                if text == McpServersStore.changedElsewhere, d.isDirty, let original = d.original {
                    await keepEdit(of: original.key)
                    return
                }
                store.show(text, failed: true)
                if text == McpServersStore.changedElsewhere, let original = d.original {
                    store.load(project)
                    await reopen(original.key)
                }
            }
        }
    }

    /// The edit stays, over the server as its files hold it now.
    private func keepEdit(of key: String) async {
        let now = await store.reread(project)
        let gone = now.map { !$0.servers.contains { $0.key == key } } ?? false
        let form = gone ? nil : try? await store.form(project, key: key)
        if gone || form != nil { draft = draft?.rebased(on: form) }
        store.show(gone ? McpServersStore.editKeptGone : McpServersStore.editKept, failed: true)
    }

    private func allow() {
        guard let row = list?.servers.first(where: { $0.key == draft?.original?.key }) else { return }
        Task { await store.flip(project, row, on: true) }
    }

    private func remove(_ row: McpServerRow) {
        Task {
            do {
                try await store.remove(project, row)
                store.sayRemoved(project, row)
                dismiss()
            } catch {
                store.show(McpServersStore.errorText(error), failed: true)
            }
        }
    }
}

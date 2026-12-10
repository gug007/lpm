import SwiftUI
import UIKit

/// The Skills screen's MCP servers: this project's and the global ones Claude Code
/// and Codex start, each switchable, with a screen to add or change one. The
/// desktop's McpServersView and McpServerList.
struct McpServersScreen: View {
    @Environment(AppModel.self) private var model
    let project: String

    @State private var query = ""
    @State private var editing: McpEditing?
    @State private var confirm: McpConfirm?
    @State private var problem: McpProblem?

    private var store: McpServersStore { model.mcpServers }
    private var list: McpServerList? { store.lists[project] }
    private var projectLabel: String { model.projects.first { $0.name == project }?.label ?? project }

    var body: some View {
        content
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { editing = .new(list?.hasProject == true ? .project : .global) } label: {
                        Label("New", systemImage: "plus")
                    }
                    .disabled(list == nil || list?.unsupported != nil)
                }
            }
            .onAppear { store.open(project) }
            .onDisappear { store.close(project) }
            .sheet(item: $editing) { editing in
                McpServerFormScreen(project: project, projectLabel: projectLabel, editing: editing)
                    .environment(model)
            }
            .mcpConfirm($confirm) { if case .remove(let row) = $0 { remove(row) } }
            .alert(problem?.short ?? "", isPresented: Binding(get: { problem != nil }, set: { if !$0 { problem = nil } }),
                   presenting: problem) { _ in
                Button("OK", role: .cancel) {}
            } message: { Text($0.text) }
            .mcpToast(store)
    }

    @ViewBuilder
    private var content: some View {
        if let list {
            if let unsupported = list.unsupported {
                ContentUnavailableView("Not on this computer", systemImage: "powerplug", description: Text(unsupported))
            } else {
                servers(list)
            }
        } else if let failure = store.failure[project] {
            ContentUnavailableView {
                Label("Couldn't read the MCP servers: \(failure)", systemImage: "exclamationmark.triangle")
            } actions: {
                Button("Try Again") { store.load(project) }
                    .buttonStyle(.borderedProminent)
            }
        } else {
            ProgressView()
        }
    }

    private func servers(_ list: McpServerList) -> some View {
        List {
            Section {
            } header: {
                Text("Tools your agents start. Claude Code and Codex read them from their own settings.")
                    .textCase(nil)
                    .font(.footnote)
            }
            ForEach(list.errors, id: \.self) { error in
                Text(error)
                    .font(.footnote)
                    .foregroundStyle(Color.orange)
                    .listRowBackground(Color.orange.opacity(0.1))
            }
            ForEach(McpGroup.allCases.filter { $0 == .global || list.hasProject }) { group in
                let rows = list.rows(in: group).filter { $0.matches(query) }
                Section {
                    ForEach(rows) { row in
                        McpServerRowView(row: row, hasProject: list.hasProject, onOpen: { open(row) },
                                         onSetOn: { await setOn(row, $0, agent: $1) },
                                         onCopyJson: { copyJson(row) }, onRemove: { confirm = .remove(row) },
                                         onProblem: { problem = $0 })
                    }
                    if rows.isEmpty {
                        Text(query.isEmpty ? "No servers yet." : "None match.")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                } header: {
                    header(group, count: rows.count)
                }
            }
            if list.servers.isEmpty && query.isEmpty {
                Section {
                    ContentUnavailableView("Give your agents more tools", systemImage: "powerplug", description: Text(
                        "An MCP server adds tools an agent can use: docs, a database, a design file. Press New, or paste a server's JSON from its README."))
                }
                .listRowBackground(Color.clear)
            }
        }
        .searchable(text: $query, prompt: "Search servers")
        .refreshable { store.load(project) }
    }

    private func header(_ group: McpGroup, count: Int) -> some View {
        let title = group == .project ? "This project" : "Global"
        return HStack(spacing: 6) {
            Image(systemName: group == .project ? "folder" : "globe")
            Text(title)
            Spacer()
            Text("\(count)")
                .monospacedDigit()
            Button { editing = .new(group) } label: {
                Image(systemName: "plus")
                    .frame(width: 28, height: 22)
                    .contentShape(Rectangle())
            }
            .accessibilityLabel("New server in \(group == .project ? "This project · \(projectLabel)" : "Global")")
        }
    }

    private func open(_ row: McpServerRow) {
        guard row.editable else {
            store.show(row.problem?.text ?? "lpm can't edit this server.")
            return
        }
        editing = .server(row.key)
    }

    private func setOn(_ row: McpServerRow, _ on: Bool, agent: McpAgent?) async {
        do {
            try await store.setOn(project, row, on: on, agent: agent)
            let place = agent != nil || row.everywhere ? "in every project" : "in this project"
            store.show("\(row.name) is \(on ? "on" : "off") \(place). Restart agents to pick it up.")
        } catch {
            store.show(McpServersStore.errorText(error), failed: true)
        }
    }

    private func copyJson(_ row: McpServerRow) {
        Task {
            do {
                UIPasteboard.general.string = try await store.form(project, key: row.key).json
                store.show("Copied JSON")
            } catch {
                store.show(McpServersStore.errorText(error), failed: true)
            }
        }
    }

    private func remove(_ row: McpServerRow) {
        Task {
            do {
                try await store.remove(project, row)
                store.show("Removed \(row.name).")
            } catch {
                store.show(McpServersStore.errorText(error), failed: true)
            }
        }
    }
}

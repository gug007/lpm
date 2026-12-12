import SwiftUI

/// One to-do, opened from the list: its prompt, and Run with the agent and
/// place picked — or, once it has run, its tab and Done.
struct TodoSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let todo: TodoItem
    let onOpenTab: ((project: String, tab: String)) -> Void

    @State private var agent = ""
    @State private var place = "here"
    @State private var preview: FilePreviewTarget?

    private static let places: [(id: String, label: String)] = [
        ("here", "New Tab"), ("copy", "Duplicate"), ("worktree", "Worktree"),
    ]

    private var macName: String { model.link.macLabel }

    /// The to-do as the Mac has it now: its day changes while the sheet is open.
    private var latest: TodoItem { model.todos.items.first { $0.id == todo.id } ?? todo }

    private var agents: [AgentOption] { model.agentLaunch.options ?? [] }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(todo.title).font(.headline)
                        HStack(spacing: 6) {
                            Circle().fill(model.link.isReady ? Color.green : Color.secondary).frame(width: 7, height: 7)
                            Text("\(model.todoProjectTitle(todo.project)) · \(macName)")
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                        }
                        if !todo.detail.isEmpty {
                            Text(todo.detail)
                                .font(.subheadline)
                                .padding(.top, 4)
                        }
                        if !images.isEmpty {
                            ConversationMediaShots(project: "", media: images, onOpen: open)
                                .padding(.top, 6)
                        }
                    }
                    .padding(.vertical, 4)
                }
                if todo.status == .todo && model.todos.takesDays {
                    Section {
                        TodoNextOnRow(day: latest.nextOn, cameToday: latest.cameUp == RecapDates.today()) {
                            model.todos.setNextOn(todo, $0)
                        }
                    }
                }
                if todo.status == .todo && !todo.project.isEmpty {
                    runSections
                } else if todo.status == .todo {
                    Section {
                        Text("Pick a project for this to-do on the Mac before running it.")
                            .foregroundStyle(.secondary)
                    }
                } else {
                    doneSections
                }
            }
            .safeAreaInset(edge: .bottom) {
                if todo.status == .todo && !todo.project.isEmpty { runButton }
            }
            .navigationTitle("To-do")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
            .task {
                if model.agentLaunch.options == nil { model.agentLaunch.loadOptions() }
                if agent.isEmpty { agent = agents.first?.id ?? "claude" }
            }
            .onChange(of: agents.map(\.id)) { _, ids in
                if !ids.contains(agent) { agent = ids.first ?? agent }
            }
            .todoErrorAlert(model.todos)
            .sheet(item: $preview) { FilePreviewSheet(target: $0).environment(model) }
        }
        .presentationDetents([.large])
    }

    /// The images sit on the Mac that keeps the list, whichever project the
    /// to-do is for, so they're read by their own paths, outside any project.
    private var images: [ConversationMedia] {
        var seen = Set<String>()
        return todo.images.filter { seen.insert($0).inserted }
            .compactMap { ConversationMedia(["path": $0, "kind": "image"]) }
    }

    private func open(_ path: String) {
        Haptics.tap()
        preview = FilePreviewTarget(project: "", path: path)
    }

    @ViewBuilder private var runSections: some View {
        Section("Run With") {
            if agents.isEmpty {
                ProgressView()
            } else {
                Picker("Agent", selection: $agent) {
                    ForEach(agents) { Text($0.label).tag($0.id) }
                }
            }
        }
        Section("Where") {
            Picker("Where", selection: $place) {
                ForEach(Self.places, id: \.id) { Text($0.label).tag($0.id) }
            }
            .pickerStyle(.segmented)
            .labelsHidden()
        }
    }

    private var runButton: some View {
        Button {
            model.todos.run(todo, agent: agent, place: place)
            dismiss()
        } label: {
            Label("Run on \(macName)", systemImage: "play.fill")
                .font(.headline)
                .frame(maxWidth: .infinity, minHeight: 34)
        }
        .buttonStyle(.borderedProminent)
        .disabled(agent.isEmpty || !model.link.isReady)
        .padding(.horizontal, 20)
        .padding(.vertical, 10)
        .background(.bar)
    }

    @ViewBuilder private var doneSections: some View {
        Section {
            if let ref = todo.tabRef, todo.status == .running || todo.status == .review {
                Button("Open Tab") { onOpenTab(ref) }
            }
            if todo.status == .done {
                Button("Not Done") {
                    model.todos.setDone(todo, false)
                    dismiss()
                }
            } else {
                Button("Mark Done") {
                    model.todos.setDone(todo, true)
                    dismiss()
                }
            }
        }
    }
}

/// A new to-do: what to do, the project it's for, and the day it waits for.
struct TodoNewSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State var project: String
    @State private var text = ""
    @State private var nextOn = ""
    @FocusState private var focused: Bool

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("What should an agent do? The first line is its title.", text: $text, axis: .vertical)
                        .lineLimit(3...10)
                        .focused($focused)
                }
                Section {
                    Picker("Project", selection: $project) {
                        Text(TodoListing.inbox).tag("")
                        ForEach(model.projects, id: \.name) { p in
                            Text(model.todoProjectTitle(p.name)).tag(p.name)
                        }
                    }
                    if model.todos.takesDays {
                        TodoNextOnRow(day: nextOn) { nextOn = $0 }
                    }
                }
            }
            .navigationTitle("New To-do")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        model.todos.add(project: project, text: text, nextOn: nextOn)
                        dismiss()
                    }
                    .disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
            // Opened from a list row, the sheet can still be on its way in when it
            // appears, and the field then never takes the keyboard.
            .task {
                try? await Task.sleep(nanoseconds: 350_000_000)
                focused = true
            }
        }
        .presentationDetents([.large])
    }
}

import SwiftUI

/// One to-do, opened from the list: its prompt, and Run with the agent and
/// place picked, or Send to a tab that's open — or, once it has run, its tab
/// and Done.
struct TodoSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    private let opened: TodoItem
    private let onOpenTab: ((project: String, tab: String)) -> Void

    @State private var picked = ""
    @State private var place = TodoRunChoice.place()
    @State private var openTab = ""
    @State private var sendNow = false
    @State private var preview: FilePreviewTarget?
    /// The project whose changes are open over the to-do.
    @State private var reviewing: String?

    private static let openTabPlace = "tab"

    init(todo: TodoItem, onOpenTab: @escaping ((project: String, tab: String)) -> Void) {
        opened = todo
        self.onOpenTab = onOpenTab
    }

    /// The to-do as the Mac has it now: it can change while the sheet is open.
    private var todo: TodoItem { model.todos.items.first { $0.id == opened.id } ?? opened }

    private var places: [(id: String, label: String)] {
        model.todos.sendsToOpenTabs ? TodoRunChoice.places + [(Self.openTabPlace, "Open Tab")] : TodoRunChoice.places
    }

    private var toOpenTab: Bool { place == Self.openTabPlace }
    private var agentTabs: [TerminalInfo] { model.agentTabs(todo.project) }

    private var macName: String { model.link.macLabel }

    private var asks: Bool { model.todoNeedsYou(todo) }

    private var agents: [AgentOption] { model.agentLaunch.options ?? [] }

    /// The agent picked here, else the one a to-do ran with last, while the Mac has it.
    private var agent: String {
        [picked, TodoRunChoice.agent()].first { id in agents.contains { $0.id == id } } ?? agents.first?.id ?? "claude"
    }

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
                if todo.status == .todo { projectSection }
                if todo.status == .todo && model.todos.takesDays {
                    Section {
                        TodoNextOnRow(day: todo.nextOn, cameToday: todo.cameUp == RecapDates.today()) {
                            model.todos.setNextOn(todo, $0)
                        }
                    }
                }
                if todo.status == .todo && !todo.project.isEmpty {
                    if let ref = todo.waitingTab { waitingSection(ref) }
                    runSections
                } else if todo.status != .todo {
                    if todo.status == .review, !todo.agent.isEmpty {
                        TodoResultSection(todo: todo) { reviewing = $0 }
                    } else if todo.status == .done, !todo.agent.isEmpty {
                        Section { TodoRunLine(todo: todo) }
                    }
                    if asks, let ref = todo.tabRef {
                        TodoNeedsYouSection(agent: providerMeta(todo.agent).short) { onOpenTab(ref) }
                    }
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
            }
            // Again on the way back from the changes, some of which may be committed now.
            .task(id: ResultRead(todo, ready: model.link.isReady)) { model.todos.loadResult(todo) }
            .navigationDestination(item: $reviewing) { name in
                if let project = model.projects.first(where: { $0.name == name }) {
                    GitReviewView(project: project).environment(model)
                }
            }
            // Only once they're needed: the Mac answers by starting the project's
            // saved tabs again when it hasn't yet.
            .onChange(of: toOpenTab ? todo.project : nil) { _, project in
                if let project { model.loadTerminals(project) }
            }
            .onChange(of: todo.waitingTab?.project, initial: true) { _, project in
                if let project { model.loadTerminals(project) }
            }
            .onChange(of: agentTabs.map(\.id), initial: true) { _, ids in
                if !ids.contains(openTab) { openTab = ids.first ?? "" }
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

    /// The project it runs in, which one from the Inbox still needs.
    private var projectSection: some View {
        Section {
            TodoProjectPicker(project: Binding(get: { todo.project }, set: { model.todos.setProject(todo, $0) }))
        } footer: {
            if todo.project.isEmpty { Text("Pick a project to run it in.") }
        }
    }

    @ViewBuilder private var runSections: some View {
        if toOpenTab {
            openTabSection
        } else {
            Section("Run With") {
                if agents.isEmpty {
                    ProgressView()
                } else {
                    Picker("Agent", selection: Binding(get: { agent }, set: { picked = $0 })) {
                        ForEach(agents) { Text($0.label).tag($0.id) }
                    }
                }
            }
        }
        Section("Where") {
            Picker("Where", selection: $place) {
                ForEach(places, id: \.id) { Text($0.label).tag($0.id) }
            }
            .pickerStyle(.segmented)
            .labelsHidden()
        }
    }

    /// The project's open agent tabs, as the Mac's "Send to an open tab" lists them.
    @ViewBuilder private var openTabSection: some View {
        Section {
            if model.terminals[todo.project] == nil {
                ProgressView()
            } else if agentTabs.isEmpty {
                Text("No agent tab is open yet. Run the to-do to start one.")
                    .foregroundStyle(.secondary)
            } else {
                Picker("Tab", selection: $openTab) {
                    ForEach(agentTabs) { Text($0.label).tag($0.id) }
                }
                Toggle("Send Now", isOn: $sendNow)
            }
        } header: {
            Text("Send To")
        } footer: {
            if !agentTabs.isEmpty {
                Text(sendNow ? "It goes to the tab's agent at once."
                             : "It waits in the tab's prompt box. Read it there, then send it to run it.")
            }
        }
    }

    private func waitingSection(_ ref: (project: String, tab: String)) -> some View {
        Section {
            Button("Open Tab") { onOpenTab(ref) }
        } footer: {
            Text("Waiting in \(model.todoTabName(ref)), unsent. Send it there to run it.")
        }
    }

    private var runButton: some View {
        Button {
            if toOpenTab {
                model.todos.run(todo, openTab: openTab, send: sendNow)
            } else {
                TodoRunChoice.remember(agent: agent, place: place)
                model.todos.run(todo, agent: agent, place: place)
            }
            dismiss()
        } label: {
            Label(toOpenTab ? "Send to an Open Tab" : "Run on \(macName)",
                  systemImage: toOpenTab ? "arrowshape.turn.up.right.fill" : "play.fill")
                .font(.headline)
                .frame(maxWidth: .infinity, minHeight: 34)
        }
        .buttonStyle(.borderedProminent)
        .disabled((toOpenTab && openTab.isEmpty) || !model.link.isReady)
        .padding(.horizontal, 20)
        .padding(.vertical, 10)
        .background(.bar)
    }

    @ViewBuilder private var doneSections: some View {
        Section {
            if !asks, let ref = model.todos.openTab(of: todo), todo.status == .running || todo.status == .review {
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

/// When a finished run's result is read again: it ended anew, or the Mac came back.
private struct ResultRead: Equatable {
    let status: TodoItem.Status
    let endedAt: Double
    let ready: Bool

    init(_ todo: TodoItem, ready: Bool) {
        status = todo.status
        endedAt = todo.endedAt
        self.ready = ready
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
                    TextField("What needs doing?", text: $text, axis: .vertical)
                        .lineLimit(3...10)
                        .focused($focused)
                }
                Section {
                    TodoProjectPicker(project: $project)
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
